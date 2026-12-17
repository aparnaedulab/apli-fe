import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useSearchParams } from 'react-router-dom';
import { ApiError } from '../../api/client';
import { reviewApi, type ReviewItem } from '../../api/studentApp';
import { simulationCheckApi, type SimToCheck } from '../../api/companyApp';
import { FILE_TYPES, HAND_IN_KINDS, type PageDraft, type QuestionDraft } from '../../api/taskPages';
import MediaGallery from '../../components/media/MediaGallery';
import FileLink from '../../components/media/FileLink';
import ConsoleHeader from './ConsoleHeader';
import './Platform.css';
import './reviews.css';

type Tab = 'simulations' | 'work';

/**
 * Everything waiting for a decision, one at a time.
 *
 * Two queues: companies' simulations before students see them, and students'
 * finished work (which each company reviews itself - Apli.ai steps in when one
 * is stuck). On the left the queue, oldest first, with what stands out about
 * each; on the right the whole of the selected one, with the decision kept on
 * screen at the bottom. After a decision the next one opens, so a reviewer can
 * work down the queue without hunting for it. ↑ and ↓ move through the queue.
 *
 * The selected tab and item are in the address, so a link opens the same one.
 */
export default function ConsoleReviews() {
  const [params, setParams] = useSearchParams();
  const tab: Tab = params.get('tab') === 'work' ? 'work' : 'simulations';
  const selected = params.get('id');

  const [sims, setSims] = useState<SimToCheck[] | null>(null);
  const [work, setWork] = useState<ReviewItem[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [done, setDone] = useState<string | null>(null);
  const panelRef = useRef<HTMLDivElement>(null);

  const load = useCallback(() => {
    simulationCheckApi
      .queue()
      .then(setSims)
      .catch((e) => setError(e instanceof ApiError ? e.message : 'Could not load the simulations.'));
    reviewApi
      .queue()
      .then((r) => setWork(r.reviews))
      .catch((e) => setError(e instanceof ApiError ? e.message : 'Could not load the reviews.'));
  }, []);
  useEffect(load, [load]);

  const select = useCallback(
    (id: string | null, nextTab: Tab = tab, scroll = false) => {
      const p = new URLSearchParams();
      if (nextTab === 'work') p.set('tab', 'work');
      if (id) p.set('id', id);
      setParams(p, { replace: true });
      // On a narrow screen the details are below the list: bring them into view.
      if (scroll && id && window.matchMedia('(max-width: 980px)').matches) {
        window.setTimeout(() => panelRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 50);
      }
    },
    [setParams, tab],
  );

  // Oldest first: whoever has waited longest is next.
  const simRows = useMemo(() => {
    const q = query.trim().toLowerCase();
    return [...(sims ?? [])]
      .filter((s) => !q || `${s.title} ${s.company.name} ${s.field}`.toLowerCase().includes(q))
      .sort((a, b) => time(a.submittedAt) - time(b.submittedAt));
  }, [sims, query]);
  const workRows = useMemo(() => {
    const q = query.trim().toLowerCase();
    return [...(work ?? [])]
      .filter((r) => !q || `${r.student.name} ${r.student.email} ${r.simulation.title} ${r.simulation.company}`.toLowerCase().includes(q))
      .sort((a, b) => time(a.submittedAt) - time(b.submittedAt));
  }, [work, query]);

  const ids = tab === 'simulations' ? simRows.map((s) => s.id) : workRows.map((r) => r.runId);
  const current = tab === 'simulations' ? simRows.find((s) => s.id === selected) : workRows.find((r) => r.runId === selected);

  // On a wide screen, open the first one rather than an empty panel.
  useEffect(() => {
    const loaded = tab === 'simulations' ? sims : work;
    if (!loaded || selected || !ids.length) return;
    if (window.matchMedia('(min-width: 981px)').matches) select(ids[0]!);
  }, [tab, sims, work, selected, ids, select]);

  // ↑ / ↓ (or k / j) move through the queue when not typing.
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      const t = e.target instanceof Element ? e.target : null;
      if (t?.closest('input, textarea, select, [contenteditable]') || e.altKey || e.ctrlKey || e.metaKey) return;
      const by = e.key === 'ArrowDown' || e.key === 'j' ? 1 : e.key === 'ArrowUp' || e.key === 'k' ? -1 : 0;
      if (!by || !ids.length) return;
      e.preventDefault();
      const at = selected ? ids.indexOf(selected) : -1;
      const next = ids[Math.min(ids.length - 1, Math.max(0, at + by))]!;
      select(next);
      document.getElementById(`rv-row-${next}`)?.scrollIntoView({ block: 'nearest' });
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [ids, selected, select]);

  /** After a decision: the next in the queue opens, and a line says what happened. */
  function decided(message: string, nextIds: string[]) {
    const at = selected ? ids.indexOf(selected) : 0;
    const remaining = nextIds.filter((x) => x !== selected);
    setDone(message);
    window.setTimeout(() => setDone(null), 5000);
    select(remaining[Math.min(at, remaining.length - 1)] ?? null);
  }

  const oldest = (rows: { submittedAt: string | null }[]) => (rows.length ? daysSince(rows[0]!.submittedAt) : null);
  const oldestSim = oldest([...(sims ?? [])].sort((a, b) => time(a.submittedAt) - time(b.submittedAt)));
  const oldestWork = oldest([...(work ?? [])].sort((a, b) => time(a.submittedAt) - time(b.submittedAt)));

  return (
    <div className="console">
      <ConsoleHeader />
      <main className="console-main co-page rv-page">
        <div className="co-left">
          <section className="console-hero rv-hero">
            <div>
              <p className="eyebrow">Reviews</p>
              <h1>Waiting for a decision</h1>
              <p className="console-lede">
                Companies&apos; simulations before students see them, and students&apos; finished work when a company needs a hand.
              </p>
            </div>
            <dl className="rv-stats">
              <Stat label="Simulations" value={sims?.length} note={waitNote(oldestSim)} warn={(oldestSim ?? 0) >= 3} />
              <Stat label="Students' work" value={work?.length} note={waitNote(oldestWork)} warn={(oldestWork ?? 0) >= 3} />
            </dl>
          </section>

          <div className="console-bar">
            <div className="seg" role="tablist" aria-label="Queues">
              <button
                type="button"
                role="tab"
                aria-selected={tab === 'simulations'}
                className={`seg-opt ${tab === 'simulations' ? 'is-on' : ''}`}
                onClick={() => select(null, 'simulations')}
              >
                Simulations to check <span className="rv-count">{sims?.length ?? '…'}</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={tab === 'work'}
                className={`seg-opt ${tab === 'work' ? 'is-on' : ''}`}
                onClick={() => select(null, 'work')}
              >
                Students&apos; work <span className="rv-count">{work?.length ?? '…'}</span>
              </button>
            </div>
            <label className="search">
              <span className="sr-only">Search</span>
              <input
                className="input"
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={tab === 'simulations' ? 'Search title, company or field' : 'Search student, email or simulation'}
              />
            </label>
          </div>

          {error && <p className="notice notice-stop">{error}</p>}
          {done && (
            <p className="notice notice-pass rv-done" role="status">
              {done}
            </p>
          )}

          {tab === 'simulations' ? (
            <Queue loading={!sims && !error} empty={simRows.length === 0} emptyText={query ? 'Nothing matches that search.' : 'No simulations waiting. When a company sends one, it appears here.'}>
              {simRows.map((s) => {
                const flags = simFlags(s);
                return (
                  <QueueRow
                    key={s.id}
                    id={s.id}
                    on={s.id === selected}
                    onPick={() => select(s.id, 'simulations', true)}
                    title={s.title}
                    sub={`${s.company.name} · ${s.field} · ${LEVEL[s.level]}`}
                    meta={`${s.tasks.length} task${s.tasks.length === 1 ? '' : 's'} · ${s.hours} hrs`}
                    age={s.submittedAt}
                    flags={flags.filter((f) => f.tone === 'stop' || f.tone === 'warn').slice(0, 2)}
                  />
                );
              })}
            </Queue>
          ) : (
            <Queue loading={!work && !error} empty={workRows.length === 0} emptyText={query ? 'Nothing matches that search.' : 'Nothing waiting. Finished work a company has not reviewed appears here.'}>
              {workRows.map((r) => (
                <QueueRow
                  key={r.runId}
                  id={r.runId}
                  on={r.runId === selected}
                  onPick={() => select(r.runId, 'work', true)}
                  title={r.student.name}
                  sub={`${r.simulation.title} · ${r.simulation.company}`}
                  meta={`${r.tasks.length} task${r.tasks.length === 1 ? '' : 's'} handed in`}
                  age={r.submittedAt}
                  flags={[]}
                />
              ))}
            </Queue>
          )}
        </div>

        <div className="co-right" ref={panelRef}>
          {current && tab === 'simulations' ? (
            <SimulationPanel
              key={(current as SimToCheck).id}
              sim={current as SimToCheck}
              onBack={() => select(null)}
              onDone={(next, message) => {
                setSims(next);
                decided(message, next.map((s) => s.id));
              }}
            />
          ) : current && tab === 'work' ? (
            <WorkPanel
              key={(current as ReviewItem).runId}
              item={current as ReviewItem}
              onBack={() => select(null)}
              onDone={(next, message) => {
                setWork(next);
                decided(message, next.map((r) => r.runId));
              }}
            />
          ) : (
            <Guide tab={tab} />
          )}
        </div>
      </main>
    </div>
  );
}

