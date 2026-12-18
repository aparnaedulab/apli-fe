import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ApiError } from '../../api/client';
import { gdApi, type GdDetail, type GdRound, type GdRow, type Sitting } from '../../api/groupDiscussions';
import Frame from './Frame';
import { companyGdCallApi, type CallState, type CallVisit } from '../../api/calls';
import { useAccess } from './access';
import './people.css';

/**
 * Group discussions: pick students who reached a group discussion round,
 * give them one time and place, then mark them side by side and give each
 * a result. Passing moves a student on, as any round does.
 */

const msg = (e: unknown, fallback: string) => (e instanceof ApiError ? e.message : fallback);
const when = (iso: string) =>
  new Date(iso).toLocaleString('en-IN', { weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });
/** A date-time input's value, in the browser's own time. */
const local = (d: Date) => new Date(d.getTime() - d.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);

/** The time, place and topic of a sitting, as a form. */
function SittingFields({ value, onChange }: { value: Sitting; onChange: (s: Sitting) => void }) {
  const set = (p: Partial<Sitting>) => onChange({ ...value, ...p });
  return (
    <>
      <label className="ce-field">
        <span className="ce-label">Topic</span>
        <textarea
          rows={2}
          value={value.topic}
          onChange={(e) => set({ topic: e.target.value })}
          placeholder="e.g. Should colleges grade on attendance? Students hear it when they sit down."
          maxLength={2000}
        />
      </label>
      <div className="ts-row">
        <label className="ce-field">
          <span className="ce-label">Starts</span>
          <input type="datetime-local" value={value.startsAt} min={local(new Date())} onChange={(e) => set({ startsAt: e.target.value })} />
        </label>
        <label className="ce-field">
          <span className="ce-label">Minutes</span>
          <input type="number" min={5} max={180} value={value.durationMin} onChange={(e) => set({ durationMin: Number(e.target.value) || 20 })} />
        </label>
        <label className="ce-field">
          <span className="ce-label">Where</span>
          <select value={value.isOnline ? 'online' : 'in'} onChange={(e) => set({ isOnline: e.target.value === 'online', place: '' })}>
            <option value="online">Online</option>
            <option value="in">In person</option>
          </select>
        </label>
      </div>
      <label className="ce-field">
        <span className="ce-label">{value.isOnline ? 'Meeting link' : 'Address'}</span>
        <input
          value={value.place ?? ''}
          onChange={(e) => set({ place: e.target.value })}
          placeholder={value.isOnline ? 'https://' : 'Building, floor, room, city'}
          maxLength={1000}
        />
      </label>
      <label className="ce-field">
        <span className="ce-label">
          A note for the students <i>optional</i>
        </span>
        <input value={value.note ?? ''} onChange={(e) => set({ note: e.target.value })} placeholder="e.g. Join five minutes early with your camera on." maxLength={400} />
      </label>
    </>
  );
}

const sittingGaps = (s: Sitting) =>
  [
    s.topic.trim().length < 5 && 'the topic',
    !s.startsAt && 'a start time',
    s.isOnline && (s.place ?? '').trim() && !/^https?:\/\//i.test((s.place ?? '').trim()) && 'a link starting with https://',
    !s.isOnline && (s.place ?? '').trim().length < 5 && 'the address',
  ].filter(Boolean) as string[];

const toBody = (s: Sitting): Sitting => ({ ...s, startsAt: new Date(s.startsAt).toISOString(), place: s.place?.trim() || undefined, note: s.note?.trim() || undefined });

