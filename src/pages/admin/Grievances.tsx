import { useState } from 'react';
import AdminLayout from './AdminLayout';
import Grievances from '../shared/Grievances';
import { ApiError } from '../../api/client';
import { DEFAULT_GRIEVANCE_RULES, daysText, grievanceApi, useGrievanceRules, type GrievanceRules } from '../../api/grievances';

/** The university's grievance desk: what colleges did not settle, and what was sent straight here. */
export default function AdminGrievances() {
  const [rules, setRules] = useGrievanceRules();
  const [editing, setEditing] = useState(false);

  return (
    <AdminLayout>
      <header className="page-head">
        <div>
          <p className="eyebrow">Grievance redressal</p>
          <h1>Grievances escalated to the university</h1>
          <p className="page-lede">
            Ones a college did not resolve within {daysText(rules.collegeDays)}, ones the raiser was not satisfied with,
            and ones sent here directly. Reply within {daysText(rules.respondDays)} and decide within{' '}
            {daysText(rules.universityDays)}. The university’s decision is final.{' '}
            <button type="button" className="gv-link" onClick={() => setEditing((e) => !e)}>
              {editing ? 'Close' : 'Change these days'}
            </button>
          </p>
        </div>
      </header>
      {editing && (
        <RulesForm
          rules={rules}
          onSaved={(r) => {
            setRules(r);
            setEditing(false);
          }}
        />
      )}
      <Grievances desk="university" />
    </AdminLayout>
  );
}

const FIELDS: { key: keyof GrievanceRules; label: string; hint: string; max: number }[] = [
  { key: 'respondDays', label: 'First reply due within', hint: 'At the college, and again at the university once escalated.', max: 30 },
  { key: 'collegeDays', label: 'College must resolve within', hint: 'Past this, it goes to the university by itself.', max: 60 },
  { key: 'universityDays', label: 'University decides within', hint: 'From when it reaches the university.', max: 90 },
  { key: 'autoCloseDays', label: 'A resolved grievance closes after', hint: 'If the person who raised it neither accepts nor escalates.', max: 60 },
];

/** The institution's turnaround: every college's grievances run on it. */
function RulesForm({ rules, onSaved }: { rules: GrievanceRules; onSaved: (r: GrievanceRules) => void }) {
  const [draft, setDraft] = useState<Record<keyof GrievanceRules, string>>({
    respondDays: String(rules.respondDays),
    collegeDays: String(rules.collegeDays),
    universityDays: String(rules.universityDays),
    autoCloseDays: String(rules.autoCloseDays),
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function save() {
    setBusy(true);
    setError('');
    try {
      const next = Object.fromEntries(FIELDS.map((f) => [f.key, Number(draft[f.key])])) as unknown as GrievanceRules;
      onSaved(await grievanceApi.saveRules(next));
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Could not save.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="gv-raise gv-rules" aria-label="Grievance turnaround">
      <h2>Turnaround for every college</h2>
      <p className="gv-muted">
        In days. A change applies to grievances raised or escalated from now on; deadlines already set stay as they are.
      </p>
      <div className="gv-rules-grid">
        {FIELDS.map((f) => (
          <label key={f.key} className="gv-field">
            <span>{f.label}</span>
            <span className="gv-rules-input">
              <input
                type="number"
                min={1}
                max={f.max}
                value={draft[f.key]}
                onChange={(e) => setDraft({ ...draft, [f.key]: e.target.value })}
              />
              days
            </span>
            <em>
              {f.hint} Default {DEFAULT_GRIEVANCE_RULES[f.key]}.
            </em>
          </label>
        ))}
      </div>
      {error && (
        <p className="gv-error" role="alert">
          {error}
        </p>
      )}
      <div className="gv-buttons">
        <button type="button" className="gv-btn is-primary" disabled={busy} onClick={() => void save()}>
          {busy ? 'Saving…' : 'Save'}
        </button>
      </div>
    </section>
  );
}