/* ---------- The queue ------------------------------------------------- */

function Stat({ label, value, note, warn }: { label: string; value?: number; note: string; warn: boolean }) {
  return (
    <div className={`rv-stat ${warn ? 'is-warn' : ''}`}>
      <dt>{label}</dt>
      <dd>
        <b>{value ?? '…'}</b>
        <span>{note}</span>
      </dd>
    </div>
  );
}

function Queue({ loading, empty, emptyText, children }: { loading: boolean; empty: boolean; emptyText: string; children: ReactNode }) {
  if (loading) {
    return (
      <ul className="rv-queue" aria-busy="true">
        {[0, 1, 2].map((i) => (
          <li key={i} className="rv-row is-skeleton" aria-hidden="true">
            <span />
            <span />
          </li>
        ))}
      </ul>
    );
  }
  if (empty) return <p className="rv-empty">{emptyText}</p>;
  return <ul className="rv-queue">{children}</ul>;
}

type Flag = { tone: 'stop' | 'warn' | 'info' | 'ok'; text: string };

function QueueRow(props: {
  id: string;
  on: boolean;
  onPick: () => void;
  title: string;
  sub: string;
  meta: string;
  age: string | null;
  flags: Flag[];
}) {
  const days = daysSince(props.age);
  return (
    <li>
      <button type="button" id={`rv-row-${props.id}`} className={`rv-row ${props.on ? 'is-on' : ''}`} aria-current={props.on || undefined} onClick={props.onPick}>
        <span className="rv-row-main">
          <b>{props.title}</b>
          <span>{props.sub}</span>
          {props.flags.length > 0 && (
            <span className="rv-row-flags">
              {props.flags.map((f, i) => (
                <i key={i} className={`rv-flag is-${f.tone}`}>
                  {f.text}
                </i>
              ))}
            </span>
          )}
        </span>
        <span className="rv-row-side">
          <span className={`rv-age ${days !== null && days >= 3 ? 'is-old' : ''}`}>{ageLabel(days)}</span>
          <span>{props.meta}</span>
        </span>
      </button>
    </li>
  );
}

