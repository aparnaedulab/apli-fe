import { useEffect, useState, type FormEvent } from 'react';
import { ApiError } from '../../../api/client';
import { platformApi, type HelpQuestionInput } from '../../../api/platform';
import type { StepProps } from '../Onboarding';
import { StepFooter, fieldErrors } from '../ui';

/** A question being edited, with a local key for React. */
interface Row extends HelpQuestionInput {
  key: string;
}

let next = 0;
const keyed = (q: HelpQuestionInput): Row => ({ ...q, key: `q${next++}` });

const DESK = [
  { key: 'supportEmail', label: 'Help email', type: 'email', placeholder: 'placement@university.example' },
  { key: 'supportPhone', label: 'Phone', type: 'tel', placeholder: '+91 90000 00000' },
  { key: 'supportWhatsapp', label: 'WhatsApp', type: 'tel', placeholder: '+91 90000 00000' },
  { key: 'supportAltPhone', label: 'Other phone', type: 'tel', placeholder: 'Optional' },
  { key: 'officeHours', label: 'Office hours', type: 'text', placeholder: 'Mon-Fri, 10am-5pm' },
] as const;
type DeskKey = (typeof DESK)[number]['key'];

/**
 * Help desk: who a student or a college contacts, and the questions and
 * answers in the help panel on every student page.
 *
 * The questions start from the platform's standard ones, so nobody begins
 * with a blank page; beside them is the panel as a student will see it.
 */
