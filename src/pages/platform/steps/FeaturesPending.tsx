import { useMemo, useState, type FormEvent, type ReactNode } from 'react';
import { ApiError } from '../../../api/client';
import { platformApi, type ModuleCategory, type ModuleDefinition } from '../../../api/platform';
import type { StepProps } from '../Onboarding';
import { StepFooter, Toggle } from '../ui';

const TABS = [
  { key: 'students', label: 'Students' },
  { key: 'companies', label: 'Companies' },
  { key: 'grievances', label: 'Grievances' },
  { key: 'modules', label: 'Modules' },
] as const;
type Tab = (typeof TABS)[number]['key'];

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

/** A number of days, typed or stepped, kept inside its limits. */
function Days({ value, onChange, min, max, label }: { value: number; onChange: (n: number) => void; min: number; max: number; label: string }) {
  const set = (n: number) => onChange(Math.min(max, Math.max(min, Math.round(n) || min)));
  return (
    <span className="ft-days">
      <button type="button" onClick={() => set(value - 1)} disabled={value <= min} aria-label={`One day less for ${label}`}>
        −
      </button>
      <input type="number" min={min} max={max} value={value} onChange={(e) => set(Number(e.target.value))} aria-label={label} />
      <button type="button" onClick={() => set(value + 1)} disabled={value >= max} aria-label={`One day more for ${label}`}>
        +
      </button>
      <span className="ft-days-unit">{value === 1 ? 'day' : 'days'}</span>
    </span>
  );
}

/** One setting: what it is on the left, its control on the right. */
function Row({ title, help, children }: { title: string; help: ReactNode; children: ReactNode }) {
  return (
    <div className="ft-row">
      <span className="ft-row-text">
        <strong>{title}</strong>
        <small>{help}</small>
      </span>
      <span className="ft-row-control">{children}</span>
    </div>
  );
}

/**
 * What a university switches on, one tab per group: its students, the
 * companies that hire there, how grievances are handled, and which parts
 * of Apli.ai it has. Nothing is saved until Save & continue; the rules and the
 * modules are then saved together.
 */