export function CompanyGroupDiscussions() {
  const { edits } = useAccess();
  const may = edits('interviews');
  const nav = useNavigate();
  const [data, setData] = useState<{ discussions: GdRow[]; rounds: GdRound[]; minSeats: number; maxSeats: number } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [round, setRound] = useState(0);
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [sitting, setSitting] = useState<Sitting>(() => {
    const t = new Date(Date.now() + 2 * 86_400_000);
    t.setHours(11, 0, 0, 0);
    return { topic: '', startsAt: local(t), durationMin: 20, isOnline: true, place: '', note: '' };
  });
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    gdApi
      .list()
      .then(setData)
      .catch((e) => setError(msg(e, 'Group discussions could not load.')));
  }, []);

  const r = data?.rounds[round];
  const ready = r?.ready ?? [];
  const tick = (id: string) =>
    setPicked((p) => {
      const n = new Set(p);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });
  const gaps = [
    picked.size < (data?.minSeats ?? 2) && `at least ${data?.minSeats ?? 2} students`,
    picked.size > (data?.maxSeats ?? 15) && `no more than ${data?.maxSeats ?? 15} students`,
    ...sittingGaps(sitting),
  ].filter(Boolean) as string[];

  async function plan() {
    if (!r) return;
    setBusy(true);
    setError(null);
    try {
      const gd = await gdApi.plan({ ...toBody(sitting), processId: r.processId, roundOrder: r.roundOrder, inviteIds: [...picked] });
      nav(`/company/interviews/group-discussions/${gd.id}`);
    } catch (e) {
      setError(msg(e, 'The group discussion could not be planned.'));
      setBusy(false);
    }
  }

  const upcoming = data?.discussions.filter((d) => !d.decidedAt && new Date(d.startsAt).getTime() > Date.now()) ?? [];
  const toMark = data?.discussions.filter((d) => !d.decidedAt && new Date(d.startsAt).getTime() <= Date.now()) ?? [];
  const done = data?.discussions.filter((d) => d.decidedAt) ?? [];

  return (
    <Frame>
      <section className="sa-hero is-short">
        <div className="sa-wrap">
          <Link to="/company/interviews" className="sa-link is-small">
            ← Interviews
          </Link>
          <h1>Group discussions</h1>
          <p className="sa-lede">Put students who reached a group discussion round together, mark them side by side, and move them on.</p>
        </div>
      </section>
      <div className="sa-wrap sa-body gd">
        {error && <p className="sa-alert">{error}</p>}
        {!data && !error && <p className="sa-loading">Loading…</p>}
        {data && data.rounds.length === 0 && (
          <p className="sa-empty">
            None of your interview plans has a group discussion round yet. Add one to a plan, invite students, and they show up here when they reach it.
          </p>
        )}

        {data && toMark.length > 0 && <Sittings title="To mark and give results" rows={toMark} />}
        {data && upcoming.length > 0 && <Sittings title="Coming up" rows={upcoming} />}

        {data && data.rounds.length > 0 && may && (
          <section className="dbx-card gd-plan">
            <h2>Plan a group discussion</h2>
            {data.rounds.length > 1 && (
              <label className="ce-field">
                <span className="ce-label">Round</span>
                <select
                  value={round}
                  onChange={(e) => {
                    setRound(Number(e.target.value));
                    setPicked(new Set());
                  }}
                >
                  {data.rounds.map((x, i) => (
                    <option key={`${x.processId}-${x.roundOrder}`} value={i}>
                      {x.process}: {x.round} ({x.ready.length} ready)
                    </option>
                  ))}
                </select>
              </label>
            )}
            {ready.length === 0 ? (
              <p className="ts-note">
                No one is waiting for {r?.round.toLowerCase() ?? 'this round'} in {r?.process}. Students show here once they accept your invite and reach it.
              </p>
            ) : (
              <>
                <div className="gd-ready">
                  <label className="wd-all">
                    <input
                      type="checkbox"
                      checked={picked.size === ready.length}
                      onChange={() => setPicked(picked.size === ready.length ? new Set() : new Set(ready.map((x) => x.inviteId)))}
                    />
                    {picked.size ? `${picked.size} chosen` : `Choose all ${ready.length}`}
                  </label>
                  <ul>
                    {ready.map((s) => (
                      <li key={s.inviteId} className={picked.has(s.inviteId) ? 'is-picked' : ''}>
                        <label>
                          <input type="checkbox" checked={picked.has(s.inviteId)} onChange={() => tick(s.inviteId)} />
                          <span>
                            <b>{s.name}</b>
                            <small>{[s.course, s.college].filter(Boolean).join(' · ') || s.role}</small>
                          </span>
                        </label>
                      </li>
                    ))}
                  </ul>
                </div>
                <SittingFields value={sitting} onChange={setSitting} />
                {gaps.length > 0 && <p className="pe-gaps">Still needs: {gaps.join(', ')}.</p>}
                <button type="button" className="sa-btn" disabled={busy || gaps.length > 0} onClick={plan}>
                  {busy ? 'Planning…' : `Plan it and tell ${picked.size || ''} student${picked.size === 1 ? '' : 's'}`.replace('  ', ' ')}
                </button>
                <p className="ts-note">Each student gets the time and place on their interview, and a notice. The topic stays with you.</p>
              </>
            )}
          </section>
        )}

        {data && done.length > 0 && <Sittings title="Done" rows={done} />}
      </div>
    </Frame>
  );
}

