import { useEffect, useMemo, useState } from 'react';
import { useTestTrace } from '../../lib/testTrace';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ApiError } from '../../api/client';
import { learnApi, type CheckRecord, type CheckResult, type CourseCard, type CourseForStudent, type LessonForStudent } from '../../api/learn';
import { embedUrl } from '../../lib/video';
import Shell from './Shell';
import './mock-tests.css';
import './learn.css';

/**
 * Learn: short courses in every stream, soft skills included.
 *
 * A lesson is a video, notes and a quick check, every answer explained.
 * Progress is the student's own: nothing is shown to anybody else and no
 * certificate is issued. A course can end with a mock test to practise on.
 */

const message = (e: unknown, fallback: string) => (e instanceof ApiError ? e.message : fallback);
const FOR_YOU = '__for_you__';
const ALL = '__all__';

/* --- every course ----------------------------------------------------------------- */

export function LearnList() {
  const [data, setData] = useState<{ streams: string[]; courses: CourseCard[] } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState<string | null>(null);
  const [q, setQ] = useState('');

  useEffect(() => {
    learnApi
      .list()
      .then((d) => {
        setData(d);
        setFilter((f) => f ?? (d.courses.some((c) => c.forYou) ? FOR_YOU : ALL));
      })
      .catch((e) => setError(message(e, 'Could not load the courses.')));
  }, []);

  const shown = useMemo(() => {
    if (!data) return [];
    const needle = q.trim().toLowerCase();
    const started = (c: CourseCard) => Number(c.done > 0 && c.done < c.lessonCount);
    return data.courses
      .filter((c) => (filter === FOR_YOU ? c.forYou : filter === ALL || filter === null ? true : c.stream === filter))
      .filter((c) => !needle || `${c.title} ${c.stream} ${c.summary ?? ''}`.toLowerCase().includes(needle))
      .sort((a, b) => started(b) - started(a) || Number(b.forYou) - Number(a.forYou));
  }, [data, filter, q]);

  const chips = data
    ? [
        { key: FOR_YOU, label: 'For you', count: data.courses.filter((c) => c.forYou).length },
        { key: ALL, label: 'All', count: data.courses.length },
        ...data.streams.map((s) => ({ key: s, label: s, count: data.courses.filter((c) => c.stream === s).length })),
      ]
    : [];

  return (
    <Shell>
      <section className="sa-hero is-short">
        <div className="sa-wrap">
          <p className="sa-eyebrow">Learn</p>
          <h1>
            Learn the <span className="sa-mark">skills</span>
          </h1>
          <p className="sa-lede">
            Short lessons in your field and in soft skills: a video, notes, and a quick check with every answer explained.
            Your progress is yours alone.
          </p>
        </div>
      </section>

      <div className="sa-wrap mt">
        {error && <p className="sa-alert">{error}</p>}
        {!data && !error && <p className="sa-loading">Loading courses…</p>}
        {data && data.courses.length === 0 && <p className="sa-empty">No courses yet. New ones will appear here as they are added.</p>}

        {data && data.courses.length > 0 && (
          <>
            <div className="mt-bar">
              <div className="mt-chips" role="group" aria-label="Filter by stream">
                {chips
                  .filter((c) => c.key === ALL || c.count > 0)
                  .map((c) => (
                    <button
                      key={c.key}
                      type="button"
                      className={`mt-chip ${filter === c.key ? 'is-on' : ''}`}
                      aria-pressed={filter === c.key}
                      onClick={() => setFilter(c.key)}
                    >
                      {c.label} <small>{c.count}</small>
                    </button>
                  ))}
              </div>
              <label className="mt-search">
                <span className="sr-only">Search courses</span>
                <input type="search" placeholder="Search courses" value={q} onChange={(e) => setQ(e.target.value)} />
              </label>
            </div>

            {shown.length === 0 ? (
              <p className="sa-empty">No courses match. Try another stream or search.</p>
            ) : (
              <ul className="mt-grid">
                {shown.map((c) => (
                  <li key={c.id}>
                    <article className="mt-card">
                      <div className="mt-card-top">
                        <span className="mt-stream">{c.stream}</span>
                        {c.level && <span className="mt-level">{c.level}</span>}
                        {c.fromInstitution && <span className="mt-level">From your institution</span>}
                      </div>
                      <h2>
                        <Link to={`/student/learn/${c.id}`}>{c.title}</Link>
                      </h2>
                      <p className="mt-meta">
                        {c.lessonCount} {c.lessonCount === 1 ? 'lesson' : 'lessons'}
                        {c.minutes ? ` · about ${c.minutes} min` : ''}
                      </p>
                      {c.summary && <p className="mt-sections">{c.summary}</p>}
                      <Progress done={c.done} of={c.lessonCount} />
                      <div className="mt-card-foot">
                        <p className={`mt-score ${c.done === 0 ? 'is-new' : ''}`}>
                          {c.done === 0 ? 'Not started' : c.done === c.lessonCount ? 'Completed' : `${c.done} of ${c.lessonCount} done`}
                        </p>
                        <Link to={`/student/learn/${c.id}`} className="sa-btn is-small">
                          {c.done === 0 ? 'Start' : c.done === c.lessonCount ? 'Revisit' : 'Carry on'}
                        </Link>
                      </div>
                    </article>
                  </li>
                ))}
              </ul>
            )}
          </>
        )}
      </div>
    </Shell>
  );
}

