import { useMemo, useRef, useState, type FormEvent, type KeyboardEvent } from 'react';
import { ApiError } from '../../../api/client';
import { platformApi, type BulkCollegesResult, type CollegeForm, type CollegeRow, type OnboardingState } from '../../../api/platform';
import type { StepProps } from '../Onboarding';
import { StepFooter, fieldErrors } from '../ui';

/** "Pune Institute of Computer Technology" -> "PICT". */
function suggestCode(name: string): string {
  const words = name.split(/\s+/).filter((w) => /^[A-Za-z]/.test(w) && !/^(of|and|the|for|&)$/i.test(w));
  return words.map((w) => w[0]!.toUpperCase()).join('').slice(0, 8);
}

/** What a college code may hold, as the server checks it. */
const cleanCode = (v: string) => v.toUpperCase().replace(/[^A-Z0-9.-]/g, '');
const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

/** SCOE taken? SCOE2, SCOE3… - the first one this list does not use. */
function freeCode(code: string, taken: Set<string>): string {
  for (let i = 2; i < 100; i += 1) if (!taken.has(`${code}${i}`)) return `${code}${i}`;
  return code;
}

/** A new college: only what it needs to exist; the rest stays empty. */
function newCollege(name: string, code: string, city: string, state: string): CollegeForm {
  return {
    name,
    code,
    city,
    state,
    collegeTypeId: '',
    affiliation: 'THIS_UNIVERSITY',
    affiliationName: '',
    address: '',
    pincode: '',
    naacGrade: '',
    isVerified: false,
    officerName: '',
    officerEmail: '',
  };
}

/**
 * An existing college with a new name, code or city. Everything else it has
 * is sent back as it is, and no officer is named, so saving never invites
 * anyone or changes who already runs it.
 */
function editedCollege(c: CollegeRow, tenantName: string, name: string, code: string, city: string): CollegeForm {
  return {
    name,
    code,
    city,
    state: c.state,
    collegeTypeId: c.collegeTypeId ?? '',
    affiliation: !c.affiliation ? 'AUTONOMOUS' : c.affiliation === tenantName ? 'THIS_UNIVERSITY' : 'OTHER',
    affiliationName: c.affiliation && c.affiliation !== tenantName ? c.affiliation : '',
    address: c.address ?? '',
    pincode: c.pincode ?? '',
    naacGrade: c.naacGrade ?? '',
    isVerified: c.isVerified,
    officerName: '',
    officerEmail: '',
  };
}

const message = (err: unknown, fallback: string) => (err instanceof ApiError ? err.message : fallback);

/**
 * The university's colleges.
 *
 * Two ways in, side by side: type one at a time, or upload the Excel
 * template for many (checked row by row before anything is saved). Below,
 * the list - searchable once it grows, each row editable in place, and an
 * empty college removable.
 */
