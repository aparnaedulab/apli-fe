import { useMemo, useRef, useState, type FormEvent } from 'react';
import { ApiError } from '../../../api/client';
import { onboardDataApi } from '../../../api/onboardData';
import { platformApi, type BulkProgrammesResult, type Catalogue, type StudyLevel } from '../../../api/platform';
import type { StepProps } from '../Onboarding';
import { StepFooter } from '../ui';

export const LEVELS: { key: StudyLevel; label: string; years: number }[] = [
  { key: 'DIPLOMA', label: 'Diploma', years: 3 },
  { key: 'UG', label: 'Undergraduate', years: 3 },
  { key: 'PG', label: 'Postgraduate', years: 2 },
  { key: 'PHD', label: 'PhD', years: 4 },
];
const YEARS = [1, 2, 3, 4, 5, 6];

/**
 * The courses the university runs: a list, and one box to add to it.
 *
 * Each course carries its level and how many years it runs. At sign-up a
 * student picks a level and is offered only that level's courses, and the
 * length turns the year they joined into a batch ("2022 - 2026").
 *
 * Typing a course the shared list already has picks that one, so "MBA" is
 * spelt one way everywhere; a new name is added to the shared list first.
 * Level and length belong to the shared course, so a change here shows for
 * every university that runs it. Branches are left alone.
 */