function Progress({ done, of }: { done: number; of: number }) {
  const pct = of ? Math.round((done / of) * 100) : 0;
  return (
    <div className="ln-progress" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct} aria-label="Lessons done">
      <span style={{ width: `${pct}%` }} />
    </div>
  );
}

/* --- one course -------------------------------------------------------------------------- */

export function CoursePage() {
  const { id = '' } = useParams();
  const [course, setCourse] = useState<CourseForStudent | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    learnApi
      .course(id)
      .then(setCourse)
      .catch((e) => setError(message(e, 'Could not load this course.')));
  }, [id]);

  const done = course?.lessons.filter((l) => l.completed).length ?? 0;
  const next = course?.lessons.find((l) => !l.completed) ?? course?.lessons[0];

  // Lessons grouped by module, in course order.
  const modules = useMemo(() => {
    const out: { name: string | null; lessons: (CourseForStudent['lessons'][number] & { n: number })[] }[] = [];
    course?.lessons.forEach((l, i) => {
      const last = out[out.length - 1];
      if (last && last.name === l.section) last.lessons.push({ ...l, n: i + 1 });
      else out.push({ name: l.section, lessons: [{ ...l, n: i + 1 }] });
    });
    return out;
  }, [course]);

  return (
    <Shell>
      <div className="sa-wrap mt">
        <Link to="/student/learn" className="mt-back">
          ← All courses
        </Link>
        {error && <p className="sa-alert">{error}</p>}
        {!course && !error && <p className="sa-loading">Loading…</p>}
        {course && (
          <>
            <header className="ln-head">
              <div className="mt-card-top">
                <span className="mt-stream">{course.stream}</span>
                {course.level && <span className="mt-level">{course.level}</span>}
                {course.fromInstitution && <span className="mt-level">From your institution</span>}
              </div>
              <h1>{course.title}</h1>
              {course.summary && <p className="sa-lede">{course.summary}</p>}
              <Progress done={done} of={course.lessons.length} />
              <p className="mt-meta">
                {done === course.lessons.length ? 'Completed. Revisit any lesson whenever you like.' : `${done} of ${course.lessons.length} lessons done`}
              </p>
              {next && (
                <Link to={`/student/learn/${course.id}/lessons/${next.id}`} className="sa-btn">
                  {done === 0 ? 'Start the first lesson' : done === course.lessons.length ? 'Start again' : 'Carry on'}
                </Link>
              )}
            </header>

            {modules.map((m, k) => (
              <section key={k} className="ln-module">
                {m.name && <h2>{m.name}</h2>}
                <ol className="ln-lessons">
                  {m.lessons.map((l) => (
                    <li key={l.id}>
                      <Link to={`/student/learn/${course.id}/lessons/${l.id}`} className={`ln-lesson ${l.completed ? 'is-done' : ''}`}>
                        <span className="ln-tick" aria-hidden="true">
                          {l.completed ? '✓' : l.n}
                        </span>
                        <span className="ln-lesson-body">
                          <b>{l.title}</b>
                          <small>
                            {[l.hasVideo && 'Video', l.minutes && `${l.minutes} min`, l.questionCount > 0 && `${l.questionCount}-question check`]
                              .filter(Boolean)
                              .join(' · ')}
                            {l.tries > 0
                              ? ` · best ${l.bestPercent ?? 0}% · ${l.tries} ${l.tries === 1 ? 'try' : 'tries'}`
                              : ''}
                          </small>
                        </span>
                        <span className="sr-only">{l.completed ? 'Done' : 'Not done yet'}</span>
                      </Link>
                    </li>
                  ))}
                </ol>
              </section>
            ))}

            {course.practice && (
              <section className="ln-practice">
                <div>
                  <h2>Then practise</h2>
                  <p>Put the course to work in a timed mock test: {course.practice.title}.</p>
                </div>
                <Link to={`/student/mock-tests/${course.practice.id}`} className="sa-btn is-ghost">
                  Open the mock test
                </Link>
              </section>
            )}
          </>
        )}
      </div>
    </Shell>
  );
}