function Guide({ tab }: { tab: Tab }) {
  return (
    <aside className="co-panel rv-guide">
      <h2>{tab === 'simulations' ? 'Checking a simulation' : 'Reviewing students’ work'}</h2>
      {tab === 'simulations' ? (
        <ol>
          <li>Pick one from the list. The oldest waits at the top.</li>
          <li>Read &ldquo;Things to look at&rdquo; first: the checks Apli.ai worked out for you.</li>
          <li>Open each task. Tests show the right answers, so you can see they are fair.</li>
          <li>
            <b>Make it live</b> and students see it at once, or <b>ask for changes</b> with a note the company will read.
          </li>
        </ol>
      ) : (
        <ol>
          <li>Each company reviews its own students&apos; work. Step in here when one is stuck.</li>
          <li>Read every task&apos;s answer, link or file, then how the student explains their work.</li>
          <li>
            <b>Approve</b> to issue the certificate, or <b>send it back</b> with a note on what to fix.
          </li>
        </ol>
      )}
      <p className="rv-keys">
        <kbd>↑</kbd> <kbd>↓</kbd> move through the list
      </p>
    </aside>
  );
}

/* ---------- One simulation -------------------------------------------- */

const LEVEL: Record<SimToCheck['level'], string> = { BEGINNER: 'Beginner', INTERMEDIATE: 'Intermediate', ADVANCED: 'Advanced' };