export default function FeaturesPending({ state, catalogue, onSaved, goto }: StepProps) {
  const t = state!.tenant;
  const [tab, setTab] = useState<Tab>('students');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Students
  const [welcomeEmail, setWelcomeEmail] = useState(t.studentWelcomeEmail);
  const [allowSelfJoin, setAllowSelfJoin] = useState(t.allowSelfJoin);
  const [oneOffer, setOneOffer] = useState(t.oneOfferDefault);
  const [yearStart, setYearStart] = useState(t.academicYearStartMonth);
  // Companies
  const [approval, setApproval] = useState(t.companyApprovalRequired);
  const [unverified, setUnverified] = useState(t.unverifiedCompanyAccess);
  const [responseDays, setResponseDays] = useState(t.responseDays);
  // Grievances
  const [g, setG] = useState({
    respondDays: t.grievanceRespondDays ?? 2,
    collegeDays: t.grievanceCollegeDays ?? 7,
    universityDays: t.grievanceUniversityDays ?? 15,
    autoCloseDays: t.grievanceAutoCloseDays ?? 7,
  });
  // Modules: what it has now, or its plan's set the first time.
  const core = useMemo(() => catalogue.modules.filter((m) => m.core).map((m) => m.key), [catalogue]);
  const [selected, setSelected] = useState<Set<string>>(() => {
    if (state!.modules.length) return new Set([...state!.modules, ...core]);
    const plan = catalogue.plans.find((p) => p.key === t.plan) ?? catalogue.plans[0];
    return new Set([...(plan?.modules ?? []), ...core]);
  });

  const byKey = useMemo(() => new Map(catalogue.modules.map((m) => [m.key, m])), [catalogue]);
  const groups = useMemo(() => {
    const order = Object.keys(catalogue.categories) as ModuleCategory[];
    return order
      .map((c) => ({ key: c, ...catalogue.categories[c], modules: catalogue.modules.filter((m) => m.category === c) }))
      .filter((x) => x.modules.length);
  }, [catalogue]);

  const grievanceProblem = g.respondDays > g.collegeDays ? 'The first reply has to be due before the college must resolve it.' : null;

  /** On brings what it needs; off takes what needs it. */
  function flip(m: ModuleDefinition, on: boolean) {
    setSelected((was) => {
      const next = new Set(was);
      if (on) {
        const add = (k: string) => {
          if (next.has(k)) return;
          next.add(k);
          byKey.get(k)?.requires?.forEach(add);
        };
        add(m.key);
      } else {
        const drop = (k: string) => {
          if (!next.has(k) || core.includes(k)) return;
          next.delete(k);
          catalogue.modules.filter((x) => x.requires?.includes(k)).forEach((x) => drop(x.key));
        };
        drop(m.key);
      }
      return next;
    });
  }

  function usePlan(key: string) {
    const plan = catalogue.plans.find((p) => p.key === key);
    if (plan) setSelected(new Set([...plan.modules, ...core]));
  }

  const planMatch = catalogue.plans.find(
    (p) => new Set([...p.modules, ...core]).size === selected.size && [...p.modules, ...core].every((k) => selected.has(k)),
  )?.key;

  async function save(e: FormEvent) {
    e.preventDefault();
    if (grievanceProblem) {
      setTab('grievances');
      setError(grievanceProblem);
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await platformApi.saveSettings(t.id, {
        welcomeEmail,
        allowSelfJoin,
        oneOfferDefault: oneOffer,
        academicYearStartMonth: yearStart,
        responseDays,
        companyApprovalRequired: approval,
        grievance: g,
      });
      // Saving the modules finishes the step.
      onSaved(await platformApi.saveFeatures(t.id, [...selected], unverified), 'help');
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not save the features.');
      setBusy(false);
    }
  }

  const name = t.shortName || t.name;

  return (
    <>
      <div className="sc-stack">
        <section className="sc-card ft-card">
          <div className="sc-add-head">
            <h2 className="sc-h">{TABS.find((x) => x.key === tab)!.label}</h2>
            <div className="sc-seg" role="tablist" aria-label="Features">
              {TABS.map((x) => (
                <button key={x.key} type="button" role="tab" aria-selected={tab === x.key} className={tab === x.key ? 'is-on' : ''} onClick={() => setTab(x.key)}>
                  {x.label}
                </button>
              ))}
            </div>
          </div>

          {tab === 'students' && (
            <div className="ft-rows">
              <Row title="Students can sign up on their own" help={allowSelfJoin ? `A student picks one of ${name}’s colleges when they create an account.` : 'Only students their college adds - by Excel or invitation - can get in.'}>
                <Toggle checked={allowSelfJoin} onChange={setAllowSelfJoin} label={<span className="sr-only">Students can sign up on their own</span>} />
              </Row>
              <Row title="Send a welcome email" help={welcomeEmail ? 'Each new student gets one email saying their account is ready, with a sign-in link.' : 'No email is sent. Students are signed in straight away either way.'}>
                <Toggle checked={welcomeEmail} onChange={setWelcomeEmail} label={<span className="sr-only">Send a welcome email</span>} />
              </Row>
              <Row title="One offer per student" help={oneOffer ? 'A placed student cannot apply to further drives unless their college lets them. New drives start with this.' : 'Placed students can keep applying.'}>
                <Toggle checked={oneOffer} onChange={setOneOffer} label={<span className="sr-only">One offer per student</span>} />
              </Row>
              <Row title="Academic year starts in" help="Used for batches and for working out who is in their final year.">
                <select className="input ft-select" value={yearStart} onChange={(e) => setYearStart(Number(e.target.value))} aria-label="Academic year starts in">
                  {MONTHS.map((m, i) => (
                    <option key={m} value={i + 1}>
                      {m}
                    </option>
                  ))}
                </select>
              </Row>
            </div>
          )}

          {tab === 'companies' && (
            <div className="ft-rows">
              <Row title={`${name} approves each company`} help={approval ? `A company sees ${name}’s students only after ${name} approves it, on top of Apli.ai’s own check.` : 'Every company Apli.ai has verified can see the students.'}>
                <Toggle checked={approval} onChange={setApproval} label={<span className="sr-only">University approves each company</span>} />
              </Row>
              <Row title="Companies still being checked can sign in" help={unverified ? 'A company that just registered can set up its page while Apli.ai checks it. It cannot reach students until verified.' : 'A company waits for Apli.ai’s check before it can sign in at all.'}>
                <Toggle checked={unverified} onChange={setUnverified} label={<span className="sr-only">Companies still being checked can sign in</span>} />
              </Row>
              <Row title="A company answers an application within" help="After this, the application shows as overdue to the company and the college.">
                <Days value={responseDays} onChange={setResponseDays} min={1} max={30} label="Days to answer an application" />
              </Row>
            </div>
          )}

          {tab === 'grievances' && (
            <div className="ft-rows">
              <Row title="First reply within" help="Someone has to acknowledge a new grievance by then.">
                <Days value={g.respondDays} onChange={(n) => setG({ ...g, respondDays: n })} min={1} max={30} label="Days for the first reply" />
              </Row>
              <Row title="The college resolves it within" help="If not, it moves up to the university.">
                <Days value={g.collegeDays} onChange={(n) => setG({ ...g, collegeDays: n })} min={1} max={60} label="Days for the college" />
              </Row>
              <Row title="The university resolves it within" help="Once it has moved up from the college.">
                <Days value={g.universityDays} onChange={(n) => setG({ ...g, universityDays: n })} min={1} max={90} label="Days for the university" />
              </Row>
              <Row title="A resolved grievance closes after" help="Unless the student reopens it first.">
                <Days value={g.autoCloseDays} onChange={(n) => setG({ ...g, autoCloseDays: n })} min={1} max={60} label="Days before closing" />
              </Row>
              {grievanceProblem && <p className="f-error ft-note">{grievanceProblem}</p>}
            </div>
          )}

          {tab === 'modules' && (
            <div className="ft-modules">
              <div className="ft-plans">
                <span className="f-hint">Start from a plan, then switch single parts on or off:</span>
                {catalogue.plans.map((p) => (
                  <button key={p.key} type="button" className={`sc-chip ${planMatch === p.key ? 'is-on' : ''}`} onClick={() => usePlan(p.key)} title={p.pitch}>
                    {p.name}
                  </button>
                ))}
              </div>
              {groups.map((grp) => (
                <div key={grp.key} className="ft-group">
                  <p className="sc-group-head">
                    {grp.name} <span>{grp.modules.filter((m) => selected.has(m.key)).length} of {grp.modules.length} on</span>
                  </p>
                  <ul className="ft-mods">
                    {grp.modules.map((m) => {
                      const on = selected.has(m.key);
                      return (
                        <li key={m.key} className={`ft-mod ${on ? 'is-on' : ''}`}>
                          <span className="ft-mod-text">
                            <strong>
                              {m.name}
                              {m.core && <span className="ft-tag">Always on</span>}
                              {m.status === 'planned' && <span className="ft-tag is-soon">Coming</span>}
                            </strong>
                            <small>{m.summary}</small>
                          </span>
                          <Toggle checked={on} disabled={Boolean(m.core)} onChange={(v) => flip(m, v)} label={<span className="sr-only">{m.name}</span>} />
                        </li>
                      );
                    })}
                  </ul>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      <form className="sc-foot-form" onSubmit={save} noValidate>
        <StepFooter
          busy={busy}
          error={error}
          onBack={() => goto('interests')}
          submitLabel="Save & continue"
          note={`${selected.size} of ${catalogue.modules.length} modules on`}
        />
      </form>
    </>
  );
}