/* --- one lesson ------------------------------------------------------------------------- */

export function LessonPage() {
  const { id = '', lessonId = '' } = useParams();
  const navigate = useNavigate();
  const [lesson, setLesson] = useState<LessonForStudent | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [answers, setAnswers] = useState<Record<string, number>>({});
  const [result, setResult] = useState<CheckResult | null>(null);
  const [record, setRecord] = useState<CheckRecord>({ tries: 0, bestPercent: null });
  const [finished, setFinished] = useState(false);
  const [busy, setBusy] = useState(false);
  // What the screen notes as they answer the check - every question on one page.
  const trace = useTestTrace({ paged: false });

  useEffect(() => {
    setLesson(null);
    setAnswers({});
    trace.reset();
    setResult(null);
    setFinished(false);
    learnApi
      .lesson(id, lessonId)
      .then((l) => {
        setLesson(l);
        setResult(l.last);
        setRecord(l.record);
        setFinished(l.completed);
        window.scrollTo(0, 0);
      })
      .catch((e) => setError(message(e, 'Could not load this lesson.')));
  }, [id, lessonId]);

  async function complete() {
    setBusy(true);
    setError(null);
    try {
      const r = await learnApi.complete(id, lessonId, answers, trace.snapshot());
      setResult(r.check);
      if (r.check?.record) setRecord(r.check.record);
      setFinished(true);
      window.scrollTo({ top: document.querySelector('.ln-check')?.getBoundingClientRect().top ?? 0 });
    } catch (e) {
      setError(message(e, 'Could not save that.'));
    } finally {
      setBusy(false);
    }
  }

  const video = embedUrl(lesson?.videoUrl);
  const answered = lesson ? lesson.questions.filter((q) => answers[q.id] !== undefined).length : 0;

  return (
    <Shell>
      <div className="sa-wrap mt ln">
        <Link to={`/student/learn/${id}`} className="mt-back">
          ← {lesson?.course.title ?? 'The course'}
        </Link>
        {error && <p className="sa-alert">{error}</p>}
        {!lesson && !error && <p className="sa-loading">Loading…</p>}
        {lesson && (
          <>
            <p className="sa-eyebrow">
              Lesson {lesson.number} of {lesson.of}
              {lesson.section ? ` · ${lesson.section}` : ''}
              {lesson.minutes ? ` · ${lesson.minutes} min` : ''}
            </p>
            <h1 className="ln-title">{lesson.title}</h1>

            {video ? (
              <div className="ln-video">
                <iframe
                  src={video}
                  title={`Video: ${lesson.title}`}
                  allow="encrypted-media; picture-in-picture; fullscreen"
                  allowFullScreen
                  loading="lazy"
                  referrerPolicy="strict-origin-when-cross-origin"
                />
              </div>
            ) : (
              lesson.videoUrl && (
                <p>
                  <a href={lesson.videoUrl} target="_blank" rel="noreferrer noopener">
                    Watch the video
                  </a>
                </p>
              )
            )}

            {lesson.notes && <div className="ln-notes">{lesson.notes}</div>}

            {lesson.questions.length > 0 ? (
              <section className="ln-check">
                <div className="ln-check-head">
                  <h2>Quick check</h2>
                  {record.tries > 0 && (
                    <span className="ln-record">
                      Best {record.bestPercent ?? 0}% · {record.tries} {record.tries === 1 ? 'try' : 'tries'}
                    </span>
                  )}
                </div>
                {result ? (
                  <CheckReview result={result} />
                ) : (
                  <>
                    <p className="mt-meta">
                      Answer what you can. Every answer is explained afterwards, and you can take the check as often as you
                      like: your best score is kept.
                    </p>
                    <ol className="ln-qs">
                      {lesson.questions.map((q, i) => (
                        <li key={q.id}>
                          <fieldset>
                            <legend>
                              {i + 1}. {q.stem}
                            </legend>
                            {q.options.map((o, k) => (
                              <label key={k} className={`ln-option ${answers[q.id] === k ? 'is-on' : ''}`}>
                                <input
                                  type="radio"
                                  name={q.id}
                                  checked={answers[q.id] === k}
                                  onChange={() => {
                                    trace.answer(q.id, k);
                                    setAnswers({ ...answers, [q.id]: k });
                                  }}
                                />
                                {o}
                              </label>
                            ))}
                          </fieldset>
                        </li>
                      ))}
                    </ol>
                    <button className="sa-btn" disabled={busy} onClick={complete}>
                      Check my answers{answered < lesson.questions.length ? ` (${answered} of ${lesson.questions.length} answered)` : ''}
                    </button>
                  </>
                )}
                {result && (
                  <button
                    className="sa-btn"
                    onClick={() => {
                      setResult(null);
                      setAnswers({});
                      trace.reset();
                    }}
                  >
                    Take the check again
                  </button>
                )}
              </section>
            ) : (
              !finished && (
                <button className="sa-btn" disabled={busy} onClick={complete}>
                  Mark this lesson done
                </button>
              )
            )}

            <nav className="ln-nav" aria-label="Lessons">
              {lesson.previousId ? (
                <Link to={`/student/learn/${id}/lessons/${lesson.previousId}`} className="sa-btn is-ghost is-small">
                  ← Previous lesson
                </Link>
              ) : (
                <span />
              )}
              {finished && <span className="ln-done">✓ Done</span>}
              {lesson.nextId ? (
                <Link to={`/student/learn/${id}/lessons/${lesson.nextId}`} className="sa-btn is-small">
                  Next lesson →
                </Link>
              ) : (
                <button className="sa-btn is-small" onClick={() => navigate(`/student/learn/${id}`)}>
                  Back to the course
                </button>
              )}
            </nav>
          </>
        )}
      </div>
    </Shell>
  );
}

function CheckReview({ result }: { result: CheckResult }) {
  return (
    <>
      <p className="ln-score">
        You got <b>{result.score}</b> of {result.total}
        {result.percent !== null ? ` (${result.percent}%)` : ''}.
      </p>
      <ol className="ln-qs">
        {result.review.map((q, i) => (
          <li key={q.id}>
            <p className="ln-stem">
              {i + 1}. {q.stem}
            </p>
            <ul className="ln-review">
              {q.options.map((o, k) => (
                <li key={k} className={k === q.answerIndex ? 'is-right' : k === q.given ? 'is-wrong' : ''}>
                  {o}
                  {k === q.answerIndex && <small> ✓ best answer</small>}
                  {k === q.given && k !== q.answerIndex && <small> your answer</small>}
                </li>
              ))}
            </ul>
            {q.given === null && <p className="mt-meta">Not answered.</p>}
            {q.explanation && <p className="ln-why">{q.explanation}</p>}
          </li>
        ))}
      </ol>
    </>
  );
}
