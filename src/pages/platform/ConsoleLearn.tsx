import { createContext, useCallback, useContext, useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ApiError } from '../../api/client';
import { useAuth } from '../../auth/AuthContext';
import type { Level } from '../../api/baseline';
import {
  platformCoursesApi,
  type AuthorLesson,
  type CourseDetail,
  type CourseOptions,
  type CourseRow,
  type CoursesApi,
  type LearnQuestion,
  type LearnQuestionInput,
  type LessonInput,
} from '../../api/learn';
import { embedUrl } from '../../lib/video';
import ConsoleHeader from './ConsoleHeader';
import { StatusPill, StreamFields } from './ConsoleTests';
import './Platform.css';
import './console-tests.css';

/**
 * Learn, for the people who write it: courses of short lessons.
 *
 * Every lesson is watch (a YouTube or Vimeo link), read (notes) and check
 * (a few questions, each answer explained). Soft skills are a stream like
 * any other; their checks are situations with the best response marked.
 *
 * The same libraries and the same rules as mock tests: the platform's
 * courses reach every student, a college's only its own; authors who cannot
 * publish send a course for publishing.
 */
export default function ConsoleLearn() {
  const { user } = useAuth();
  const author = user?.isContentAuthor === true;
  return (
    <div className="console">
      <ConsoleHeader />
      <main className="console-main">
        <section className="console-hero">
          <div>
            <p className="eyebrow">Learn</p>
            <h1>Courses for every stream, soft skills included.</h1>
            <p className="console-lede">
              Each lesson is a short video, notes to read, and a quick check with every answer explained. Point a
              course at a mock test so students practise once they have learned.
              {author ? ' Send a course for publishing when it is ready.' : ''}
            </p>
          </div>
        </section>
        <CourseLibrary api={platformCoursesApi} base="/platform/learn" />
      </main>
    </div>
  );
}

const message = (e: unknown, fallback: string) => (e instanceof ApiError ? e.message : fallback);

interface Library {
  api: CoursesApi;
  base: string;
  options: CourseOptions;
  institution: boolean;
}
const LibraryContext = createContext<Library | null>(null);
const useLibrary = () => useContext(LibraryContext)!;

/** The list of courses, or one course. Used by the platform console and an institution's admin. */
export function CourseLibrary({ api, base }: { api: CoursesApi; base: string }) {
  const { id } = useParams();
  const [options, setOptions] = useState<CourseOptions | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api
      .options()
      .then(setOptions)
      .catch((e) => setError(message(e, 'Could not load the courses.')));
  }, [api]);

  if (error) return <p className="notice notice-stop">{error}</p>;
  if (!options) return <p className="muted">Loading…</p>;
  return (
    <LibraryContext.Provider value={{ api, base, options, institution: options.library === 'INSTITUTION' }}>
      {id ? <Editor key={id} id={id} /> : <List />}
    </LibraryContext.Provider>
  );
}

/* --- every course ------------------------------------------------------------- */

