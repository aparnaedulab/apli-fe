import { useEffect, useState } from 'react';
import { ApiError } from '../../api/client';
import { misApi, type TargetKey, type TargetReport, type TargetValues } from '../../api/mis';

/**
 * Outcome targets: each one with where the university stands, counted from
 * the records. Given a start and a due date, each also says whether it is on
 * pace - a straight line from start to due date.
 */

const PACE = { DONE: { label: 'Reached', tone: 'is-good' }, ON_PACE: { label: 'On pace', tone: 'is-good' }, BEHIND: { label: 'Behind', tone: 'is-warn' } } as const;
const day = (iso: string) => new Date(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
const n = (v: number) => v.toLocaleString('en-IN');
const KEYS: TargetKey[] = ['modules', 'completions', 'placed', 'companies', 'simulations'];

export default function Targets({ canEdit }: { canEdit: boolean }) {
  const [data, setData] = useState<TargetReport | null>(null);
  const [form, setForm] = useState<TargetValues | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    misApi
      .targets()
      .then(setData)
      .catch((e) => setError(e instanceof ApiError ? e.message : 'Could not load the targets.'));
  }, []);

  const save = async (fn: () => Promise<TargetReport>) => {
    setBusy(true);
    setError('');
    try {
      setData(await fn());
      setForm(null);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Could not save the targets.');
    } finally {
      setBusy(false);
    }
  };

  if (!data) return error ? <p className="gv-error">{error}</p> : <p className="gv-muted">Loading…</p>;
  const t = data.targets;

  return (
    <>
      <p className="gv-muted mis-note">
        {t.isDefault ? 'The RFP’s targets, to reach within two years of going live.' : 'Your university’s targets.'}{' '}
        {t.startsOn && t.dueBy
          ? `Counting from ${day(t.startsOn)} to ${day(t.dueBy)}: ${data.elapsedPct}% of the time has gone.`
          : 'Set a start and due date to see whether each is on pace.'}{' '}
        Every figure is counted from the records.
      </p>
      {error && <p className="gv-error">{error}</p>}

      <ul className="tg-list">
        {data.rows.map((r) => (
          <li key={r.key} className="tg-row">
            <div className="tg-head">
              <b>{r.label}</b>
              {r.pace && <span className={`gv-pill ${PACE[r.pace].tone}`}>{PACE[r.pace].label}</span>}
            </div>
            <div className="tg-figure">
              <span className="tg-value">{n(r.value)}</span>
              <span className="gv-muted"> of {n(r.target)}</span>
            </div>
            <div
              className="tg-bar"
              role="progressbar"
              aria-label={r.label}
              aria-valuemin={0}
              aria-valuemax={r.target}
              aria-valuenow={Math.min(r.value, r.target)}
            >
              <i style={{ width: `${r.pct}%` }} />
              {r.expected !== null && r.pace !== 'DONE' && <b className="tg-mark" style={{ left: `${Math.min(100, (r.expected / r.target) * 100)}%` }} title={`Expected by now: ${n(r.expected)}`} />}
            </div>
            <p className="gv-muted tg-note">
              {r.pct}% · {r.note}
              {r.expected !== null && r.pace !== 'DONE' ? ` · ${n(r.expected)} expected by now` : ''}
              {r.platformWide ? ' · across Apli.ai' : ''}
            </p>
          </li>
        ))}
      </ul>

      {canEdit && !form && (
        <div className="tg-actions">
          <button type="button" className="gv-btn" onClick={() => setForm({ ...t, startsOn: t.startsOn?.slice(0, 10) ?? null, dueBy: t.dueBy?.slice(0, 10) ?? null })}>
            Change targets
          </button>
          {!t.isDefault && (
            <button type="button" className="gv-btn" disabled={busy} onClick={() => void save(misApi.resetTargets)}>
              Back to the RFP’s targets
            </button>
          )}
        </div>
      )}
      {form && (
        <form
          className="tg-form"
          onSubmit={(e) => {
            e.preventDefault();
            void save(() => misApi.saveTargets(form));
          }}
        >
          {KEYS.map((k) => (
            <label key={k}>
              <span>{data.rows.find((r) => r.key === k)?.label}</span>
              <input type="number" min={1} value={form[k]} onChange={(e) => setForm({ ...form, [k]: Number(e.target.value) })} />
            </label>
          ))}
          <label>
            <span>Counting from</span>
            <input type="date" value={form.startsOn ?? ''} onChange={(e) => setForm({ ...form, startsOn: e.target.value || null })} />
          </label>
          <label>
            <span>Due by</span>
            <input type="date" value={form.dueBy ?? ''} onChange={(e) => setForm({ ...form, dueBy: e.target.value || null })} />
          </label>
          <div className="tg-actions">
            <button type="submit" className="gv-btn is-primary" disabled={busy}>
              {busy ? 'Saving…' : 'Save targets'}
            </button>
            <button type="button" className="gv-btn" onClick={() => setForm(null)}>
              Cancel
            </button>
          </div>
        </form>
      )}
    </>
  );
}
