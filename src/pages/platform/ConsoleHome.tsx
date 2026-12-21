import { useCallback, useEffect, useState } from 'react';
import { ApiError } from '../../api/client';
import { homeAdminApi, type HomeAdmin, type HomeReviewStatus, type HomeText } from '../../api/landing';
import ConsoleHeader from './ConsoleHeader';
import './Platform.css';
import './consoleHome.css';

/**
 * The home page from the console: the reviews students offered for it, which
 * appear only once approved, and the lines of text the team may reword.
 */

const TABS: { key: HomeReviewStatus; label: string }[] = [
  { key: 'PENDING', label: 'Waiting' },
  { key: 'APPROVED', label: 'On the home page' },
  { key: 'HIDDEN', label: 'Hidden' },
];

const FIELDS: { key: keyof HomeText; label: string; own: string; max: number; long?: boolean }[] = [
  { key: 'eyebrow', label: 'Line above the headline', own: 'Free work simulations for students in India', max: 80 },
  { key: 'title1', label: 'Headline, first line', own: 'Experience first.', max: 60 },
  { key: 'title2', label: 'Headline, second line (in colour)', own: 'The job follows.', max: 60 },
  {
    key: 'lede',
    label: 'Under the headline',
    own: 'Spend a few hours on real work set by a real company. Talk it through with their team, and leave with a certificate anyone can verify. Open to every student, from every college.',
    max: 320,
    long: true,
  },
  { key: 'final', label: 'Last call before the footer', own: 'Your first piece of real work is a few hours away.', max: 120 },
  { key: 'tagline', label: 'Under the logo in the footer', own: 'Work simulations that lead to jobs.', max: 80 },
  { key: 'notice', label: 'Notice across the page (optional)', own: 'None', max: 200 },
];

const day = (iso: string) => new Date(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });

export default function ConsoleHome() {
  const [status, setStatus] = useState<HomeReviewStatus>('PENDING');
  const [data, setData] = useState<HomeAdmin | null>(null);
  const [text, setText] = useState<HomeText | null>(null);
  const [error, setError] = useState('');
  const [saved, setSaved] = useState('');
  const [busy, setBusy] = useState(false);

  const load = useCallback(() => {
    homeAdminApi
      .get(status)
      .then((d) => {
        setData(d);
        setText((t) => t ?? d.text);
      })
      .catch((e) => setError(e instanceof ApiError ? e.message : 'Could not load the home page settings.'));
  }, [status]);
  useEffect(load, [load]);

  const decide = async (id: string, decision: HomeReviewStatus) => {
    setError('');
    try {
      await homeAdminApi.decide(id, decision);
      load();
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Could not save that.');
    }
  };

  const save = async () => {
    if (!text) return;
    setBusy(true);
    setError('');
    setSaved('');
    try {
      const r = await homeAdminApi.saveText(text);
      setText(r.text);
      setSaved('Saved. The home page shows it within two minutes.');
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Could not save the text.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="console">
      <ConsoleHeader />
      <main className="console-main">
        <section className="console-hero">
          <div>
            <p className="eyebrow">Home page</p>
            <h1>What the home page says.</h1>
            <p className="console-lede">
              Students offer their reviews for the home page; none appears until you approve it, and changing it sends it back
              here. The home page signs each one with a course and year, never a name, and shows four and five stars only.
            </p>
          </div>
        </section>

        {error && <p className="notice notice-stop">{error}</p>}

        <section className="ch-block">
          <h2>Reviews</h2>
          <div className="ch-tabs" role="tablist">
            {TABS.map((t) => (
              <button key={t.key} type="button" role="tab" aria-selected={status === t.key} className={status === t.key ? 'is-on' : ''} onClick={() => setStatus(t.key)}>
                {t.label}
                {data && <span className="ch-count">{data.counts[t.key]}</span>}
              </button>
            ))}
          </div>
          {!data && <p className="console-lede">Loading…</p>}
          {data && data.reviews.length === 0 && (
            <p className="ch-empty">{status === 'PENDING' ? 'Nothing is waiting.' : status === 'APPROVED' ? 'No review is on the home page yet.' : 'Nothing is hidden.'}</p>
          )}
          <ul className="ch-reviews">
            {data?.reviews.map((r) => (
              <li key={r.id} className="ch-review">
                <div className="ch-stars" aria-label={`${r.stars} of 5 stars`}>
                  {'★'.repeat(r.stars)}
                  <span>{'★'.repeat(5 - r.stars)}</span>
                </div>
                <p className="ch-quote">“{r.quote}”</p>
                <p className="ch-who">
                  {r.who} · on {r.on} · {day(r.updatedAt)}
                  {!r.shown && ' · under four stars, so the home page will not show it'}
                </p>
                <div className="ch-actions">
                  {status !== 'APPROVED' && (
                    <button type="button" className="btn btn-primary" onClick={() => decide(r.id, 'APPROVED')}>
                      Approve
                    </button>
                  )}
                  {status !== 'HIDDEN' && (
                    <button type="button" className="btn btn-secondary" onClick={() => decide(r.id, 'HIDDEN')}>
                      Hide
                    </button>
                  )}
                </div>
              </li>
            ))}
          </ul>
        </section>

        <section className="ch-block">
          <h2>Text</h2>
          <p className="console-lede">Leave a field empty to use the page’s own words, shown in grey.</p>
          {text && (
            <form
              className="ch-form"
              onSubmit={(e) => {
                e.preventDefault();
                void save();
              }}
            >
              {FIELDS.map((f) => (
                <label key={f.key} className="ch-field">
                  <span>
                    {f.label}
                    <small>
                      {text[f.key].length}/{f.max}
                    </small>
                  </span>
                  {f.long ? (
                    <textarea rows={3} maxLength={f.max} placeholder={f.own} value={text[f.key]} onChange={(e) => setText({ ...text, [f.key]: e.target.value })} />
                  ) : (
                    <input maxLength={f.max} placeholder={f.own} value={text[f.key]} onChange={(e) => setText({ ...text, [f.key]: e.target.value })} />
                  )}
                </label>
              ))}
              <div className="ch-save">
                <button type="submit" className="btn btn-primary" disabled={busy}>
                  {busy ? 'Saving…' : 'Save text'}
                </button>
                {saved && <span className="ch-saved">{saved}</span>}
              </div>
            </form>
          )}
        </section>
      </main>
    </div>
  );
}
