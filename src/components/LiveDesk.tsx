import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { ApiError } from '../api/client';
import { hostLiveApi, whenText, type HostKind, type HostedSession } from '../api/liveSessions';
import './live.css';

const AUDIENCE: Record<HostKind, string> = {
  campus: 'Every student of your college sees it and can save a seat.',
  admin: 'Every student of the university’s colleges and departments sees it and can save a seat.',
  company: 'Every student on Apli.ai sees it, or only those who applied to you.',
};

/** A local date-time for an input, an hour or so from now on the hour. */
function nextHour() {
  const d = new Date(Date.now() + 90 * 60_000);
  d.setMinutes(0, 0, 0);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:00`;
}

/**
 * Hosting live sessions, for a college's placement cell, a company or the
 * university: plan one, see how many saved a seat and came, open the room.
 * Never who: only counts.
 */
export function LiveDesk({ kind, roomPath }: { kind: HostKind; roomPath: (id: string) => string }) {
  const api = useMemo(() => hostLiveApi(kind), [kind]);
  const [list, setList] = useState<HostedSession[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [fields, setFields] = useState<Record<string, string>>({});
  const [adding, setAdding] = useState(false);
  const [busy, setBusy] = useState(false);
  const [form, setForm] = useState({ title: '', about: '', speaker: '', startsAt: nextHour(), durationMin: '60', seats: '', link: '', onlyApplicants: false });

  useEffect(() => {
    api.list().then(setList, (e) => setError(e instanceof ApiError ? e.message : 'Could not load your sessions.'));
  }, [api]);

  const set = (k: keyof typeof form) => (e: { target: { value: string } }) => setForm((f) => ({ ...f, [k]: e.target.value }));

  async function save(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    setFields({});
    try {
      setList(
        await api.create({
          title: form.title,
          about: form.about,
          speaker: form.speaker || null,
          startsAt: new Date(form.startsAt).toISOString(),
          durationMin: Number(form.durationMin),
          seats: form.seats ? Number(form.seats) : null,
          link: form.link || null,
          onlyApplicants: form.onlyApplicants,
        }),
      );
      setAdding(false);
      setForm((f) => ({ ...f, title: '', about: '', speaker: '', seats: '', link: '' }));
    } catch (err) {
      if (err instanceof ApiError) {
        setError(err.message);
        setFields(Object.fromEntries((err.fields ?? []).map((f) => [f.path, f.message])));
      } else setError('Could not save it.');
    } finally {
      setBusy(false);
    }
  }

  async function cancel(s: HostedSession) {
    setError(null);
    try {
      setList(await api.cancel(s.id));
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not cancel it.');
    }
  }

  const upcoming = (list ?? []).filter((s) => !s.over && !s.cancelledAt).sort((a, b) => a.startsAt.localeCompare(b.startsAt));
  const past = (list ?? []).filter((s) => s.over || s.cancelledAt);

  return (
    <div className="ls">
      <header className="ls-head">
        <div>
          <h1>Live sessions</h1>
          <p>Talks, workshops and Q&amp;A on video. {AUDIENCE[kind]} You see how many saved a seat and how many came, never who.</p>
        </div>
        {!adding && (
          <button type="button" className="sa-btn" onClick={() => setAdding(true)}>
            Plan a session
          </button>
        )}
      </header>

      {error && <p className="sa-alert">{error}</p>}

      {adding && (
        <form className="ls-form" onSubmit={save}>
          <label>
            <span>Title</span>
            <input value={form.title} onChange={set('title')} placeholder="e.g. How to prepare for aptitude rounds" maxLength={160} />
            {fields.title && <em>{fields.title}</em>}
          </label>
          <label>
            <span>What it is about</span>
            <textarea rows={4} value={form.about} onChange={set('about')} placeholder="What students will learn or can ask about." />
            {fields.about && <em>{fields.about}</em>}
          </label>
          <label>
            <span>Speaker (optional)</span>
            <input value={form.speaker} onChange={set('speaker')} placeholder="Name and role" maxLength={160} />
          </label>
          <div className="ls-row">
            <label>
              <span>Starts</span>
              <input type="datetime-local" value={form.startsAt} onChange={set('startsAt')} />
              {fields.startsAt && <em>{fields.startsAt}</em>}
            </label>
            <label>
              <span>Minutes</span>
              <input type="number" min={15} max={240} step={15} value={form.durationMin} onChange={set('durationMin')} />
              {fields.durationMin && <em>{fields.durationMin}</em>}
            </label>
            <label>
              <span>Seats (blank: no limit)</span>
              <input type="number" min={1} value={form.seats} onChange={set('seats')} />
            </label>
          </div>
          <label>
            <span>Meeting link if the video fails (optional)</span>
            <input value={form.link} onChange={set('link')} placeholder="https://" />
            {fields.link && <em>{fields.link}</em>}
          </label>
          {kind === 'company' && (
            <label className="ls-check">
              <input type="checkbox" checked={form.onlyApplicants} onChange={(e) => setForm((f) => ({ ...f, onlyApplicants: e.target.checked }))} />
              <span>Only students who applied to us</span>
            </label>
          )}
          <div className="ls-actions">
            <button type="submit" className="sa-btn" disabled={busy}>
              {busy ? 'Saving…' : 'Publish to students'}
            </button>
            <button type="button" className="sa-quiet" onClick={() => setAdding(false)}>
              Cancel
            </button>
          </div>
        </form>
      )}

      {list === null && !error && <p className="sa-loading">Loading…</p>}
      {list && list.length === 0 && !adding && <p className="ls-empty">No sessions yet. Plan one and students see it straight away.</p>}

      {upcoming.length > 0 && (
        <section>
          <h2 className="ls-h2">Coming up</h2>
          <ul className="ls-list">
            {upcoming.map((s) => (
              <li key={s.id} className="ls-card">
                <div>
                  <b>{s.title}</b>
                  <small>
                    {whenText(s.startsAt, s.durationMin)}
                    {s.speaker ? ` · ${s.speaker}` : ''}
                    {s.onlyApplicants ? ' · applicants only' : ''}
                  </small>
                  <small>
                    {s.seatsTaken} seat{s.seatsTaken === 1 ? '' : 's'} saved{s.seats ? ` of ${s.seats}` : ''}
                  </small>
                </div>
                <div className="ls-card-actions">
                  <Link to={roomPath(s.id)} className="sa-btn is-small">
                    Open the room
                  </Link>
                  <button type="button" className="sa-quiet" onClick={() => void cancel(s)}>
                    Cancel session
                  </button>
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}

      {past.length > 0 && (
        <section>
          <h2 className="ls-h2">Past and cancelled</h2>
          <ul className="ls-list">
            {past.map((s) => (
              <li key={s.id} className="ls-card is-past">
                <div>
                  <b>{s.title}</b>
                  <small>{whenText(s.startsAt, s.durationMin)}</small>
                </div>
                <small>
                  {s.cancelledAt ? 'Cancelled' : `${s.came} came · ${s.seatsTaken} saved a seat`}
                </small>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