/** What Apli.ai can tell about a simulation before a person reads it. */
function simFlags(s: SimToCheck): Flag[] {
  const flags: Flag[] = [];
  const minutes = s.tasks.reduce((n, t) => n + t.minutes, 0);
  const stated = s.hours * 60;
  if (s.company.status !== 'VERIFIED') flags.push({ tone: 'stop', text: 'Company not verified' });
  if (minutes && Math.abs(minutes - stated) / stated > 0.35) {
    flags.push({ tone: 'warn', text: `Says ${s.hours} hrs, tasks add up to ${hrs(minutes)}` });
  }
  const shortBriefs = s.tasks.filter((t) => t.brief.trim().length < 80).map((t) => t.position);
  if (shortBriefs.length) flags.push({ tone: 'warn', text: `Short brief: task ${shortBriefs.join(', ')}` });
  const untested = s.tasks.filter((t) => !(t.pages ?? []).some((p) => p.kind === 'check')).length;
  if (untested === s.tasks.length) flags.push({ tone: 'info', text: 'No tests in any task' });
  else if (untested) flags.push({ tone: 'info', text: `${untested} of ${s.tasks.length} tasks have no test` });
  if (!s.about?.trim()) flags.push({ tone: 'info', text: 'No “why this work matters”' });
  if (!s.coverUrl) flags.push({ tone: 'info', text: 'No cover picture' });
  if (!flags.some((f) => f.tone !== 'info')) flags.unshift({ tone: 'ok', text: 'Nothing stands out' });
  return flags;
}

const SIM_NOTES: Note[] = [
  { label: 'Hours don’t match', text: 'The hours you give do not match the tasks - please make them agree.' },
  { label: 'Brief too short', text: 'One of the briefs is too short for a student to start from. Say what they have, and what to produce.' },
  { label: 'Unfair question', text: 'A test question has more than one fair answer. Reword it or accept both.' },
  { label: 'Real data', text: 'Please remove anything that looks like real people’s data and use made-up examples.' },
];

