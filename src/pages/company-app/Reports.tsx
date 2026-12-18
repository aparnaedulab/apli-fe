import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ApiError } from '../../api/client';
import { reportApi, type HiringReport } from '../../api/applications';
import Frame from './Frame';
import './people.css';
import './dashboard.css';

/**
 * How the company's hiring is going: how many get through each stage, how
 * long students wait for an answer, how offers are received, and where the
 * applicants come from. Counts and times only; the report never ranks a
 * student. The same figures download as a workbook.
 */

const PERIODS: [string, string][] = [
  ['30', 'Last 30 days'],
  ['90', 'Last 3 months'],
  ['365', 'Last 12 months'],
  ['', 'All time'],
];

const daysText = (d: number | null) => (d === null ? '—' : d < 1 ? 'Same day' : `${d} ${d === 1 ? 'day' : 'days'}`);
const share = (part: number, whole: number) => (whole ? `${Math.round((part / whole) * 100)}%` : '—');

export default function Reports() {
  const [params, setParams] = useSearchParams();
  const days = params.get('days') ?? '90';
  const jobId = params.get('job') ?? '';
  const [report, setReport] = useState<HiringReport | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const put = (k: string, v: string) => {
    const p = new URLSearchParams(params);
    p.set(k, v);
    if (k === 'job' && !v) p.delete('job');
    setParams(p, { replace: true });
  };

  useEffect(() => {
    let live = true;
    setError(null);
    reportApi
      .get(days, jobId)
      .then((r) => live && setReport(r))
      .catch((e) => live && setError(e instanceof ApiError ? e.message : 'The report could not load. Try again.'));
    return () => {
      live = false;
    };
  }, [days, jobId]);

  const download = async () => {
    setBusy(true);
    try {
      await reportApi.download(days, jobId);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'The download did not work. Try again.');
    } finally {
      setBusy(false);
    }
  };

  const applied = report?.funnel[0]?.count ?? 0;

  return (
    <Frame>
      <section className="sa-hero is-short">
        <div className="sa-wrap sa-ov-head">
          <div>
            <h1>Hiring report</h1>
            <p className="sa-lede">How your applicants move from applying to joining, how long they wait for you, and where they come from.</p>
          </div>
          <button type="button" className="sa-btn" onClick={download} disabled={busy || !report}>
            {busy ? 'Preparing…' : 'Download (Excel)'}
          </button>
        </div>
      </section>
      <div className="sa-wrap sa-body rp">
        <div className="rp-filters">
          <select className="wd-sim" value={days} onChange={(e) => put('days', e.target.value)} aria-label="Period">
            {PERIODS.map(([v, label]) => (
              <option key={v} value={v}>
                {label}
              </option>
            ))}
          </select>
          <select className="wd-sim" value={jobId} onChange={(e) => put('job', e.target.value)} aria-label="Job">
            <option value="">Every job</option>
            {report?.jobs.map((j) => (
              <option key={j.id} value={j.id}>
                {j.title}
              </option>
            ))}
          </select>
          <span className="rp-note">Counts applications made in this period, and how far each one has got since.</span>
        </div>

        {error && <p className="sa-alert">{error}</p>}
        {!report && !error && <p className="sa-loading">Loading…</p>}

        {report && applied === 0 && (
          <p className="dbx-quiet rp-none">No applications in this period{jobId ? ' for this job' : ''}. Try a longer period.</p>
        )}

        {report && applied > 0 && (
          <>
            <ul className="dbx-tiles rp-tiles">
              <Figure label="Typical wait for a first answer" value={daysText(report.times.toFirstAnswer)} hint="From applying to being shortlisted or turned down" />
              <Figure label="Typical time to an offer" value={daysText(report.times.toOffer)} hint="From applying to the offer" />
              <Figure
                label="Offers accepted"
                value={report.offers.acceptance === null ? '—' : `${report.offers.acceptance}%`}
                hint={`${report.offers.accepted} accepted, ${report.offers.declined} declined, ${report.offers.waiting} waiting`}
              />
              <Figure
                label="Waiting for your answer now"
                value={String(report.waiting.count)}
                hint={report.waiting.oldestDays === null ? 'No one is waiting' : `The longest has waited ${daysText(report.waiting.oldestDays).toLowerCase()}`}
                tone={report.waiting.count > 0 && (report.waiting.oldestDays ?? 0) > 7 ? 'is-orange' : ''}
              />
            </ul>

            <div className="dbx-row rp-row">
              <Funnel stages={report.funnel} />
              <Weeks weeks={report.weeks} />
            </div>

            {!jobId && report.byJob.length > 0 && (
              <section className="dbx-card">
                <div className="dbx-head">
                  <h2>By job</h2>
                  <span className="dbx-sub">{report.byJob.length === 1 ? '1 job' : `${report.byJob.length} jobs`}</span>
                </div>
                <div className="jtb-wrap">
                  <table className="jtb">
                    <thead>
                      <tr>
                        <th>Job</th>
                        <th>Applied</th>
                        <th>Shortlisted</th>
                        <th>Interviewed</th>
                        <th>Offered</th>
                        <th>Accepted</th>
                        <th>Waiting for you</th>
                        <th>Typical wait</th>
                      </tr>
                    </thead>
                    <tbody>
                      {report.byJob.map((j) => (
                        <tr key={j.id}>
                          <td>
                            <Link className="jtb-name" to={`/company/jobs/${j.id}/applicants`}>
                              {j.title}
                            </Link>
                          </td>
                          <td>{j.applied}</td>
                          <td>{j.shortlisted}</td>
                          <td>{j.interviewed}</td>
                          <td>{j.offered}</td>
                          <td>{j.accepted}</td>
                          <td className={j.waiting > 0 ? 'is-warn' : ''}>{j.waiting}</td>
                          <td>{daysText(j.daysToAnswer)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>
            )}

            <section className="dbx-card">
              <div className="dbx-head">
                <h2>By college or department</h2>
                <span className="dbx-sub">Where your applicants study</span>
              </div>
              <div className="jtb-wrap">
                <table className="jtb">
                  <thead>
                    <tr>
                      <th>College or department</th>
                      <th>Applied</th>
                      <th>Shortlisted</th>
                      <th>Interviewed</th>
                      <th>Offered</th>
                      <th>Accepted</th>
                      <th>Shortlisted of applied</th>
                    </tr>
                  </thead>
                  <tbody>
                    {report.byCollege.map((c) => (
                      <tr key={c.name}>
                        <td>
                          {c.name}
                          {c.unit && <span className="jf-unit">University</span>}
                        </td>
                        <td>{c.applied}</td>
                        <td>{c.shortlisted}</td>
                        <td>{c.interviewed}</td>
                        <td>{c.offered}</td>
                        <td>{c.accepted}</td>
                        <td>{c.shortlistRate === null ? '—' : `${c.shortlistRate}%`}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          </>
        )}
      </div>
    </Frame>
  );
}

function Figure({ label, value, hint, tone = '' }: { label: string; value: string; hint: string; tone?: string }) {
  return (
    <li className={`dbx-tile rp-tile ${tone}`}>
      <span className="dbx-tile-label">{label}</span>
      <b>{value}</b>
      <span className="dbx-tile-hint">{hint}</span>
    </li>
  );
}

/** How many reached each stage, as a share of those who applied. One series, so one colour and no legend. */
function Funnel({ stages }: { stages: HiringReport['funnel'] }) {
  const top = stages[0]?.count ?? 0;
  return (
    <section className="dbx-card">
      <div className="dbx-head">
        <h2>How far applicants got</h2>
        <span className="dbx-sub">{top} applied</span>
      </div>
      <ul className="rp-funnel" aria-label="Applicants who reached each stage">
        {stages.map((s, i) => (
          <li key={s.label}>
            <span>{s.label}</span>
            <div className="rp-track">
              <i style={{ width: `${top ? Math.max(s.count ? 1.5 : 0, (s.count / top) * 100) : 0}%` }} />
            </div>
            <b>{s.count}</b>
            <small>{i === 0 ? '' : share(s.count, top)}</small>
          </li>
        ))}
      </ul>
      <p className="rp-note">A student counts at every stage they reached, even if they were turned down later.</p>
    </section>
  );
}

const W = 600;
const H = 190;
const PAD = { left: 30, right: 6, top: 12, bottom: 26 };
const SERIES = [
  { key: 'applied' as const, label: 'Applied', color: '#2453ff' },
  { key: 'offered' as const, label: 'Offers made', color: '#f2662b' },
];

function bar(x: number, y: number, w: number, h: number) {
  const r = Math.min(4, w / 2, h);
  return `M${x},${y + h}V${y + r}Q${x},${y} ${x + r},${y}H${x + w - r}Q${x + w},${y} ${x + w},${y + r}V${y + h}Z`;
}

/** The last twelve weeks: applications and offers made, side by side. */
function Weeks({ weeks }: { weeks: HiringReport['weeks'] }) {
  const [at, setAt] = useState<number | null>(null);
  const max = Math.max(0, ...weeks.flatMap((w) => [w.applied, w.offered]));
  const top = Math.max(4, Math.ceil(max / 4) * 4);
  const plotW = W - PAD.left - PAD.right;
  const plotH = H - PAD.top - PAD.bottom;
  const group = plotW / weeks.length;
  const bw = Math.min(16, (group - 10) / 2 - 2);
  const y = (v: number) => PAD.top + plotH - (v / top) * plotH;
  const label = (w: { start: string }) => new Date(w.start).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
  const total = (k: 'applied' | 'offered') => weeks.reduce((n, w) => n + w[k], 0);

  return (
    <section className="dbx-card">
      <div className="dbx-head">
        <h2>Week by week</h2>
        <span className="dbx-sub">Last 12 weeks</span>
      </div>
      <ul className="dbx-legend">
        {SERIES.map((s) => (
          <li key={s.key}>
            <i style={{ background: s.color }} />
            {s.label} <b>{total(s.key)}</b>
          </li>
        ))}
      </ul>
      {max === 0 ? (
        <p className="dbx-quiet">Nothing in the last twelve weeks.</p>
      ) : (
        <div className="dbx-chart" onMouseLeave={() => setAt(null)}>
          <svg
            viewBox={`0 0 ${W} ${H}`}
            role="img"
            aria-label={`Each week: applied ${weeks.map((w) => w.applied).join(', ')}; offers made ${weeks.map((w) => w.offered).join(', ')}`}
          >
            {[0, top / 2, top].map((v) => (
              <g key={v}>
                <line x1={PAD.left} x2={W - PAD.right} y1={y(v)} y2={y(v)} className={v === 0 ? 'is-base' : ''} />
                <text x={PAD.left - 8} y={y(v) + 4} textAnchor="end">
                  {v}
                </text>
              </g>
            ))}
            {weeks.map((w, i) => {
              const x0 = PAD.left + group * i + (group - (bw + 2) * 2 + 2) / 2;
              return (
                <g key={w.start}>
                  {at === i && <rect x={PAD.left + group * i + 2} y={PAD.top} width={group - 4} height={plotH} rx={6} className="dbx-hover" />}
                  {SERIES.map((s, k) =>
                    w[s.key] > 0 ? <path key={s.key} d={bar(x0 + k * (bw + 2), y(w[s.key]), bw, plotH + PAD.top - y(w[s.key]))} fill={s.color} /> : null,
                  )}
                  {i % 2 === 1 && (
                    <text x={PAD.left + group * (i + 0.5)} y={H - 8} textAnchor="middle">
                      {label(w)}
                    </text>
                  )}
                  <rect x={PAD.left + group * i} y={0} width={group} height={H} fill="transparent" onMouseEnter={() => setAt(i)} onFocus={() => setAt(i)} tabIndex={0} />
                </g>
              );
            })}
          </svg>
          {at !== null && (
            <div className="dbx-tip" style={{ left: `${((PAD.left + group * (at + 0.5)) / W) * 100}%` }}>
              <b>Week from {label(weeks[at]!)}</b>
              {SERIES.map((s) => (
                <span key={s.key}>
                  <i style={{ background: s.color }} />
                  {s.label}: {weeks[at]![s.key]}
                </span>
              ))}
            </div>
          )}
        </div>
      )}
    </section>
  );
}