function List() {
  const lib = useLibrary();
  const navigate = useNavigate();
  const [courses, setCourses] = useState<CourseRow[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [title, setTitle] = useState('');
  const [stream, setStream] = useState('Soft skills');
  const [level, setLevel] = useState<Level | ''>('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    lib.api
      .list()
      .then(setCourses)
      .catch((e) => setError(message(e, 'Could not load the courses.')));
  }, [lib.api]);

  const waiting = courses?.filter((c) => c.submittedAt && !c.isActive).length ?? 0;

  async function create(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const c = await lib.api.create({ title, summary: null, stream, level: level || null, practiceTestId: null });
      navigate(`${lib.base}/${c.id}`);
    } catch (err) {
      setError(message(err, 'Could not make the course.'));
      setBusy(false);
    }
  }

  return (
    <div className="ct">
      {error && <p className="notice notice-stop">{error}</p>}
      <section className="ct-panel">
        <h2>{lib.institution ? 'Make a course for this institution’s students' : 'Make a new course'}</h2>
        <form className="ct-row" onSubmit={create}>
          <label className="ct-field ct-grow">
            <span>Title</span>
            <input
              className="ct-input"
              value={title}
              placeholder="e.g. Speaking up in meetings"
              onChange={(e) => setTitle(e.target.value)}
              required
              minLength={3}
              maxLength={120}
            />
          </label>
          <StreamFields streams={lib.options.streams} stream={stream} setStream={setStream} level={level} setLevel={setLevel} />
          <button className="btn btn-primary" disabled={busy}>
            Make course
          </button>
        </form>
      </section>

      {waiting > 0 && lib.options.canPublish && (
        <p className="notice notice-warn">
          {waiting === 1 ? 'One course is' : `${waiting} courses are`} waiting for you to check and publish.
        </p>
      )}
      {!courses && !error && <p className="muted">Loading…</p>}
      {courses && courses.length === 0 && (
        <p className="ct-empty">No courses yet. Make one above, add lessons, then {lib.options.canPublish ? 'publish it' : 'send it for publishing'}.</p>
      )}
      {courses && courses.length > 0 && (
        <ul className="ct-list">
          {courses.map((c) => (
            <li key={c.id}>
              <Link to={`${lib.base}/${c.id}`} className="ct-card">
                <span className="ct-card-tags">
                  <StatusPill t={c} />
                  <span className="ct-tag">{c.stream}</span>
                  {c.level && <span className="ct-pill">{c.level}</span>}
                </span>
                <b>{c.title}</b>
                <span className="ct-meta">
                  {c.lessonCount} {c.lessonCount === 1 ? 'lesson' : 'lessons'}
                  {c.author ? ` · by ${c.author}` : ''}
                </span>
                <span className="ct-meta">{c.learners} students learning</span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/* --- one course ----------------------------------------------------------------- */

function Editor({ id }: { id: string }) {
  const lib = useLibrary();
  const { api } = lib;
  const navigate = useNavigate();
  const [course, setCourse] = useState<CourseDetail | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [open, setOpen] = useState<string | 'new' | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const [title, setTitle] = useState('');
  const [summary, setSummary] = useState('');
  const [stream, setStream] = useState('General');
  const [level, setLevel] = useState<Level | ''>('');
  const [practiceTestId, setPracticeTestId] = useState('');

  const take = useCallback((c: CourseDetail) => {
    setCourse(c);
    setTitle(c.title);
    setSummary(c.summary ?? '');
    setStream(c.stream);
    setLevel(c.level ?? '');
    setPracticeTestId(c.practiceTest?.id ?? '');
  }, []);

  useEffect(() => {
    api
      .get(id)
      .then(take)
      .catch((e) => setError(message(e, 'Could not load the course.')));
  }, [api, id, take]);

  async function run(action: () => Promise<CourseDetail | void>, done?: string) {
    setBusy(true);
    setError(null);
    setSaved(null);
    try {
      const c = await action();
      if (c) take(c);
      if (done) setSaved(done);
      return true;
    } catch (e) {
      setError(message(e, 'That did not work.'));
      return false;
    } finally {
      setBusy(false);
    }
  }

  if (!course) {
    return (
      <div className="ct">
        <Link to={lib.base} className="ct-back">
          ← All courses
        </Link>
        {error ? <p className="notice notice-stop">{error}</p> : <p className="muted">Loading…</p>}
      </div>
    );
  }

  const { canPublish } = lib.options;
  const editable = course.canEdit;
  const sections = [...new Set(course.lessons.map((l) => l.section).filter((s): s is string => !!s))];

  return (
    <div className="ct">
      <Link to={lib.base} className="ct-back">
        ← All courses
      </Link>
      {error && <p className="notice notice-stop">{error}</p>}
      {saved && <p className="notice ct-ok">{saved}</p>}

      <section className={`ct-live ${course.isActive ? 'is-live' : ''}`}>
        <div>
          <StatusPill t={course} />
          <p>
            {course.isActive
              ? lib.institution
                ? 'Published: this institution’s students find it under Learn.'
                : 'Published: every student finds it under Learn.'
              : course.submittedAt
                ? canPublish
                  ? `${course.author ?? 'An author'} sent this for publishing. Check the lessons, then publish it.`
                  : 'Sent for publishing. It reaches students once it is published. Take it back to change something first.'
                : canPublish
                  ? 'Not published. Students do not see it.'
                  : 'A draft. When the lessons are ready, send it for publishing.'}
            {course.isActive && !canPublish && ' Only somebody who can publish can change it now.'}
          </p>
          <p className="ct-meta">
            {course.learners} students learning{course.author ? ` · written by ${course.author}` : ''}
          </p>
        </div>
        {canPublish ? (
          course.isActive ? (
            <button className="btn btn-secondary" disabled={busy} onClick={() => run(() => api.deactivate(id), 'Unpublished.')}>
              Unpublish
            </button>
          ) : (
            <button
              className="btn btn-primary"
              disabled={busy || course.lessons.length === 0}
              title={course.lessons.length === 0 ? 'Add a lesson first' : undefined}
              onClick={() => run(() => api.activate(id), 'Published. Students can find it under Learn.')}
            >
              Publish to students
            </button>
          )
        ) : (
          !course.isActive &&
          editable &&
          (course.submittedAt ? (
            <button className="btn btn-secondary" disabled={busy} onClick={() => run(() => api.withdraw(id), 'Taken back.')}>
              Take back to edit
            </button>
          ) : (
            <button
              className="btn btn-primary"
              disabled={busy || course.lessons.length === 0}
              onClick={() => run(() => api.submit(id), 'Sent for publishing.')}
            >
              Send for publishing
            </button>
          ))
        )}
      </section>

      <section className="ct-panel">
        <h2>Details</h2>
        <form
          className="ct-form"
          onSubmit={(e) => {
            e.preventDefault();
            void run(
              () =>
                api.update(id, {
                  title,
                  summary: summary.trim() || null,
                  stream,
                  level: level || null,
                  practiceTestId: practiceTestId || null,
                }),
              'Details saved.',
            );
          }}
        >
          <fieldset className="ct-fieldset" disabled={!editable}>
            <div className="ct-row">
              <label className="ct-field ct-grow">
                <span>Title</span>
                <input className="ct-input" value={title} onChange={(e) => setTitle(e.target.value)} required minLength={3} maxLength={120} />
              </label>
              <StreamFields streams={lib.options.streams} stream={stream} setStream={setStream} level={level} setLevel={setLevel} />
            </div>
            <label className="ct-field">
              <span>What the course is about (optional)</span>
              <textarea className="ct-input" rows={2} maxLength={2000} value={summary} onChange={(e) => setSummary(e.target.value)} />
            </label>
            <label className="ct-field">
              <span>Practise afterwards with a mock test (optional)</span>
              <select className="ct-input" value={practiceTestId} onChange={(e) => setPracticeTestId(e.target.value)}>
                <option value="">None</option>
                {lib.options.practiceTests.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.title} ({t.stream}){t.isActive ? '' : ' - not published yet'}
                  </option>
                ))}
              </select>
            </label>
            {editable && (
              <div>
                <button className="btn btn-primary" disabled={busy}>
                  Save details
                </button>
              </div>
            )}
          </fieldset>
        </form>
      </section>

      <section className="ct-panel">
        <div className="ct-head">
          <div>
            <h2>Lessons ({course.lessons.length})</h2>
            <p className="ct-meta">Each lesson: a short video, notes, and a quick check. Group lessons into modules with the module name.</p>
          </div>
          {editable && (
            <button className="btn btn-primary" disabled={busy || open === 'new'} onClick={() => setOpen('new')}>
              Add a lesson
            </button>
          )}
        </div>
        {!editable && (
          <p className="ct-meta">
            {course.isActive ? 'This course is live, so it is read-only for you.' : 'Somebody else wrote this course, so it is read-only for you.'}
          </p>
        )}

        {open === 'new' && (
          <LessonForm
            busy={busy}
            sections={sections}
            onCancel={() => setOpen(null)}
            onSave={async (l) => {
              if (await run(() => api.addLesson(id, l), 'Lesson added. Now add its check questions.')) setOpen(null);
            }}
          />
        )}
        {course.lessons.length === 0 && open !== 'new' && <p className="ct-empty">No lessons yet.</p>}

        <ol className="cl-lessons">
          {course.lessons.map((l, i) => (
            <li key={l.id} className="ct-q">
              <div className="ct-q-head">
                <span className="ct-q-no">{i + 1}</span>
                {l.section && <span className="ct-tag">{l.section}</span>}
                <b className="cl-title">{l.title}</b>
                <span className="ct-q-actions">
                  {editable && (
                    <>
                      <button className="btn btn-secondary btn-sm" disabled={busy || i === 0} aria-label="Move up" onClick={() => run(() => api.moveLesson(id, l.id, -1))}>
                        ↑
                      </button>
                      <button
                        className="btn btn-secondary btn-sm"
                        disabled={busy || i === course.lessons.length - 1}
                        aria-label="Move down"
                        onClick={() => run(() => api.moveLesson(id, l.id, 1))}
                      >
                        ↓
                      </button>
                    </>
                  )}
                  <button className="btn btn-secondary btn-sm" onClick={() => setOpen(open === l.id ? null : l.id)}>
                    {open === l.id ? 'Close' : editable ? 'Edit' : 'View'}
                  </button>
                </span>
              </div>
              <p className="ct-meta">
                {l.videoUrl ? 'Video' : 'No video'} · {l.notes ? 'Notes' : 'No notes'} · {l.questions.length} check{' '}
                {l.questions.length === 1 ? 'question' : 'questions'}
                {l.minutes ? ` · ${l.minutes} min` : ''} · finished by {l.completedBy}
              </p>
              {open === l.id && (
                // Read-only for anybody who may not change this course.
                <fieldset className="ct-fieldset" disabled={!editable}>
                <LessonPanel
                  lesson={l}
                  busy={busy}
                  sections={sections}
                  onSaveLesson={(next) => run(() => api.updateLesson(id, l.id, next), 'Lesson saved.')}
                  onDeleteLesson={() => run(() => api.deleteLesson(id, l.id), 'Lesson removed.').then((ok) => ok && setOpen(null))}
                  onAddQuestion={(q) => run(() => api.addQuestion(id, l.id, q), 'Question added.')}
                  onUpdateQuestion={(qid, q) => run(() => api.updateQuestion(id, l.id, qid, q), 'Question saved.')}
                  onDeleteQuestion={(qid) => run(() => api.deleteQuestion(id, l.id, qid), 'Question removed.')}
                />
                </fieldset>
              )}
            </li>
          ))}
        </ol>
      </section>

      {editable && (
        <section className="ct-panel ct-danger">
          <h2>Delete this course</h2>
          {confirmDelete ? (
            <div className="ct-row">
              <p>Delete “{course.title}”, its lessons and every student’s progress on it?</p>
              <button
                className="btn btn-primary"
                disabled={busy}
                onClick={async () => {
                  if (await run(() => api.remove(id))) navigate(lib.base, { replace: true });
                }}
              >
                Yes, delete
              </button>
              <button className="btn btn-secondary" onClick={() => setConfirmDelete(false)}>
                Cancel
              </button>
            </div>
          ) : (
            <button className="btn btn-secondary" onClick={() => setConfirmDelete(true)}>
              Delete course
            </button>
          )}
        </section>
      )}
    </div>
  );
}

/* --- a lesson ----------------------------------------------------------------------- */

function LessonForm({
  initial,
  busy,
  sections,
  onSave,
  onCancel,
}: {
  initial?: AuthorLesson;
  busy: boolean;
  sections: string[];
  onSave: (l: LessonInput) => void;
  onCancel?: () => void;
}) {
  const [section, setSection] = useState(initial?.section ?? '');
  const [title, setTitle] = useState(initial?.title ?? '');
  const [videoUrl, setVideoUrl] = useState(initial?.videoUrl ?? '');
  const [minutes, setMinutes] = useState(initial?.minutes ?? 5);
  const [notes, setNotes] = useState(initial?.notes ?? '');
  const playable = !videoUrl.trim() || embedUrl(videoUrl.trim()) !== null;

  return (
    <form
      className="ct-form ct-qform"
      onSubmit={(e) => {
        e.preventDefault();
        onSave({
          section: section.trim() || null,
          title: title.trim(),
          videoUrl: videoUrl.trim() || null,
          minutes: minutes || null,
          notes: notes.trim() || null,
        });
      }}
    >
      <div className="ct-row">
        <label className="ct-field">
          <span>Module (optional)</span>
          <input className="ct-input" list="cl-sections" value={section} maxLength={80} onChange={(e) => setSection(e.target.value)} />
          <datalist id="cl-sections">
            {sections.map((s) => (
              <option key={s} value={s} />
            ))}
          </datalist>
        </label>
        <label className="ct-field ct-grow">
          <span>Lesson title</span>
          <input className="ct-input" value={title} onChange={(e) => setTitle(e.target.value)} required minLength={2} maxLength={160} />
        </label>
        <label className="ct-field">
          <span>Minutes</span>
          <input className="ct-input ct-num" type="number" min={1} max={240} value={minutes} onChange={(e) => setMinutes(Number(e.target.value))} />
        </label>
      </div>
      <label className="ct-field">
        <span>Video link (YouTube or Vimeo, optional)</span>
        <input
          className="ct-input"
          type="url"
          placeholder="https://www.youtube.com/watch?v=…"
          value={videoUrl}
          onChange={(e) => setVideoUrl(e.target.value)}
        />
      </label>
      {!playable && <p className="notice notice-warn">That link cannot be played here. Use a YouTube or Vimeo link.</p>}
      <label className="ct-field">
        <span>Notes students read under the video (optional)</span>
        <textarea className="ct-input" rows={6} maxLength={20000} value={notes} onChange={(e) => setNotes(e.target.value)} />
      </label>
      <div className="ct-row">
        <button className="btn btn-primary" disabled={busy || !playable}>
          Save lesson
        </button>
        {onCancel && (
          <button type="button" className="btn btn-secondary" onClick={onCancel}>
            Cancel
          </button>
        )}
      </div>
    </form>
  );
}

function LessonPanel({
  lesson,
  busy,
  sections,
  onSaveLesson,
  onDeleteLesson,
  onAddQuestion,
  onUpdateQuestion,
  onDeleteQuestion,
}: {
  lesson: AuthorLesson;
  busy: boolean;
  sections: string[];
  onSaveLesson: (l: LessonInput) => void;
  onDeleteLesson: () => void;
  onAddQuestion: (q: LearnQuestionInput) => Promise<boolean>;
  onUpdateQuestion: (qid: string, q: LearnQuestionInput) => Promise<boolean>;
  onDeleteQuestion: (qid: string) => void;
}) {
  const [editing, setEditing] = useState<string | 'new' | null>(null);
  return (
    <div className="cl-panel">
      <LessonForm initial={lesson} busy={busy} sections={sections} onSave={onSaveLesson} />

      <div className="ct-head">
        <h3 className="ct-sub">Quick check ({lesson.questions.length})</h3>
        <button className="btn btn-secondary btn-sm" disabled={busy || editing === 'new'} onClick={() => setEditing('new')}>
          Add a question
        </button>
      </div>
      <p className="ct-meta">For soft skills, describe a situation and mark the best response. Explain why in a line.</p>
      {editing === 'new' && (
        <CheckForm
          busy={busy}
          onCancel={() => setEditing(null)}
          onSave={async (q) => {
            if (await onAddQuestion(q)) setEditing(null);
          }}
        />
      )}
      <ol className="ct-questions">
        {lesson.questions.map((q, i) =>
          editing === q.id ? (
            <li key={q.id}>
              <CheckForm
                initial={q}
                busy={busy}
                onCancel={() => setEditing(null)}
                onSave={async (next) => {
                  if (await onUpdateQuestion(q.id, next)) setEditing(null);
                }}
              />
            </li>
          ) : (
            <li key={q.id} className="ct-q">
              <div className="ct-q-head">
                <span className="ct-q-no">{i + 1}</span>
                <span className="ct-q-actions">
                  <button className="btn btn-secondary btn-sm" disabled={busy} onClick={() => setEditing(q.id)}>
                    Edit
                  </button>
                  <button className="btn btn-secondary btn-sm" disabled={busy} onClick={() => onDeleteQuestion(q.id)}>
                    Remove
                  </button>
                </span>
              </div>
              <p className="ct-q-stem">{q.stem}</p>
              <ol className="ct-q-options">
                {q.options.map((o, k) => (
                  <li key={k} className={k === q.answerIndex ? 'is-right' : ''}>
                    {String.fromCharCode(65 + k)}. {o}
                    {k === q.answerIndex && <small> ✓ best answer</small>}
                  </li>
                ))}
              </ol>
              {q.explanation && <p className="ct-meta">{q.explanation}</p>}
            </li>
          ),
        )}
      </ol>

      <div className="cl-remove">
        <button className="btn btn-secondary btn-sm" disabled={busy} onClick={onDeleteLesson}>
          Remove this lesson
        </button>
      </div>
    </div>
  );
}

function CheckForm({
  initial,
  busy,
  onSave,
  onCancel,
}: {
  initial?: LearnQuestion;
  busy: boolean;
  onSave: (q: LearnQuestionInput) => void;
  onCancel: () => void;
}) {
  const [stem, setStem] = useState(initial?.stem ?? '');
  const [options, setOptions] = useState<string[]>(initial?.options ?? ['', '', '']);
  const [answerIndex, setAnswerIndex] = useState(initial?.answerIndex ?? 0);
  const [explanation, setExplanation] = useState(initial?.explanation ?? '');

  return (
    <form
      className="ct-form ct-qform"
      onSubmit={(e) => {
        e.preventDefault();
        const kept = options.map((o) => o.trim());
        onSave({ stem: stem.trim(), options: kept, answerIndex, explanation: explanation.trim() || null });
      }}
    >
      <label className="ct-field">
        <span>Question or situation</span>
        <textarea className="ct-input" rows={3} value={stem} onChange={(e) => setStem(e.target.value)} required minLength={3} maxLength={2000} />
      </label>
      <fieldset className="ct-fieldset">
        <legend className="ct-meta">Choices: tick the best one</legend>
        {options.map((o, k) => (
          <div key={k} className="ct-row">
            <input
              type="radio"
              name="best"
              aria-label={`Choice ${String.fromCharCode(65 + k)} is the best answer`}
              checked={answerIndex === k}
              onChange={() => setAnswerIndex(k)}
            />
            <input
              className="ct-input ct-grow"
              value={o}
              required
              maxLength={300}
              placeholder={`Choice ${String.fromCharCode(65 + k)}`}
              onChange={(e) => setOptions(options.map((x, i) => (i === k ? e.target.value : x)))}
            />
            {options.length > 2 && (
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => {
                  setOptions(options.filter((_, i) => i !== k));
                  setAnswerIndex((a) => (a === k ? 0 : a > k ? a - 1 : a));
                }}
              >
                Remove
              </button>
            )}
          </div>
        ))}
        {options.length < 6 && (
          <div>
            <button type="button" className="btn btn-secondary btn-sm" onClick={() => setOptions([...options, ''])}>
              Add a choice
            </button>
          </div>
        )}
      </fieldset>
      <label className="ct-field">
        <span>Why it is the best answer (shown after they answer)</span>
        <textarea className="ct-input" rows={2} maxLength={2000} value={explanation} onChange={(e) => setExplanation(e.target.value)} />
      </label>
      <div className="ct-row">
        <button className="btn btn-primary" disabled={busy}>
          Save question
        </button>
        <button type="button" className="btn btn-secondary" onClick={onCancel}>
          Cancel
        </button>
      </div>
    </form>
  );
}