function SimulationPanel({ sim: s, onBack, onDone }: { sim: SimToCheck; onBack: () => void; onDone: (next: SimToCheck[], message: string) => void }) {
  const flags = simFlags(s);
  const minutes = s.tasks.reduce((n, t) => n + t.minutes, 0);
  const [open, setOpen] = useState<number[]>([0]);
  const all = open.length === s.tasks.length;

  return (
    <article className="co-panel co-panel-full rv-panel" aria-label={s.title}>
      <div className="co-panel-scroll">
        <button type="button" className="link-btn rv-back" onClick={onBack}>
          ← All simulations
        </button>
        <header className="rv-panel-head">
          <p className="rv-kicker">
            {s.company.name}
            <span className={`rv-pill ${s.company.status === 'VERIFIED' ? 'is-ok' : 'is-stop'}`}>
              {s.company.status === 'VERIFIED' ? 'Verified' : s.company.status.toLowerCase().replace('_', ' ')}
            </span>
          </p>
          <h2>{s.title}</h2>
          <p className="muted">Sent {dateLabel(s.submittedAt)}</p>
        </header>

        <dl className="rv-facts">
          <Fact k="Field" v={s.field} />
          <Fact k="Level" v={LEVEL[s.level]} />
          <Fact k="Says" v={`${s.hours} hrs`} />
          <Fact k="Tasks add up to" v={hrs(minutes)} />
          <Fact k="Tasks" v={String(s.tasks.length)} />
          <Fact k="Pictures & videos" v={String((s.media ?? []).length + s.tasks.reduce((n, t) => n + (t.media ?? []).length, 0))} />
        </dl>

        <section className="rv-section">
          <h3>Things to look at</h3>
          <ul className="rv-flags">
            {flags.map((f, i) => (
              <li key={i} className={`is-${f.tone}`}>
                <span aria-hidden="true">{f.tone === 'ok' ? '✓' : f.tone === 'info' ? 'i' : '!'}</span>
                {f.text}
              </li>
            ))}
          </ul>
        </section>

        <section className="rv-section">
          <h3>What students read first</h3>
          <p className="rv-summary">{s.summary}</p>
          {s.about && <Clamp text={s.about} />}
          {s.skills.length > 0 && (
            <p className="rv-chips">
              {s.skills.map((k) => (
                <span key={k}>{k}</span>
              ))}
            </p>
          )}
          {s.videoUrl && (
            <p className="rv-small">
              Intro video:{' '}
              <a href={s.videoUrl} target="_blank" rel="noreferrer">
                {s.videoUrl}
              </a>
            </p>
          )}
          {(s.media ?? []).length > 0 && <MediaGallery items={s.media} title={`Pictures and videos (${s.media.length})`} compact />}
        </section>

        <section className="rv-section">
          <div className="rv-section-head">
            <h3>Tasks</h3>
            <button type="button" className="link-btn" onClick={() => setOpen(all ? [] : s.tasks.map((_, i) => i))}>
              {all ? 'Close all' : 'Open all'}
            </button>
          </div>
          <ol className="rv-acc">
            {s.tasks.map((t, i) => {
              const tests = (t.pages ?? []).filter((p): p is Extract<PageDraft, { kind: 'check' }> => p.kind === 'check');
              const qs = tests.reduce((n, p) => n + p.questions.length, 0);
              const isOpen = open.includes(i);
              return (
                <li key={t.position} className={isOpen ? 'is-open' : ''}>
                  <button
                    type="button"
                    className="rv-acc-head"
                    aria-expanded={isOpen}
                    onClick={() => setOpen(isOpen ? open.filter((x) => x !== i) : [...open, i])}
                  >
                    <span className="rv-acc-n">{t.position}</span>
                    <span className="rv-acc-title">
                      <b>{t.title}</b>
                      <span>
                        {t.minutes} min · {qs ? `test, ${qs} question${qs === 1 ? '' : 's'}` : 'no test'} · hands in {handInWords(t)}
                      </span>
                    </span>
                    <span className="rv-acc-caret" aria-hidden="true">
                      ▾
                    </span>
                  </button>
                  {isOpen && <TaskBody task={t} />}
                </li>
              );
            })}
          </ol>
        </section>
      </div>

      <Decide
        notes={SIM_NOTES}
        approveLabel="Make it live"
        approveBusy="Making it live…"
        approveBlocked={s.company.status !== 'VERIFIED' ? 'Verify the company first, in Companies.' : null}
        approveHint="Students see it straight away."
        changesLabel="Send back to the company"
        placeholder="What the company should change before it goes live. Optional when you make it live."
        decide={async (decision, note) => {
          const next = await simulationCheckApi.decide(s.id, decision, note);
          onDone(next, decision === 'approve' ? `“${s.title}” is live.` : `“${s.title}” went back to ${s.company.name} with your note.`);
        }}
      />
    </article>
  );
}

