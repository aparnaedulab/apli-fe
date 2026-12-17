import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useAuth } from '../../auth/AuthContext';
import { gdApi, type GdPersona, type GdSession, type GdSessionSummary, type GdTopic } from '../../api/growth';
import Shell from './Shell';
import './mock-progress.css';
import './prepare.css';

const TYPE_LABEL: Record<GdTopic['type'], string> = {
  TECH: 'Technology',
  SOCIAL: 'Society',
  BUSINESS: 'Business',
  ABSTRACT: 'Abstract',
};

/**
 * /student/gd - a group discussion with four other voices and a moderator.
 * The student speaks, passes, and sums up; the feedback is on how they took
 * part, not only on what they said.
 */
export default function GroupDiscussion() {
  const { hasModule } = useAuth();
  const on = hasModule('dev.gd');
  const [params, setParams] = useSearchParams();
  const [topics, setTopics] = useState<GdTopic[]>([]);
  const [personas, setPersonas] = useState<GdPersona[]>([]);
  const [past, setPast] = useState<GdSessionSummary[]>([]);
  const [session, setSession] = useState<GdSession | null>(null);
  const [topicId, setTopicId] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const id = params.get('id');

  const loadList = useCallback(() => {
    gdApi
      .sessions()
      .then(setPast)
      .catch(() => undefined);
  }, []);

  useEffect(() => {
    if (!on) return;
    gdApi
      .topics()
      .then((t) => {
        setTopics(t.topics);
        setPersonas(t.personas);
      })
      .catch((e: Error) => setError(e.message));
    loadList();
  }, [on, loadList]);

  useEffect(() => {
    if (!on || !id) {
      setSession(null);
      return;
    }
    gdApi
      .get(id)
      .then(setSession)
      .catch((e: Error) => setError(e.message));
  }, [on, id]);

  const start = async () => {
    setBusy(true);
    setError('');
    try {
      const s = await gdApi.start(topicId || undefined);
      setSession(s);
      setParams({ id: s.id });
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Shell>
      <section className="sa-hero is-short">
        <div className="sa-wrap">
          <p className="sa-eyebrow">
            <Link to="/student/prepare">← Prepare</Link>
          </p>
          <h1>
            Group <span className="sa-mark">discussion</span>
          </h1>
          <p className="sa-lede">
            A practice GD with a moderator and four other voices - one who talks over people, one who stays quiet, one
            who drifts off topic, one who loves numbers. Come in early, build on others, and sum up at the end.
          </p>
        </div>
      </section>

      <div className="sa-wrap mt">
        {!on && <p className="sa-empty">Group discussion practice is not switched on for your university yet.</p>}
        {error && <p className="sa-alert">{error}</p>}

        {on && session && (
          <Discussion
            session={session}
            personas={personas}
            onChange={setSession}
            onLeave={() => {
              setParams({});
              loadList();
            }}
          />
        )}

        {on && !session && !id && (
          <>
            <section className="pp-panel">
              <h2>Start a discussion</h2>
              <label className="pp-field">
                <span>Topic</span>
                <select value={topicId} onChange={(e) => setTopicId(e.target.value)}>
                  <option value="">Surprise me</option>
                  {topics.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.title} ({TYPE_LABEL[t.type]})
                    </option>
                  ))}
                </select>
              </label>
              {personas.length > 0 && (
                <p className="pp-note">
                  In the room: {personas.map((p) => `${p.name} (${p.trait})`).join(', ')}.
                </p>
              )}
              <button type="button" className="sa-btn" disabled={busy} onClick={start}>
                {busy ? 'Starting…' : 'Start'}
              </button>
            </section>

            {past.length > 0 && (
              <section className="pp-panel">
                <h2>Your discussions</h2>
                <table className="pp-table">
                  <thead>
                    <tr>
                      <th scope="col">Topic</th>
                      <th scope="col">When</th>
                      <th scope="col">Score</th>
                      <th scope="col">
                        <span className="sr-only">Open</span>
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {past.map((p) => (
                      <tr key={p.id}>
                        <td>{p.topic}</td>
                        <td>{new Date(p.createdAt).toLocaleDateString()}</td>
                        <td>{p.endedAt ? (p.score ?? '–') : <span className="pp-badge">In progress</span>}</td>
                        <td>
                          <button type="button" className="pp-link" onClick={() => setParams({ id: p.id })}>
                            {p.endedAt ? 'See feedback →' : 'Continue →'}
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </section>
            )}
          </>
        )}
      </div>
    </Shell>
  );
}

function Discussion({
  session,
  personas,
  onChange,
  onLeave,
}: {
  session: GdSession;
  personas: GdPersona[];
  onChange: (s: GdSession) => void;
  onLeave: () => void;
}) {
  const [text, setText] = useState('');
  const [summary, setSummary] = useState('');
  const [wrapping, setWrapping] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const end = useRef<HTMLLIElement>(null);

  useEffect(() => {
    end.current?.scrollIntoView({ block: 'nearest' });
  }, [session.transcript.length]);

  const nameOf = (speaker: string) =>
    speaker === 'you' ? 'You' : speaker === 'moderator' ? 'Moderator' : (personas.find((p) => p.key === speaker)?.name ?? speaker);

  const act = async (fn: () => Promise<GdSession>, after?: () => void) => {
    setBusy(true);
    setError('');
    try {
      onChange(await fn());
      after?.();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const summing = wrapping || session.phase === 'summary';

  return (
    <>
      <section className="pp-panel">
        <div className="pp-row" style={{ justifyContent: 'space-between' }}>
          <h2 style={{ margin: 0 }}>{session.topic.title}</h2>
          <button type="button" className="pp-link" onClick={onLeave}>
            ← All discussions
          </button>
        </div>
        <ul className="pp-chat" aria-label="The discussion so far">
          {session.transcript.map((t, i) => (
            <li
              key={i}
              ref={i === session.transcript.length - 1 ? end : undefined}
              className={t.speaker === 'you' ? 'is-you' : t.speaker === 'moderator' ? 'is-moderator' : ''}
            >
              <b>
                {nameOf(t.speaker)}
                {t.kind === 'summary' && ' · summary'}
              </b>
              {t.text}
            </li>
          ))}
        </ul>

        {session.phase !== 'ended' && !summing && (
          <>
            <label className="pp-field">
              <span>Your point</span>
              <textarea rows={3} maxLength={1500} value={text} onChange={(e) => setText(e.target.value)} />
            </label>
            <div className="pp-row">
              <button
                type="button"
                className="sa-btn"
                disabled={busy || text.trim().length < 2}
                onClick={() => act(() => gdApi.speak(session.id, text.trim()), () => setText(''))}
              >
                Speak
              </button>
              <button type="button" className="sa-btn is-ghost" disabled={busy} onClick={() => act(() => gdApi.pass(session.id))}>
                Let others speak
              </button>
              <button type="button" className="pp-link" disabled={busy} onClick={() => setWrapping(true)}>
                Wrap up and sum up
              </button>
            </div>
          </>
        )}

        {session.phase !== 'ended' && summing && (
          <>
            <label className="pp-field">
              <span>Sum up the discussion</span>
              <textarea rows={4} maxLength={2000} value={summary} onChange={(e) => setSummary(e.target.value)} />
              <small>Pull together the main views, including ones you did not agree with. You may leave it blank.</small>
            </label>
            <div className="pp-row">
              <button
                type="button"
                className="sa-btn"
                disabled={busy}
                onClick={() => act(() => gdApi.finish(session.id, summary.trim() || undefined))}
              >
                {busy ? 'Finishing…' : 'Finish and see feedback'}
              </button>
              {session.phase !== 'summary' && (
                <button type="button" className="pp-link" onClick={() => setWrapping(false)}>
                  Keep discussing
                </button>
              )}
            </div>
          </>
        )}
        {error && <p className="sa-alert">{error}</p>}
      </section>

      {session.feedback && <Feedback f={session.feedback} />}
    </>
  );
}

function Feedback({ f }: { f: NonNullable<GdSession['feedback']> }) {
  const m = f.metrics;
  return (
    <section className="pp-panel">
      <h2>How you took part: {f.score} / 100</h2>
      <ul className="mp-tiles is-small">
        <li>
          <b>{m.contributions}</b>
          <span>times you spoke · {m.avgWords} words each on average</span>
        </li>
        <li>
          <b>{m.share}%</b>
          <span>of what was said was yours</span>
        </li>
        <li>
          <b>{m.enteredAt === null ? '–' : `#${m.enteredAt}`}</b>
          <span>turn you first came in on</span>
        </li>
      </ul>
      <ul className="pp-list">
        <li>{m.referencedOthers > 0 ? `You built on others ${m.referencedOthers === 1 ? "once" : `${m.referencedOthers} times`}.` : 'You did not build on what others said.'}</li>
        <li>{m.usedExamples ? 'You used examples.' : 'Try backing a point with an example or a number.'}</li>
        <li>{m.broughtBackOnTopic ? 'You brought the group back on topic.' : 'Nobody was brought back on topic by you.'}</li>
        <li>{m.summarised ? 'You summed up.' : 'You did not sum up - it is a chance to stand out.'}</li>
      </ul>
      {f.strengths.length > 0 && (
        <>
          <h3>What went well</h3>
          <ul className="pp-list">
            {f.strengths.map((s) => (
              <li key={s}>{s}</li>
            ))}
          </ul>
        </>
      )}
      {f.improvements.length > 0 && (
        <>
          <h3>To work on</h3>
          <ul className="pp-list">
            {f.improvements.map((s) => (
              <li key={s.title}>
                <b>{s.title}.</b> {s.tip}
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}