function Sittings({ title, rows }: { title: string; rows: GdRow[] }) {
  return (
    <section>
      <h2 className="st-h">{title}</h2>
      <ul className="ts-list">
        {rows.map((d) => (
          <li key={d.id}>
            <Link to={`/company/interviews/group-discussions/${d.id}`}>
              <span>
                <b>{d.topic}</b>
                <small>
                  {d.process}: {d.round} · {when(d.startsAt)} · {d.isOnline ? 'Online' : 'In person'}
                </small>
              </span>
              <span className="ts-counts">
                <span>
                  Students <b>{d.seats}</b>
                </span>
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

/* ── One sitting: mark it and give results ─────────────────────────────── */

type Marks = Record<string, { scores: Record<string, number>; notes: string }>;

export function CompanyGroupDiscussion({ discussionId, bare = false }: { discussionId?: string; bare?: boolean } = {}) {
  const { id: routeId } = useParams();
  const id = discussionId ?? routeId;
  const nav = useNavigate();
  const { edits } = useAccess();
  const may = edits('interviews');
  const [gd, setGd] = useState<GdDetail | null>(null);
  const [marks, setMarks] = useState<Marks>({});
  const [outcome, setOutcome] = useState<Record<string, 'PASSED' | 'FAILED'>>({});
  const [editing, setEditing] = useState<Sitting | null>(null);
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [said, setSaid] = useState<string | null>(null);

  const take = useCallback((d: GdDetail) => {
    setGd(d);
    setMarks(Object.fromEntries(d.seats.map((s) => [s.inviteId, { scores: s.scores ?? {}, notes: s.notes ?? '' }])));
    setDirty(false);
  }, []);

  useEffect(() => {
    gdApi
      .get(id!)
      .then(take)
      .catch((e) => setError(msg(e, 'This group discussion could not load.')));
  }, [id, take]);

  if (!gd) {
    if (bare) return error ? <p className="sa-alert">{error}</p> : <p className="sa-loading">Loading…</p>;
    return (
      <Frame>
        <div className="sa-wrap sa-body">{error ? <p className="sa-alert">{error}</p> : <p className="sa-loading">Loading…</p>}</div>
      </Frame>
    );
  }

  const started = new Date(gd.startsAt).getTime() <= Date.now();
  const closed = Boolean(gd.decidedAt);
  const open = gd.seats.filter((s) => s.open);
  const pct = (scores: Record<string, number>) => {
    const v = gd.criteria.map((c) => scores[c.key]).filter((x): x is number => typeof x === 'number');
    return v.length ? Math.round((v.reduce((a, b) => a + b, 0) / (v.length * 5)) * 100) : null;
  };
  const setMark = (inviteId: string, key: string, v: number) => {
    setDirty(true);
    setSaid(null);
    setMarks((m) => ({ ...m, [inviteId]: { ...m[inviteId]!, scores: { ...m[inviteId]!.scores, [key]: v } } }));
  };
  const setNotes = (inviteId: string, notes: string) => {
    setDirty(true);
    setSaid(null);
    setMarks((m) => ({ ...m, [inviteId]: { ...m[inviteId]!, notes } }));
  };

  async function run<T>(f: () => Promise<T>, done: (r: T) => void) {
    setBusy(true);
    setError(null);
    try {
      done(await f());
    } catch (e) {
      setError(msg(e, 'That did not work. Try again.'));
    } finally {
      setBusy(false);
    }
  }

  const saveMarks = () =>
    run(
      () => gdApi.marks(gd.id, Object.entries(marks).map(([inviteId, m]) => ({ inviteId, scores: m.scores, notes: m.notes }))),
      (d) => {
        take(d);
        setSaid('Marks saved.');
      },
    );
  const allDecided = open.every((s) => outcome[s.inviteId]);
  const give = () =>
    run(
      async () => {
        if (dirty) await gdApi.marks(gd.id, Object.entries(marks).map(([inviteId, m]) => ({ inviteId, scores: m.scores, notes: m.notes })));
        return gdApi.results(gd.id, open.map((s) => ({ inviteId: s.inviteId, outcome: outcome[s.inviteId]! })));
      },
      (r) => {
        take(r.discussion);
        setSaid(`Results given: ${r.passed} moved on, ${r.notPassed} did not. Each student was told.`);
      },
    );

  const marksCard = (
        <section className="dbx-card">
          <div className="dbx-head">
            <h2>Marks</h2>
            <span className="dbx-sub">1 is weak, 5 is strong. Mark during the discussion or after.</span>
          </div>
          <div className="jtb-wrap">
            <table className="jtb gd-grid">
              <thead>
                <tr>
                  <th>Student</th>
                  {gd.criteria.map((c) => (
                    <th key={c.key} title={c.hint}>
                      {c.label}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {gd.seats.map((s) => {
                  const m = marks[s.inviteId] ?? { scores: {}, notes: '' };
                  const score = pct(m.scores);
                  const locked = closed || !may || !s.open;
                  return [
                    <tr key={s.inviteId}>
                      <td>
                        <b>{s.name}</b>
                        <small className="gd-who">{[s.course, s.college].filter(Boolean).join(' · ')}</small>
                      </td>
                      {gd.criteria.map((c) => (
                        <td key={c.key}>
                          <span className="gd-marks" role="radiogroup" aria-label={`${c.label} for ${s.name}`}>
                            {[1, 2, 3, 4, 5].map((v) => (
                              <button
                                key={v}
                                type="button"
                                role="radio"
                                aria-checked={m.scores[c.key] === v}
                                className={m.scores[c.key] === v ? 'is-on' : ''}
                                disabled={locked}
                                onClick={() => setMark(s.inviteId, c.key, v)}
                              >
                                {v}
                              </button>
                            ))}
                          </span>
                        </td>
                      ))}
                    </tr>,
                    <tr key={`${s.inviteId}-n`} className="gd-notes">
                      <td colSpan={gd.criteria.length + 1}>
                        <div className="gd-line">
                          <input value={m.notes} onChange={(e) => setNotes(s.inviteId, e.target.value)} placeholder={`Notes on ${s.name}, for your team`} disabled={locked} maxLength={2000} />
                          <b className={`gd-score ${score !== null && score >= 60 ? 'is-good' : ''}`}>{score === null ? 'No marks yet' : `${score}%`}</b>
                        {s.result ? (
                          <span className={`sa-status ${s.result.outcome === 'PASSED' ? 'is-verified' : 'is-changes'}`}>
                            {s.result.outcome === 'PASSED' ? 'Moved on' : 'Did not pass'}
                          </span>
                        ) : !s.open ? (
                          <span className="sa-status">Left the process</span>
                        ) : started && may ? (
                          <span className="gd-pass">
                            <button type="button" className={outcome[s.inviteId] === 'PASSED' ? 'is-on' : ''} onClick={() => setOutcome((o) => ({ ...o, [s.inviteId]: 'PASSED' }))}>
                              Passed
                            </button>
                            <button type="button" className={outcome[s.inviteId] === 'FAILED' ? 'is-on is-no' : ''} onClick={() => setOutcome((o) => ({ ...o, [s.inviteId]: 'FAILED' }))}>
                              Not passed
                            </button>
                          </span>
                        ) : null}
                        </div>
                      </td>
                    </tr>,
                  ];
                })}
              </tbody>
            </table>
          </div>
          {may && !closed && (
            <div className="ts-actions gd-foot">
              <button type="button" className="sa-btn is-ghost" onClick={saveMarks} disabled={busy || !dirty}>
                Save marks
              </button>
              {started ? (
                <>
                  <button type="button" className="sa-btn" onClick={give} disabled={busy || !allDecided || open.length === 0}>
                    Give results to {open.length}
                  </button>
                  <span className="ts-note">
                    {allDecided ? '' : 'Choose Passed or Not passed for everyone first. '}
                    Passing moves a student to the next round.{gd.eliminating ? ' Not passing ends their interview.' : ''} Each is told.
                  </span>
                </>
              ) : (
                <span className="ts-note">Results open once the discussion has started.</span>
              )}
            </div>
          )}
        </section>
  );

  if (bare) {
    return (
      <div className="gd gd-bare">
        {error && <p className="sa-alert">{error}</p>}
        {said && (
          <p className="jl-said" role="status">
            {said}
          </p>
        )}
        {marksCard}
      </div>
    );
  }

  return (
    <Frame>
      <section className="sa-hero is-short">
        <div className="sa-wrap">
          <Link to="/company/interviews/group-discussions" className="sa-link is-small">
            ← Group discussions
          </Link>
          <h1>{gd.topic}</h1>
          <p className="sa-lede">
            {gd.process}: {gd.round} · {when(gd.startsAt)}, {gd.durationMin} min · {gd.isOnline ? 'Online' : 'In person'}
            {gd.place ? ` · ${gd.place}` : ''}
          </p>
        </div>
      </section>
      <div className="sa-wrap sa-body gd">
        {error && <p className="sa-alert">{error}</p>}
        {said && (
          <p className="jl-said" role="status">
            {said}
          </p>
        )}

        <GdCall id={gd.id} closed={closed} />
        {may && !closed && (
          <div className="ts-actions">
            {gd.isOnline && gd.place && (
              <a className="sa-btn is-small is-ghost" href={gd.place} target="_blank" rel="noreferrer noopener">
                Open the meeting link
              </a>
            )}
            <button
              type="button"
              className="sa-btn is-small is-ghost"
              onClick={() => setEditing(editing ? null : { topic: gd.topic, startsAt: local(new Date(gd.startsAt)), durationMin: gd.durationMin, isOnline: gd.isOnline, place: gd.place ?? '', note: gd.note ?? '' })}
            >
              Change time, place or topic
            </button>
            <button
              type="button"
              className="sa-quiet is-danger"
              disabled={busy}
              onClick={() => run(() => gdApi.cancel(gd.id), () => nav('/company/interviews/group-discussions'))}
            >
              Call it off
            </button>
          </div>
        )}
        {editing && (
          <section className="dbx-card gd-plan">
            <SittingFields value={editing} onChange={setEditing} />
            {sittingGaps(editing).length > 0 && <p className="pe-gaps">Still needs: {sittingGaps(editing).join(', ')}.</p>}
            <div className="ts-actions">
              <button
                type="button"
                className="sa-btn"
                disabled={busy || sittingGaps(editing).length > 0}
                onClick={() =>
                  run(
                    () => gdApi.change(gd.id, toBody(editing)),
                    (d) => {
                      take(d);
                      setEditing(null);
                      setSaid('Changed. Everyone in it was told.');
                    },
                  )
                }
              >
                Save and tell the students
              </button>
              <button type="button" className="sa-quiet" onClick={() => setEditing(null)}>
                Cancel
              </button>
            </div>
          </section>
        )}

        {marksCard}
      </div>
    </Frame>
  );
}

/** The sitting's video call: the way in while it is open, and who came. */
function GdCall({ id, closed }: { id: string; closed: boolean }) {
  const [state, setState] = useState<CallState | null>(null);
  const [att, setAtt] = useState<{ visits: CallVisit[]; absent: string[] } | null>(null);
  useEffect(() => {
    companyGdCallApi.state(id).then(setState).catch(() => setState(null));
    companyGdCallApi.attendance(id).then(setAtt).catch(() => setAtt(null));
  }, [id]);
  const way = !closed && state?.available;
  const came = att?.visits.filter((v) => v.side === 'STUDENT') ?? [];
  if (!way && came.length === 0) return null;
  const time = (iso: string) => new Date(iso).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' });
  return (
    <section className="dbx-card gd-call">
      {way && (
        <div className="pad-link">
          <Link to={`/company/interviews/group-discussions/${id}/call`} className={`sa-btn ${state.open ? '' : 'is-ghost'}`}>
            {state.open ? 'Start the video call' : 'The video call'}
          </Link>
          <small>{state.open ? 'Open now: the marks sit beside the video. Students wait in the lobby until you let them in.' : state.opensAt ? `Opens ${when(state.opensAt)}.` : state.reason}</small>
        </div>
      )}
      {att && (came.length > 0 || (state && !state.open && state.opensAt && new Date(state.opensAt).getTime() < Date.now())) && (
        <div className="gd-attend">
          <b>Who came</b>
          <ul>
            {came.map((v, k) => (
              <li key={k}>
                {v.name} · joined {time(v.joinedAt)}
                {v.inNow ? ' · in the call now' : ` · ${v.minutes} min`}
              </li>
            ))}
          </ul>
          {att.absent.length > 0 && <p className="iv-muted">Not in the call: {att.absent.join(', ')}</p>}
        </div>
      )}
    </section>
  );
}