function TaskBody({ task: t }: { task: SimToCheck['tasks'][number] }) {
  return (
    <div className="rv-acc-body">
      <p className="rv-brief-text">{t.brief}</p>
      {(t.learn.length > 0 || t.steps.length > 0) && (
        <div className="rv-two">
          {t.learn.length > 0 && (
            <div>
              <h4>What they will learn</h4>
              <ul>
                {t.learn.map((x) => (
                  <li key={x}>{x}</li>
                ))}
              </ul>
            </div>
          )}
          {t.steps.length > 0 && (
            <div>
              <h4>What they will do</h4>
              <ol>
                {t.steps.map((x) => (
                  <li key={x}>{x}</li>
                ))}
              </ol>
            </div>
          )}
        </div>
      )}
      {(t.media ?? []).length > 0 && <MediaGallery items={t.media} title="Explained with" compact />}

      {(t.pages ?? []).map((p, i) =>
        p.kind === 'read' ? (
          <div key={i} className="rv-page-read">
            <h4>Page to read: {p.title}</h4>
            <Clamp text={p.body} lines={4} />
          </div>
        ) : (
          <div key={i} className="rv-test">
            <h4>
              Test: {p.title} <span>right answers shown</span>
            </h4>
            <ol>
              {p.questions.map((q, j) => (
                <Question key={j} q={q} />
              ))}
            </ol>
          </div>
        ),
      )}

      <div className="rv-handin">
        <h4>Hand-in</h4>
        <p>
          {t.handInKinds.map((k) => HAND_IN_KINDS.find((x) => x.key === k)?.label).join(' · ')}
          {t.handInKinds.includes('file') && (
            <span className="rv-small"> - files: {FILE_TYPES.filter((f) => t.fileTypes.includes(f.key)).map((f) => f.label).join(', ')}</span>
          )}
        </p>
        {t.handIn && <p className="rv-small">&ldquo;{t.handIn}&rdquo;</p>}
      </div>
    </div>
  );
}

const Q_KIND: Record<string, string> = { text: 'Written answer', one: 'Pick one', many: 'Pick several', sort: 'Drag into groups', order: 'Drag into order' };

function Question({ q }: { q: QuestionDraft }) {
  const kind = q.kind === 'choice' ? (q.multiple ? 'many' : 'one') : q.kind;
  return (
    <li className="rv-q">
      <p className="rv-q-prompt">
        <span className="rv-q-kind">{Q_KIND[kind]}</span>
        {q.prompt}
      </p>
      {q.kind === 'choice' && (
        <ul className="rv-opts">
          {q.options.map((o, i) => (
            <li key={i} className={q.correct.includes(i) ? 'is-right' : ''}>
              <span aria-hidden="true">{q.correct.includes(i) ? '✓' : ''}</span>
              {o}
              {q.correct.includes(i) && <span className="sr-only"> (right answer)</span>}
            </li>
          ))}
        </ul>
      )}
      {q.kind === 'sort' && (
        <div className="rv-groups">
          {q.groups.map((g, gi) => (
            <div key={gi}>
              <b>{g}</b>
              <ul>
                {q.items
                  .filter((it) => it.group === gi)
                  .map((it, k) => (
                    <li key={k}>{it.text}</li>
                  ))}
              </ul>
            </div>
          ))}
        </div>
      )}
      {q.kind === 'order' && (
        <ol className="rv-order">
          {q.items.map((it, i) => (
            <li key={i}>{it}</li>
          ))}
        </ol>
      )}
      {q.kind === 'text' && (
        <p className="rv-small">
          Read by the reviewer{q.minWords ? ` · at least ${q.minWords} words` : ''}
          {q.hint ? ` · hint: “${q.hint}”` : ''}
        </p>
      )}
      {q.explain && <p className="rv-explain-note">Why: {q.explain}</p>}
    </li>
  );
}