export default function SimpleCollegesStep({ state, onSaved, goto }: StepProps) {
  const t = state!.tenant;
  const colleges = state!.colleges;
  const uniState = t.state ?? '';

  const [mode, setMode] = useState<'one' | 'excel'>('one');
  const [name, setName] = useState('');
  const [code, setCode] = useState('');
  const [codeTouched, setCodeTouched] = useState(false);
  const [city, setCity] = useState(t.city ?? '');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [added, setAdded] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [place, setPlace] = useState<string | null>(null);
  // Colleges added while this page is open, shown first and marked new.
  const [fresh, setFresh] = useState<Set<string>>(() => new Set());
  const [editing, setEditing] = useState<{ id: string; name: string; code: string; city: string } | null>(null);
  const [editError, setEditError] = useState<string | null>(null);

  const codes = useMemo(() => new Set(colleges.map((c) => c.code.toUpperCase())), [colleges]);

  // Caught while typing, not after pressing Add.
  const nameTwin = name.trim() ? colleges.find((c) => same(c.name, name)) : undefined;
  const codeTwin = code ? colleges.find((c) => c.code.toUpperCase() === code) : undefined;
  const blocked = !uniState || !name.trim() || !code || !city.trim() || Boolean(nameTwin || codeTwin);

  // Cities, biggest first, for the filter chips.
  const cities = useMemo(() => {
    const count = new Map<string, number>();
    for (const c of colleges) count.set(c.city.trim(), (count.get(c.city.trim()) ?? 0) + 1);
    return [...count.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
  }, [colleges]);

  // What the list shows: the search and the city chip, then grouped by city -
  // new ones first in their group, the rest by name.
  const groups = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = colleges.filter(
      (c) => (!place || c.city.trim() === place) && (!q || `${c.name} ${c.code} ${c.city}`.toLowerCase().includes(q)),
    );
    const byCity = new Map<string, CollegeRow[]>();
    for (const c of list) byCity.set(c.city.trim(), [...(byCity.get(c.city.trim()) ?? []), c]);
    return [...byCity.entries()]
      .sort((a, b) => b[1].length - a[1].length || a[0].localeCompare(b[0]))
      .map(([city, rows]) => ({
        city,
        rows: rows.sort((a, b) => Number(fresh.has(b.id)) - Number(fresh.has(a.id)) || a.name.localeCompare(b.name)),
      }));
  }, [colleges, query, place, fresh]);
  const matching = groups.reduce((n, g) => n + g.rows.length, 0);

  /** Saves, and marks whatever college is new in the result. */
  function take(next: Parameters<typeof onSaved>[0]) {
    const before = new Set(colleges.map((c) => c.id));
    const born = next.colleges.filter((c) => !before.has(c.id)).map((c) => c.id);
    if (born.length) setFresh((f) => new Set([...f, ...born]));
    onSaved(next);
  }

  async function add(e: FormEvent) {
    e.preventDefault();
    if (blocked) return;
    setBusy(true);
    setErrors({});
    setError(null);
    try {
      take(await platformApi.createCollege(t.id, newCollege(name.trim(), code, city.trim(), uniState)));
      setAdded(name.trim());
      setName('');
      setCode('');
      setCodeTouched(false);
    } catch (err) {
      const f = fieldErrors(err);
      setErrors(f);
      if (!Object.keys(f).length) setError(message(err, 'Could not add the college.'));
    } finally {
      setBusy(false);
    }
  }

  async function remove(c: CollegeRow) {
    setError(null);
    setAdded(null);
    try {
      onSaved(await platformApi.deleteCollege(t.id, c.id));
    } catch (err) {
      setError(message(err, `Could not remove ${c.name}.`));
    }
  }

  async function saveEdit() {
    if (!editing) return;
    const c = colleges.find((x) => x.id === editing.id);
    if (!c) return setEditing(null);
    const n = editing.name.trim();
    const k = cleanCode(editing.code);
    const p = editing.city.trim();
    if (!n || !k || !p) return setEditError('Name, code and city are all needed.');
    if (colleges.some((x) => x.id !== c.id && x.code.toUpperCase() === k)) return setEditError(`${k} is already used here.`);
    if (n === c.name && k === c.code && p === c.city) return setEditing(null);
    setEditError(null);
    try {
      onSaved(await platformApi.updateCollege(t.id, c.id, editedCollege(c, t.name, n, k, p)));
      setEditing(null);
    } catch (err) {
      setEditError(message(err, 'Could not save the change.'));
    }
  }

  function editKeys(e: KeyboardEvent) {
    if (e.key === 'Enter') {
      e.preventDefault();
      void saveEdit();
    } else if (e.key === 'Escape') {
      setEditing(null);
      setEditError(null);
    }
  }

  function next(e: FormEvent) {
    e.preventDefault();
    if (colleges.length === 0) {
      setError('Add at least one college.');
      return;
    }
    goto('academics');
  }

  const fieldError = errors.name || errors.code || errors.city || errors.state;

  return (
    <>
      <div className="sc-stack">
        <section className="sc-card sc-add">
          <div className="sc-add-head">
            <h2 className="sc-h">Add colleges</h2>
            <div className="sc-seg" role="tablist" aria-label="How to add colleges">
              <button type="button" role="tab" aria-selected={mode === 'one'} className={mode === 'one' ? 'is-on' : ''} onClick={() => setMode('one')}>
                One by one
              </button>
              <button type="button" role="tab" aria-selected={mode === 'excel'} className={mode === 'excel' ? 'is-on' : ''} onClick={() => setMode('excel')}>
                Upload Excel
              </button>
            </div>
          </div>

          {mode === 'one' ? (
            <form onSubmit={add} noValidate>
              <div className="sc-row">
                <label className="sc-field is-name">
                  <span>College name</span>
                  <input
                    className="input"
                    value={name}
                    placeholder="e.g. Demo College of Engineering"
                    onChange={(e) => {
                      setName(e.target.value);
                      setAdded(null);
                      if (!codeTouched) setCode(cleanCode(suggestCode(e.target.value)));
                    }}
                  />
                </label>
                <label className="sc-field is-code">
                  <span>Code</span>
                  <input
                    className="input sc-mono"
                    value={code}
                    placeholder="DCOE"
                    onChange={(e) => {
                      setCodeTouched(true);
                      setCode(cleanCode(e.target.value));
                    }}
                  />
                </label>
                <label className="sc-field is-city">
                  <span>City</span>
                  <input className="input" value={city} placeholder="City" onChange={(e) => setCity(e.target.value)} />
                </label>
                <button type="submit" className="btn btn-primary sc-submit" disabled={busy || blocked}>
                  {busy ? 'Adding…' : 'Add'}
                </button>
              </div>

              <div className="sc-under" aria-live="polite">
                {!uniState ? (
                  <span className="f-error">Add the university’s state in step 1 first.</span>
                ) : nameTwin ? (
                  <span className="f-error">
                    {nameTwin.name} is already in the list ({nameTwin.code}).
                  </span>
                ) : codeTwin ? (
                  <span className="f-error">
                    {code} is already used by {codeTwin.name}.{' '}
                    <button
                      type="button"
                      className="linkish"
                      onClick={() => {
                        setCodeTouched(true);
                        setCode(freeCode(code, codes));
                      }}
                    >
                      Use {freeCode(code, codes)}
                    </button>
                  </span>
                ) : fieldError ? (
                  <span className="f-error">{fieldError}</span>
                ) : added ? (
                  <span className="f-ok">✓ {added} added. Next one?</span>
                ) : (
                  <span className="f-hint">The code is suggested from the name; use the university’s own college code if it has one.</span>
                )}
              </div>
            </form>
          ) : (
            <ExcelBox tenantId={t.id} onDone={take} />
          )}
        </section>

        <section className="sc-card sc-list">
          <div className="sc-list-head">
            <h2 className="sc-h">
              {colleges.length === 0
                ? 'Colleges'
                : matching === colleges.length
                  ? `${colleges.length} college${colleges.length === 1 ? '' : 's'}`
                  : `${matching} of ${colleges.length} colleges`}
            </h2>
            {colleges.length > 6 && (
              <input
                className="input sc-search"
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search name, code or city"
                aria-label="Search colleges"
              />
            )}
          </div>

          {cities.length > 1 && (
            <div className="sc-chips-row" role="group" aria-label="Filter by city">
              <button type="button" className={`sc-chip ${place === null ? 'is-on' : ''}`} onClick={() => setPlace(null)}>
                All <b>{colleges.length}</b>
              </button>
              {cities.map(([c, n]) => (
                <button key={c} type="button" className={`sc-chip ${place === c ? 'is-on' : ''}`} onClick={() => setPlace(place === c ? null : c)}>
                  {c} <b>{n}</b>
                </button>
              ))}
            </div>
          )}

          {colleges.length === 0 ? (
            <div className="sc-empty">
              <strong>No colleges yet</strong>
              <span>Add the first one above, or choose Upload Excel to add them all at once.</span>
            </div>
          ) : matching === 0 ? (
            <div className="sc-empty">
              <strong>Nothing matches</strong>
              <button
                type="button"
                className="linkish"
                onClick={() => {
                  setQuery('');
                  setPlace(null);
                }}
              >
                Clear the search
              </button>
            </div>
          ) : (
            groups.map((g) => (
              <div key={g.city} className="sc-group">
                {(groups.length > 1 || cities.length > 1) && (
                  <p className="sc-group-head">
                    {g.city} <span>{g.rows.length}</span>
                  </p>
                )}
                <ul className="sc-tiles">
                  {g.rows.map((c) =>
                    editing?.id === c.id ? (
                      <li key={c.id} className="sc-tile is-editing">
                        <div className="sc-edit-grid" onKeyDown={editKeys}>
                          <input
                            className="input"
                            value={editing.name}
                            onChange={(e) => setEditing({ ...editing, name: e.target.value })}
                            aria-label="College name"
                            autoFocus
                          />
                          <div className="sc-pair">
                            <input
                              className="input sc-mono"
                              value={editing.code}
                              onChange={(e) => setEditing({ ...editing, code: cleanCode(e.target.value) })}
                              aria-label="Short code"
                            />
                            <input
                              className="input"
                              value={editing.city}
                              onChange={(e) => setEditing({ ...editing, city: e.target.value })}
                              aria-label="City"
                            />
                          </div>
                          {editError && <p className="f-error sc-edit-error">{editError}</p>}
                          <div className="sc-edit-actions">
                            <button
                              type="button"
                              className="btn btn-ghost btn-sm"
                              onClick={() => {
                                setEditing(null);
                                setEditError(null);
                              }}
                            >
                              Cancel
                            </button>
                            <button type="button" className="btn btn-primary btn-sm" onClick={() => void saveEdit()}>
                              Save
                            </button>
                          </div>
                        </div>
                      </li>
                    ) : (
                      <li key={c.id} className={`sc-tile ${fresh.has(c.id) ? 'is-new' : ''}`}>
                        <span className="sc-badge">{c.code}</span>
                        <span className="sc-tile-body">
                          <span className="sc-tile-name" title={c.name}>
                            {c.name}
                            {fresh.has(c.id) && <span className="sc-new">New</span>}
                          </span>
                          <span className="sc-tile-meta">
                            <span>{c.city}</span>
                            {c.officer ? (
                              <span className={`sc-dot ${c.officer.status === 'active' ? 'is-ok' : 'is-wait'}`}>
                                {c.officer.status === 'active' ? 'Officer signed in' : 'Officer invited'}
                              </span>
                            ) : (
                              <span className="sc-dot is-none">No officer yet</span>
                            )}
                            {c.students > 0 && <span>{c.students} students</span>}
                          </span>
                        </span>
                        <span className="sc-tile-tools">
                          <button
                            type="button"
                            className="sc-pen"
                            onClick={() => {
                              setEditError(null);
                              setEditing({ id: c.id, name: c.name, code: c.code, city: c.city });
                            }}
                            aria-label={`Edit ${c.name}`}
                            title="Edit"
                          >
                            ✎
                          </button>
                          {c.students === 0 && c.batches === 0 && (
                            <button type="button" className="sc-x" onClick={() => void remove(c)} aria-label={`Remove ${c.name}`} title="Remove">
                              ×
                            </button>
                          )}
                        </span>
                      </li>
                    ),
                  )}
                </ul>
              </div>
            ))
          )}
        </section>
      </div>

      {/* No box of its own, so the footer sticks to the bottom of the whole step, not of this form. */}
      <form className="sc-foot-form" onSubmit={next} noValidate>
        <StepFooter
          busy={false}
          error={error}
          onBack={() => goto('identity')}
          submitLabel="Save & continue"
          note={colleges.length ? `${colleges.length} college${colleges.length === 1 ? '' : 's'}` : null}
        />
      </form>
    </>
  );
}