export default function HelpStep({ state, onSaved, goto }: StepProps) {
  const t = state!.tenant;
  const [desk, setDesk] = useState<Record<DeskKey, string>>(() => ({
    supportEmail: t.supportEmail ?? '',
    supportPhone: t.supportPhone ?? '',
    supportWhatsapp: t.supportWhatsapp ?? '',
    supportAltPhone: t.supportAltPhone ?? '',
    officeHours: t.officeHours ?? '',
  }));
  const [rows, setRows] = useState<Row[] | null>(null);
  const [isDefault, setIsDefault] = useState(false);
  const [preview, setPreview] = useState<number | null>(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});

  useEffect(() => {
    platformApi
      .help(t.id)
      .then((r) => {
        setRows(r.questions.map(keyed));
        setIsDefault(r.isDefault);
      })
      .catch((err) => setError(err instanceof ApiError ? err.message : 'Could not load the questions.'));
  }, [t.id]);

  function update(key: string, patch: Partial<HelpQuestionInput>) {
    setRows((rs) => rs!.map((r) => (r.key === key ? { ...r, ...patch } : r)));
  }

  function move(key: string, by: -1 | 1) {
    setRows((rs) => {
      const list = [...rs!];
      const i = list.findIndex((r) => r.key === key);
      const j = i + by;
      if (j < 0 || j >= list.length) return list;
      [list[i], list[j]] = [list[j]!, list[i]!];
      return list;
    });
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!rows) return;
    const incomplete = rows.find((r) => r.question.trim().length < 5 || r.answer.trim().length < 5);
    if (incomplete) {
      setError('Every question needs both a question and an answer - or remove the empty one.');
      return;
    }
    setBusy(true);
    setError(null);
    setErrors({});
    try {
      await platformApi.saveSettings(t.id, { support: desk });
      const res = await platformApi.saveHelp(
        t.id,
        rows.map(({ question, answer, isVisible }) => ({ question: question.trim(), answer: answer.trim(), isVisible })),
      );
      onSaved(res, 'people');
    } catch (err) {
      // Field paths come back as support.supportEmail: keep the last part.
      const raw = fieldErrors(err);
      setErrors(Object.fromEntries(Object.entries(raw).map(([k, v]) => [k.split('.').pop()!, v])));
      setError(err instanceof ApiError ? err.message : 'Could not save. Try again.');
    } finally {
      setBusy(false);
    }
  }

  const visible = (rows ?? []).filter((r) => r.isVisible && r.question.trim());
  const filled = DESK.filter((d) => desk[d.key].trim()).length;

  return (
    <>
      <div className="sc-stack">
        <section className="sc-card sc-add">
          <div className="sc-add-head">
            <h2 className="sc-h">Help desk contacts</h2>
            <span className="f-hint">Shown to students and colleges on the sign-in page and in the portal’s help panel.</span>
          </div>
          <div className="hd-grid">
            {DESK.map((d) => (
              <label key={d.key} className={`sc-field ${d.key === 'officeHours' ? 'is-wide' : ''}`}>
                <span>{d.label}</span>
                <input
                  className={`input ${errors[d.key] ? 'is-invalid' : ''}`}
                  type={d.type}
                  value={desk[d.key]}
                  onChange={(e) => setDesk({ ...desk, [d.key]: e.target.value })}
                  placeholder={d.placeholder}
                />
                {errors[d.key] && <small className="f-error">{errors[d.key]}</small>}
              </label>
            ))}
          </div>
          {filled === 0 && (
            <div className="sc-under">
              <span className="f-hint">With none filled in, students see Apli.ai’s own help desk.</span>
            </div>
          )}
        </section>

        <section className="sc-card sc-list">
          <div className="sc-list-head">
            <h2 className="sc-h">
              Questions students see
              <span className="hd-sub">
                {isDefault
                  ? ' · the standard set - keep, reword or hide any'
                  : ` · ${visible.length} shown${rows && rows.length > visible.length ? `, ${rows.length - visible.length} hidden` : ''}`}
              </span>
            </h2>
            <button type="button" className="btn btn-secondary btn-sm" onClick={() => setRows((rs) => [...rs!, keyed({ question: '', answer: '', isVisible: true })])}>
              + Add a question
            </button>
          </div>

          {!rows ? (
            <div className="sc-empty">
              <span>Loading…</span>
            </div>
          ) : (
            <div className="hs">
              <ol className="hs-list">
                {rows.map((r, i) => (
                  <li key={r.key} className={`hs-item ${r.isVisible ? '' : 'is-hidden'}`}>
                    <div className="hs-item-head">
                      <span className="hs-n">{i + 1}</span>
                      <label className="hs-show">
                        <input type="checkbox" checked={r.isVisible} onChange={(e) => update(r.key, { isVisible: e.target.checked })} />
                        {r.isVisible ? 'Shown' : 'Hidden'}
                      </label>
                      <span className="hs-tools">
                        <button type="button" className="icon-btn" onClick={() => move(r.key, -1)} disabled={i === 0} aria-label="Move up">
                          ↑
                        </button>
                        <button type="button" className="icon-btn" onClick={() => move(r.key, 1)} disabled={i === rows.length - 1} aria-label="Move down">
                          ↓
                        </button>
                        <button type="button" className="icon-btn hs-del" onClick={() => setRows((rs) => rs!.filter((x) => x.key !== r.key))} aria-label="Remove">
                          ×
                        </button>
                      </span>
                    </div>
                    <input
                      className="input hs-q"
                      value={r.question}
                      onChange={(e) => update(r.key, { question: e.target.value })}
                      onFocus={() => setPreview(visible.findIndex((v) => v.key === r.key))}
                      placeholder="The question, as a student would ask it"
                      maxLength={300}
                    />
                    <textarea
                      className="input hs-a"
                      value={r.answer}
                      onChange={(e) => update(r.key, { answer: e.target.value })}
                      onFocus={() => setPreview(visible.findIndex((v) => v.key === r.key))}
                      placeholder="A short, plain answer"
                      rows={3}
                      maxLength={3000}
                    />
                  </li>
                ))}
                {rows.length === 0 && <li className="hs-empty">No questions. Students will see the standard ones until you add some.</li>}
              </ol>

              <aside className="hs-preview" aria-label="Preview">
                <p className="hs-preview-tag">What students see</p>
                <div className="hs-panel">
                  <p className="hs-panel-tag">Questions &amp; answers</p>
                  <ul>
                    {visible.map((v, i) => (
                      <li key={v.key} className={preview === i ? 'is-open' : ''}>
                        <button type="button" onClick={() => setPreview(preview === i ? null : i)}>
                          <span>{v.question}</span>
                          <i aria-hidden="true" />
                        </button>
                        {preview === i && <p>{v.answer || '…'}</p>}
                      </li>
                    ))}
                    {visible.length === 0 && <li className="hs-panel-none">Nothing shown yet.</li>}
                  </ul>
                  {(desk.supportEmail || desk.supportPhone || desk.supportWhatsapp) && (
                    <div className="hd-panel-desk">
                      <p className="hs-panel-tag">Still stuck?</p>
                      {desk.supportEmail && <span>✉ {desk.supportEmail}</span>}
                      {desk.supportPhone && <span>☎ {desk.supportPhone}</span>}
                      {desk.supportWhatsapp && <span>WhatsApp {desk.supportWhatsapp}</span>}
                      {desk.officeHours && <small>{desk.officeHours}</small>}
                    </div>
                  )}
                </div>
              </aside>
            </div>
          )}
        </section>
      </div>

      <form className="sc-foot-form" onSubmit={submit} noValidate>
        <StepFooter
          busy={busy}
          error={error}
          onBack={() => goto('features')}
          submitLabel="Save & continue"
          note={rows ? `${filled} contact${filled === 1 ? '' : 's'} · ${visible.length} question${visible.length === 1 ? '' : 's'} shown` : null}
        />
      </form>
    </>
  );
}