/* ---------- One student's work ---------------------------------------- */

const WORK_NOTES: Note[] = [
  { label: 'Task half done', text: 'Please answer every part of the brief - one task is only half done.' },
  { label: 'Link won’t open', text: 'The link does not open for us. Make it viewable by anyone with the link.' },
  { label: 'Explain more', text: 'Explain how you reached your answer, not only the answer.' },
];

function WorkPanel({ item: r, onBack, onDone }: { item: ReviewItem; onBack: () => void; onDone: (next: ReviewItem[], message: string) => void }) {
  return (
    <article className="co-panel co-panel-full rv-panel" aria-label={`${r.student.name}: ${r.simulation.title}`}>
      <div className="co-panel-scroll">
        <button type="button" className="link-btn rv-back" onClick={onBack}>
          ← All work
        </button>
        <header className="rv-panel-head">
          <p className="rv-kicker">
            {r.simulation.title} · {r.simulation.company}
          </p>
          <h2>{r.student.name}</h2>
          <p className="muted">
            {r.student.email}
            {r.student.college ? ` · ${r.student.college}` : ''} · sent {dateLabel(r.submittedAt)}
          </p>
        </header>

        <section className="rv-section">
          <h3>Tasks</h3>
          <ol className="rv-work">
            {r.tasks.map((t) => (
              <li key={t.id}>
                <h4>
                  <span className="rv-acc-n">{t.position}</span> {t.title}
                </h4>
                {t.checks.length > 0 && (
                  <p className="rv-chips">
                    {t.checks.map((c, i) => (
                      <span key={i} className={c.score !== null && c.total && c.score === c.total ? 'is-ok' : ''}>
                        {c.title}: {c.score === null ? 'not answered' : c.total ? `${c.score}/${c.total}` : 'written'}
                      </span>
                    ))}
                  </p>
                )}
                {t.checks
                  .flatMap((c) => c.written)
                  .filter((w) => w.answer)
                  .map((w, i) => (
                    <div key={i} className="rv-written">
                      <b>{w.prompt}</b>
                      <p>{w.answer}</p>
                    </div>
                  ))}
                {t.answer && <p className="rv-answer-text">{t.answer}</p>}
                <p className="rv-links">
                  {t.link && (
                    <a href={t.link} target="_blank" rel="noreferrer" className="rv-link">
                      {t.link} ↗
                    </a>
                  )}
                  {t.fileUrl && <FileLink url={t.fileUrl} name={t.fileName} className="rv-link" />}
                </p>
                {!t.answer && !t.link && !t.fileUrl && <p className="rv-small">Nothing handed in for this task.</p>}
              </li>
            ))}
          </ol>
        </section>

        <section className="rv-section">
          <h3>How they explain their work</h3>
          <div className="rv-written">
            <b>How they went about it</b>
            <p>{r.explainHow || '-'}</p>
          </div>
          <div className="rv-written">
            <b>What they would do differently</b>
            <p>{r.explainChange || '-'}</p>
          </div>
        </section>
      </div>

      <Decide
        notes={WORK_NOTES}
        approveLabel="Approve and issue certificate"
        approveBusy="Approving…"
        approveBlocked={null}
        approveHint="The student gets a verified certificate."
        changesLabel="Send back to the student"
        placeholder="What needs changing, and in which task. Optional when you approve."
        decide={async (decision, note) => {
          const next = await reviewApi.decide(r.runId, decision, note);
          onDone(next.reviews, decision === 'approve' ? `${r.student.name}'s certificate is issued.` : `Sent back to ${r.student.name} with your note.`);
        }}
      />
    </article>
  );
}

/* ---------- The decision, always on screen ------------------------------ */