/**
 * Colleges from Excel, kept to the size of the form it replaces: download
 * the template, drop it back, see every row checked, then add. The preview
 * scrolls inside its own box rather than taking over the page.
 */
function ExcelBox({ tenantId, onDone }: { tenantId: string; onDone: (state: OnboardingState) => void }) {
  const input = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [over, setOver] = useState(false);
  const [busy, setBusy] = useState<'template' | 'read' | 'add' | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [preview, setPreview] = useState<BulkCollegesResult | null>(null);
  const [result, setResult] = useState<BulkCollegesResult | null>(null);

  async function template() {
    setBusy('template');
    setError(null);
    try {
      await platformApi.bulkTemplate('colleges');
    } catch (err) {
      setError(message(err, 'Could not download the template.'));
    } finally {
      setBusy(null);
    }
  }

  async function read(f: File) {
    setFile(f);
    setResult(null);
    setPreview(null);
    setBusy('read');
    setError(null);
    try {
      setPreview(await platformApi.bulkColleges(tenantId, f, true));
    } catch (err) {
      setFile(null);
      setError(message(err, 'Could not read that file.'));
    } finally {
      setBusy(null);
    }
  }

  async function commit() {
    if (!file) return;
    setBusy('add');
    setError(null);
    try {
      const res = await platformApi.bulkColleges(tenantId, file, false);
      setResult(res);
      setPreview(null);
      setFile(null);
      onDone(res.state ?? (await platformApi.state(tenantId)));
    } catch (err) {
      setError(message(err, 'Could not add those colleges.'));
    } finally {
      setBusy(null);
    }
  }

  function reset() {
    setFile(null);
    setPreview(null);
    setResult(null);
    setError(null);
  }

  const s = preview?.summary;

  return (
    <div className="sc-xl">
      {!preview && (
        <div className="sc-xl-row">
          <div className="sc-xl-step">
            <span className="sc-xl-num">1</span>
            <span>
              <strong>Get the template</strong>
              <small>One college per row</small>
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
              <small>Drop the .xlsx here, or click to choose. You check every row before anything is saved.</small>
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
            <span className="pill pill-pass">{s.valid} ready</span>
            {s.invalid > 0 && <span className="pill pill-stop">{s.invalid} with a problem</span>}
            {s.officers > 0 && <span className="pill pill-hold">{s.officers} officers will be emailed</span>}
          </p>
          <div className="sc-xl-table">
            <table>
              <thead>
                <tr>
                  <th>Row</th>
                  <th>College</th>
                  <th>Code</th>
                  <th>Check</th>
                </tr>
              </thead>
              <tbody>
                {preview.rows.map((r) => (
                  <tr key={r.row} className={r.status === 'valid' ? '' : 'is-bad'}>
                    <td>{r.row}</td>
                    <td>{r.name || <span className="muted">(no name)</span>}</td>
                    <td className="sc-mono">{r.code}</td>
                    <td>
                      {r.status === 'valid' ? (
                        <span className="sc-ok-text">
                          ✓ {r.city}
                          {r.officerEmail && ` · invites ${r.officerEmail}`}
                        </span>
                      ) : (
                        r.problems.join(' ')
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="sc-xl-foot">
            <span className="f-hint">
              {s.invalid > 0 ? 'Rows with a problem are skipped. Fix them and upload just those rows again.' : 'Nothing is saved until you add.'}
            </span>
            <button type="button" className="btn btn-ghost btn-sm" onClick={reset} disabled={busy !== null}>
              Choose another file
            </button>
            <button type="button" className="btn btn-primary btn-sm" onClick={() => void commit()} disabled={busy !== null || s.valid === 0}>
              {busy === 'add' ? 'Adding…' : s.valid === 0 ? 'No rows ready' : `Add ${s.valid} college${s.valid === 1 ? '' : 's'}`}
            </button>
          </div>
        </div>
      )}

      {result && (
        <div className="sc-xl-done">
          <span className="f-ok">
            ✓ Added {result.added?.length ?? 0} college{(result.added?.length ?? 0) === 1 ? '' : 's'}.
          </span>
          {result.skipped && result.skipped.length > 0 && (
            <span className="f-error">
              Skipped {result.skipped.length}:{' '}
              {result.skipped
                .slice(0, 4)
                .map((k) => `row ${k.row} (${k.problems.join(' ')})`)
                .join('; ')}
              {result.skipped.length > 4 && ` and ${result.skipped.length - 4} more`}.
            </span>
          )}
        </div>
      )}

      {error && <p className="f-error sc-xl-error">{error}</p>}
    </div>
  );
}