export default function SimpleCoursesStep({ state, catalogue, onSaved, goto, updateCatalogue }: StepProps) {
  const t = state!.tenant;
  const [picked, setPicked] = useState<string[]>(() => state!.programs.map((p) => p.courseId));
  const [text, setText] = useState('');
  const [level, setLevel] = useState<StudyLevel | ''>('');
  const [years, setYears] = useState<number | ''>('');
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [mode, setMode] = useState<'one' | 'excel'>('one');

  const byId = useMemo(() => new Map(catalogue.courses.map((c) => [c.id, c])), [catalogue]);
  const byName = useMemo(() => new Map(catalogue.courses.map((c) => [c.name.toLowerCase(), c])), [catalogue]);
  const suggestions = catalogue.courses.filter((c) => !picked.includes(c.id));
  const known = byName.get(text.trim().toLowerCase());
  const missingLevel = picked.filter((id) => !byId.get(id)?.level).length;

  // Picked but not saved yet: the list here is a draft until Save & continue.
  const savedIds = useMemo(() => new Set(state!.programs.map((p) => p.courseId)), [state]);
  const unsaved = picked.length !== savedIds.size || picked.some((id) => !savedIds.has(id));

  /** What this university runs, by level; those still needing a level first. */
  const chosen = useMemo(
    () =>
      [{ key: '', label: 'Needs a level' }, ...LEVELS.map((l) => ({ key: l.key as string, label: l.label }))]
        .map((g) => ({
          ...g,
          rows: picked
            .map((id) => byId.get(id))
            .filter((c): c is NonNullable<typeof c> => Boolean(c) && (c!.level ?? '') === g.key)
            .sort((a, b) => a.name.localeCompare(b.name)),
        }))
        .filter((g) => g.rows.length),
    [picked, byId],
  );

  /** Changes a course's level or length on the shared list. */
  async function shape(id: string, data: { level?: StudyLevel | null; years?: number | null }) {
    setBusy(id);
    setError(null);
    try {
      await onboardDataApi.updateCourse(id, data);
      updateCatalogue((c) => ({ ...c, courses: c.courses.map((x) => (x.id === id ? { ...x, ...data } : x)) }));
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not change that course.');
    } finally {
      setBusy(null);
    }
  }

  async function add(e: FormEvent) {
    e.preventDefault();
    const name = text.trim();
    if (name.length < 2) return;
    setError(null);
    if (known) {
      if (!picked.includes(known.id)) setPicked((p) => [...p, known.id]);
      // A known course with no level yet takes the one chosen here.
      if (!known.level && level) await shape(known.id, { level, years: years || null });
      setText('');
      return;
    }
    if (!level) {
      setError('Choose the level of the new course.');
      return;
    }
    setBusy('add');
    try {
      const chosenYears = years || LEVELS.find((l) => l.key === level)!.years;
      const { course } = await platformApi.addCourse(name, [], level, chosenYears);
      updateCatalogue((c) =>
        c.courses.some((x) => x.id === course.id) ? c : { ...c, courses: [...c.courses, course] },
      );
      setPicked((p) => (p.includes(course.id) ? p : [...p, course.id]));
      setText('');
      setLevel('');
      setYears('');
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not add that course.');
    } finally {
      setBusy(null);
    }
  }

  async function save(e: FormEvent) {
    e.preventDefault();
    if (!picked.length) {
      setError('Add at least one course.');
      return;
    }
    if (missingLevel) {
      setError('Choose a level for every course, so students can find theirs.');
      return;
    }
    setBusy('save');
    setError(null);
    try {
      const branches = new Map(state!.programs.map((p) => [p.courseId, p.specialisationIds]));
      const next = await platformApi.saveAcademics(t.id, {
        oneOfferDefault: t.oneOfferDefault,
        allowSelfJoin: t.allowSelfJoin,
        programs: picked.map((courseId) => ({ courseId, specialisationIds: branches.get(courseId) ?? [] })),
      });
      onSaved(next, 'interests');
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not save the courses.');
    } finally {
      setBusy(null);
    }
  }

  return (
    <>
      <div className="sc-stack">
        <section className="sc-card sc-add">
          <div className="sc-add-head">
            <h2 className="sc-h">Add courses</h2>
            <div className="sc-seg" role="tablist" aria-label="How to add courses">
              <button type="button" role="tab" aria-selected={mode === 'one'} className={mode === 'one' ? 'is-on' : ''} onClick={() => setMode('one')}>
                One by one
              </button>
              <button type="button" role="tab" aria-selected={mode === 'excel'} className={mode === 'excel' ? 'is-on' : ''} onClick={() => setMode('excel')}>
                Upload Excel
              </button>
            </div>
          </div>
          {mode === 'excel' ? (
            <CourseExcel
              onDone={(courses) => {
                updateCatalogue((c) => ({
                  ...c,
                  courses: [...c.courses.filter((x) => !courses.some((n) => n.id === x.id)), ...courses],
                }));
                setPicked((p) => [...p, ...courses.map((x) => x.id).filter((id) => !p.includes(id))]);
              }}
            />
          ) : (
          <form onSubmit={add} noValidate>
            <div className="sc-row">
              <label className="sc-field is-name">
                <span>Course name</span>
                <input
                  className="input"
                  list="sc-courses"
                  value={text}
                  onChange={(e) => setText(e.target.value)}
                  placeholder="Type a course, e.g. B.Tech, MBA, B.Com"
                />
                <datalist id="sc-courses">
                  {suggestions.map((c) => (
                    <option key={c.id} value={c.name} />
                  ))}
                </datalist>
              </label>
              {/* A course already on the list brings its own level and length. */}
              {!known?.level && (
                <>
                  <label className="sc-field is-level">
                    <span>Level</span>
                    <select
                      className="input"
                      value={level}
                      onChange={(e) => {
                        const l = e.target.value as StudyLevel | '';
                        setLevel(l);
                        if (l && !years) setYears(LEVELS.find((x) => x.key === l)!.years);
                      }}
                    >
                      <option value="">Choose</option>
                      {LEVELS.map((l) => (
                        <option key={l.key} value={l.key}>
                          {l.label}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="sc-field is-years">
                    <span>Years</span>
                    <select className="input" value={years} onChange={(e) => setYears(e.target.value ? Number(e.target.value) : '')}>
                      <option value="">Choose</option>
                      {YEARS.map((y) => (
                        <option key={y} value={y}>
                          {y} {y === 1 ? 'year' : 'years'}
                        </option>
                      ))}
                    </select>
                  </label>
                </>
              )}
              <button type="submit" className="btn btn-primary sc-submit" disabled={busy === 'add' || text.trim().length < 2}>
                {busy === 'add' ? 'Adding…' : 'Add'}
              </button>
            </div>
            <div className="sc-under">
              <span className={known ? 'f-ok' : 'f-hint'}>
                {known
                  ? picked.includes(known.id)
                    ? `${known.name} is already added.`
                    : `${known.name} is on the list already; Add picks it.`
                  : 'A new course is added to the shared list with its level and length, so it is spelt the same everywhere.'}
              </span>
            </div>
          </form>
          )}
        </section>

        <section className="sc-card sc-list">
          <div className="sc-list-head">
            <h2 className="sc-h">{picked.length === 0 ? 'Courses' : `${picked.length} course${picked.length === 1 ? '' : 's'}`}</h2>
            {unsaved && picked.length > 0 && <span className="sc-unsaved">Not saved yet · Save &amp; continue below</span>}
          </div>

          {picked.length === 0 ? (
            <div className="sc-empty">
              <strong>No courses yet</strong>
              <span>Type a course above and press Add.</span>
            </div>
          ) : (
            chosen.map((g) => (
              <div key={g.key || 'none'} className="sc-group">
                <p className={`sc-group-head ${g.key ? '' : 'is-warn'}`}>
                  {g.label} <span>{g.rows.length}</span>
                </p>
                <ul className="sc-tiles">
                  {g.rows.map((c) => (
                    <li key={c.id} className={`sc-tile sc-course ${c.level ? '' : 'is-missing'}`}>
                      <span className="sc-tile-body">
                        <span className="sc-tile-name">{c.name}</span>
                        <span className="sc-course-shape">
                          <select
                            className="sc-mini"
                            value={c.level ?? ''}
                            disabled={busy === c.id}
                            onChange={(e) => {
                              const l = (e.target.value || null) as StudyLevel | null;
                              void shape(c.id, { level: l, ...(l && !c.years ? { years: LEVELS.find((x) => x.key === l)!.years } : {}) });
                            }}
                            aria-label={`Level of ${c.name}`}
                          >
                            <option value="">Choose level</option>
                            {LEVELS.map((l) => (
                              <option key={l.key} value={l.key}>
                                {l.label}
                              </option>
                            ))}
                          </select>
                          <select
                            className="sc-mini is-years"
                            value={c.years ?? ''}
                            disabled={busy === c.id}
                            onChange={(e) => void shape(c.id, { years: e.target.value ? Number(e.target.value) : null })}
                            aria-label={`Years of ${c.name}`}
                          >
                            <option value="">Years</option>
                            {YEARS.map((y) => (
                              <option key={y} value={y}>
                                {y} {y === 1 ? 'year' : 'years'}
                              </option>
                            ))}
                          </select>
                        </span>
                      </span>
                      <span className="sc-tile-tools">
                        <button
                          type="button"
                          className="sc-x"
                          onClick={() => setPicked((p) => p.filter((x) => x !== c.id))}
                          aria-label={`Remove ${c.name}`}
                          title="Remove"
                        >
                          ×
                        </button>
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            ))
          )}
        </section>
      </div>

      <form className="sc-foot-form" onSubmit={save} noValidate>
        <StepFooter
          busy={busy === 'save'}
          error={error}
          onBack={() => goto('colleges')}
          submitLabel="Save & continue"
          note={
            missingLevel
              ? `${missingLevel} course${missingLevel === 1 ? '' : 's'} need${missingLevel === 1 ? 's' : ''} a level`
              : picked.length
                ? `${picked.length} course${picked.length === 1 ? '' : 's'}`
                : null
          }
        />
      </form>
    </>
  );
}

const LEVEL_LABEL: Record<StudyLevel, string> = { DIPLOMA: 'Diploma', UG: 'Undergraduate', PG: 'Postgraduate', PHD: 'PhD' };

/**
 * The university's courses from Excel, the same size as the one-row form:
 * download the template, drop it back, see each row checked, then add. The
 * courses join the list below; the step's Save keeps them.
 */
function CourseExcel({ onDone }: { onDone: (courses: Catalogue['courses']) => void }) {
  const input = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [over, setOver] = useState(false);
  const [busy, setBusy] = useState<'template' | 'read' | 'add' | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [preview, setPreview] = useState<BulkProgrammesResult | null>(null);
  const [done, setDone] = useState<{ added: number; skipped: string[] } | null>(null);

  const message = (err: unknown, fallback: string) => (err instanceof ApiError ? err.message : fallback);

  async function template() {
    setBusy('template');
    setError(null);
    try {
      await platformApi.bulkTemplate('programmes');
    } catch (err) {
      setError(message(err, 'Could not download the template.'));
    } finally {
      setBusy(null);
    }
  }

  async function read(f: File) {
    setFile(f);
    setDone(null);
    setPreview(null);
    setBusy('read');
    setError(null);
    try {
      setPreview(await platformApi.bulkProgrammes(f, true));
    } catch (err) {
      setFile(null);
      setError(message(err, 'Could not read that file.'));
    } finally {
      setBusy(null);
    }
  }

  async function commit() {
    if (!file || !preview) return;
    setBusy('add');
    setError(null);
    try {
      const res = await platformApi.bulkProgrammes(file, false);
      onDone(res.courses ?? []);
      setDone({
        added: res.courses?.length ?? 0,
        skipped: res.rows.flatMap((r) => (r.status === 'invalid' ? [`row ${r.row} (${r.problems.join(' ')})`] : [])),
      });
      setPreview(null);
      setFile(null);
    } catch (err) {
      setError(message(err, 'Could not add those courses.'));
    } finally {
      setBusy(null);
    }
  }

  const s = preview?.summary;
  const ready = s ? s.existing + s.new : 0;

  return (
    <div className="sc-xl">
      {!preview && (
        <div className="sc-xl-row">
          <div className="sc-xl-step">
            <span className="sc-xl-num">1</span>
            <span>
              <strong>Get the template</strong>
              <small>One course per row</small>
            </span>
            <button type="button" className="sc-xl-btn" onClick={() => void template()} disabled={busy !== null}>
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <path d="M12 4v11m0 0-4-4m4 4 4-4M5 19h14" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
              {busy === 'template' ? 'Preparing…' : 'Download template'}
            </button>
          </div>
          <div
            className={`sc-xl-drop ${over ? 'is-over' : ''}`}
            role="button"
            tabIndex={0}
            aria-label="Choose the filled-in template"
            onClick={() => input.current?.click()}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                input.current?.click();
              }
            }}
            onDragOver={(e) => {
              e.preventDefault();
              setOver(true);
            }}
            onDragLeave={() => setOver(false)}
            onDrop={(e) => {
              e.preventDefault();
              setOver(false);
              const f = e.dataTransfer.files?.[0];
              if (f) void read(f);
            }}
          >
            <span className="sc-xl-num">2</span>
            <svg className="sc-xl-icon" viewBox="0 0 24 24" aria-hidden="true">
              <path d="M12 16V5m0 0-4 4m4-4 4 4M5 16v3h14v-3" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
            <span>
              <strong>{busy === 'read' ? 'Reading the file…' : 'Upload the filled template'}</strong>
              <small>Drop the .xlsx here, or click to choose. You check every row before anything is added.</small>
            </span>
            <input
              ref={input}
              type="file"
              hidden
              accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
              onChange={(e) => {
                const f = e.target.files?.[0];
                e.target.value = '';
                if (f) void read(f);
              }}
            />
          </div>
        </div>
      )}

      {preview && s && (
        <div className="sc-xl-preview">
          <p className="sc-xl-counts">
            <strong>{file?.name}</strong>
            {s.existing > 0 && <span className="pill pill-pass">{s.existing} on the platform</span>}
            {s.new > 0 && <span className="pill pill-idle">{s.new} new</span>}
            {s.invalid > 0 && <span className="pill pill-stop">{s.invalid} with a problem</span>}
          </p>
          <div className="sc-xl-table">
            <table>
              <thead>
                <tr>
                  <th>Row</th>
                  <th>Course</th>
                  <th>Check</th>
                </tr>
              </thead>
              <tbody>
                {preview.rows.map((r) => (
                  <tr key={r.row} className={r.status === 'invalid' ? 'is-bad' : ''}>
                    <td>{r.row}</td>
                    <td>{r.course || <span className="muted">(no name)</span>}</td>
                    <td>
                      {r.status === 'invalid' ? (
                        r.problems.join(' ')
                      ) : (
                        <span className="sc-ok-text">
                          ✓ {r.status === 'new' ? 'New course' : 'On the platform'}
                          {r.level ? ` · ${LEVEL_LABEL[r.level]}` : ' · level to choose'}
                          {r.years ? ` · ${r.years} years` : ''}
                        </span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="sc-xl-foot">
            <span className="f-hint">
              {s.invalid > 0 ? 'Rows with a problem are skipped. Fix them and upload just those rows again.' : 'The courses join the list below.'}
            </span>
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={() => {
                setFile(null);
                setPreview(null);
                setError(null);
              }}
              disabled={busy !== null}
            >
              Choose another file
            </button>
            <button type="button" className="btn btn-primary btn-sm" onClick={() => void commit()} disabled={busy !== null || ready === 0}>
              {busy === 'add' ? 'Adding…' : ready === 0 ? 'No rows ready' : `Add ${ready} course${ready === 1 ? '' : 's'}`}
            </button>
          </div>
        </div>
      )}

      {done && (
        <div className="sc-xl-done">
          <span className="f-ok">
            ✓ {done.added} course{done.added === 1 ? '' : 's'} added to the list below. Save &amp; continue keeps them.
          </span>
          {done.skipped.length > 0 && (
            <span className="f-error">
              Skipped {done.skipped.length}: {done.skipped.slice(0, 4).join('; ')}
              {done.skipped.length > 4 && ` and ${done.skipped.length - 4} more`}.
            </span>
          )}
        </div>
      )}

      {error && <p className="f-error sc-xl-error">{error}</p>}
    </div>
  );
}