/** A ready-made note: a short label on the button, the full sentence added to the note. */
type Note = { label: string; text: string };

function Decide(props: {
  notes: Note[];
  approveLabel: string;
  approveBusy: string;
  approveBlocked: string | null;
  approveHint: string;
  changesLabel: string;
  placeholder: string;
  decide: (decision: 'approve' | 'changes', note?: string) => Promise<void>;
}) {
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState<'approve' | 'changes' | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function go(decision: 'approve' | 'changes') {
    setBusy(decision);
    setError(null);
    try {
      await props.decide(decision, note.trim() || undefined);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Could not save the decision. Try again.');
      setBusy(null);
    }
  }

  return (
    <div className="co-decide rv-decide">
      <label className="sr-only" htmlFor="rv-note">
        Note
      </label>
      <textarea id="rv-note" className="input" rows={2} value={note} onChange={(e) => setNote(e.target.value)} placeholder={props.placeholder} />
      <div className="rv-quick" role="group" aria-label="Add a ready-made note">
        <span>Add:</span>
        {props.notes.map((n) => (
          <button
            key={n.label}
            type="button"
            title={n.text}
            disabled={note.includes(n.text)}
            onClick={() => setNote((v) => (v.trim() ? `${v.trim()}\n${n.text}` : n.text))}
          >
            + {n.label}
          </button>
        ))}
      </div>
      {error && <p className="notice notice-stop">{error}</p>}
      <div className="rv-decide-row">
        <button type="button" className="btn btn-ghost" onClick={() => go('changes')} disabled={busy !== null || !note.trim()} title={note.trim() ? undefined : 'Write a note first'}>
          {busy === 'changes' ? 'Sending…' : props.changesLabel}
        </button>
        <button type="button" className="btn btn-primary" onClick={() => go('approve')} disabled={busy !== null || Boolean(props.approveBlocked)}>
          {busy === 'approve' ? props.approveBusy : props.approveLabel}
        </button>
      </div>
      <p className="rv-small">{props.approveBlocked ?? (note.trim() ? props.approveHint : `${props.approveHint} To send it back, write a note first.`)}</p>
    </div>
  );
}

/* ---------- Small pieces ---------------------------------------------- */

function Fact({ k, v }: { k: string; v: string }) {
  return (
    <div>
      <dt>{k}</dt>
      <dd>{v}</dd>
    </div>
  );
}

/** Long text, a few lines at first. */
function Clamp({ text, lines = 3 }: { text: string; lines?: number }) {
  const [more, setMore] = useState(false);
  const long = text.length > lines * 110;
  return (
    <div className="rv-clamp">
      <p className={long && !more ? 'is-clamped' : ''} style={{ WebkitLineClamp: lines }}>
        {text}
      </p>
      {long && (
        <button type="button" className="link-btn" onClick={() => setMore(!more)}>
          {more ? 'Show less' : 'Show all'}
        </button>
      )}
    </div>
  );
}

function handInWords(t: SimToCheck['tasks'][number]): string {
  const words = { text: 'written', link: 'a link', file: 'a file' } as const;
  return t.handInKinds.map((k) => words[k]).join(' / ');
}

const time = (d: string | null) => (d ? new Date(d).getTime() : 0);
const hrs = (minutes: number) => `${Math.round(minutes / 6) / 10} hrs`;

function daysSince(d: string | null): number | null {
  if (!d) return null;
  return Math.max(0, Math.floor((Date.now() - new Date(d).getTime()) / 86_400_000));
}

function ageLabel(days: number | null): string {
  if (days === null) return '';
  if (days === 0) return 'Today';
  if (days === 1) return '1 day';
  return `${days} days`;
}

function waitNote(days: number | null): string {
  if (days === null) return 'none waiting';
  return days === 0 ? 'oldest sent today' : `oldest waiting ${days} day${days === 1 ? '' : 's'}`;
}

function dateLabel(d: string | null): string {
  if (!d) return '-';
  return new Date(d).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
}
