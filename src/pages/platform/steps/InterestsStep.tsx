import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent, type KeyboardEvent } from 'react';
import { ApiError } from '../../../api/client';
import { onboardDataApi, type InterestEntry } from '../../../api/onboardData';
import { platformApi, type BulkInterestsResult } from '../../../api/platform';
import type { StepProps } from '../Onboarding';
import { StepFooter } from '../ui';

const message = (e: unknown, fallback: string) => (e instanceof ApiError ? e.message : fallback);
const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

/**
 * The fields of work students say they want to try at sign-up.
 *
 * It is one list for the whole platform - the same one on Onboard data - so
 * a change here shows for every university's students. Laid out like the
 * colleges and courses steps: add one by one or from Excel on top, the list
 * below.
 */
export default function InterestsStep({ state, onSaved, goto }: StepProps) {
  const t = state!.tenant;
  const [list, setList] = useState<InterestEntry[] | null>(null);
  const [mode, setMode] = useState<'one' | 'excel'>('one');
  const [text, setText] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [added, setAdded] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [editing, setEditing] = useState<{ id: string; value: string } | null>(null);
  // Added while this page is open: shown first and marked new.
  const [fresh, setFresh] = useState<Set<string>>(() => new Set());

  const load = useCallback(async () => {
    try {
      const next = await onboardDataApi.interests();
      setList((before) => {
        if (before) {
          const had = new Set(before.filter((i) => i.isActive).map((i) => i.id));
          const born = next.filter((i) => i.isActive && !had.has(i.id)).map((i) => i.id);
          if (born.length) setFresh((f) => new Set([...f, ...born]));
        }
        return next;
      });
    } catch (e) {
      setError(message(e, 'Could not load the interests.'));
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const shown = useMemo(() => (list ?? []).filter((i) => i.isActive), [list]);
  const twin = text.trim() ? shown.find((i) => same(i.value, text)) : undefined;

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return shown
      .filter((i) => !q || i.value.toLowerCase().includes(q))
      .sort((a, b) => Number(fresh.has(b.id)) - Number(fresh.has(a.id)) || a.value.localeCompare(b.value));
  }, [shown, query, fresh]);

  async function add(e: FormEvent) {
    e.preventDefault();
    const name = text.trim();
    if (name.length < 2 || twin) return;
    setBusy('add');
    setError(null);
    try {
      await onboardDataApi.addInterest(name);
      setText('');
      setAdded(name);
      await load();
    } catch (err) {
      setError(message(err, 'Could not add that interest.'));
    } finally {
      setBusy(null);
    }
  }

  // One a student already picked is hidden, so their answer still reads right.
  async function remove(i: InterestEntry) {
    setBusy(i.id);
    setError(null);
    setAdded(null);
    try {
      if (i.inUse > 0) await onboardDataApi.setInterestActive(i.id, false);
      else await onboardDataApi.removeInterest(i.id);
      await load();
    } catch (err) {
      setError(message(err, 'Could not remove that interest.'));
    } finally {
      setBusy(null);
    }
  }

  // A rename carries over to the students who already picked it.
  async function rename() {
    if (!editing) return;
    const value = editing.value.trim();
    const was = list?.find((i) => i.id === editing.id);
    if (!was || value === was.value) return setEditing(null);
    if (value.length < 2) return setError('Type at least two letters.');
    setBusy(editing.id);
    setError(null);
    try {
      await onboardDataApi.renameInterest(editing.id, value);
      setEditing(null);
      await load();
    } catch (err) {
      setError(message(err, 'Could not rename that interest.'));
    } finally {
      setBusy(null);
    }
  }

  function editKeys(e: KeyboardEvent) {
    if (e.key === 'Enter') {
      e.preventDefault();
      void rename();
    } else if (e.key === 'Escape') {
      setEditing(null);
    }
  }

  async function save(e: FormEvent) {
    e.preventDefault();
    setBusy('save');
    setError(null);
    try {
      onSaved(await platformApi.completeStep(t.id, 'interests'), 'features');
    } catch (err) {
      setError(message(err, 'Could not save this step.'));
    } finally {
      setBusy(null);
    }
  }

  return (
    <>
      <div className="sc-stack">
        <section className="sc-card sc-add">
          <div className="sc-add-head">
            <h2 className="sc-h">Add skills &amp; interests</h2>
            <div className="sc-seg" role="tablist" aria-label="How to add interests">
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
                  <span>Skill or interest</span>
                  <input
                    className="input"
                    value={text}
                    onChange={(e) => {
                      setText(e.target.value);
                      setAdded(null);
                    }}
                    placeholder="e.g. Marketing, Data Analytics, Law"
                  />
                </label>
                <button type="submit" className="btn btn-primary sc-submit" disabled={busy === 'add' || text.trim().length < 2 || Boolean(twin)}>
                  {busy === 'add' ? 'Adding…' : 'Add'}
                </button>
              </div>
              <div className="sc-under" aria-live="polite">
                {twin ? (
                  <span className="f-error">{twin.value} is already on the list.</span>
                ) : added ? (
                  <span className="f-ok">✓ {added} added. Next one?</span>
                ) : (
                  <span className="f-hint">Students pick up to three of these when they sign up. One list for every university.</span>
                )}
              </div>
            </form>
          ) : (
            <InterestExcel onDone={() => void load()} />
          )}
        </section>

        <section className="sc-card sc-list">
          <div className="sc-list-head">
            <h2 className="sc-h">
              {!list
                ? 'Skills & interests'
                : visible.length === shown.length
                  ? `${shown.length} skill${shown.length === 1 ? '' : 's'} & interests`
                  : `${visible.length} of ${shown.length}`}
            </h2>
            {shown.length > 12 && (
              <input
                className="input sc-search"
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search"
                aria-label="Search skills and interests"
              />
            )}
          </div>

          {!list && !error ? (
            <div className="sc-empty">
              <span>Loading…</span>
            </div>
          ) : shown.length === 0 ? (
            <div className="sc-empty">
              <strong>None yet</strong>
              <span>Add the first one above. With none, students are not asked at sign-up.</span>
            </div>
          ) : visible.length === 0 ? (
            <div className="sc-empty">
              <strong>Nothing matches</strong>
              <button type="button" className="linkish" onClick={() => setQuery('')}>
                Clear the search
              </button>
            </div>
          ) : (
            <ul className="sc-tiles sc-tiles-sm">
              {visible.map((i) =>
                editing?.id === i.id ? (
                  <li key={i.id} className="sc-tile is-editing">
                    <div className="sc-edit-grid" onKeyDown={editKeys}>
                      <input
                        className="input"
                        autoFocus
                        value={editing.value}
                        onChange={(e) => setEditing({ id: i.id, value: e.target.value })}
                        aria-label={`New name for ${i.value}`}
                      />
                      <div className="sc-edit-actions">
                        <button type="button" className="btn btn-ghost btn-sm" onClick={() => setEditing(null)}>
                          Cancel
                        </button>
                        <button type="button" className="btn btn-primary btn-sm" disabled={busy === i.id} onClick={() => void rename()}>
                          Save
                        </button>
                      </div>
                    </div>
                  </li>
                ) : (
                  <li key={i.id} className={`sc-tile ${fresh.has(i.id) ? 'is-new' : ''}`}>
                    <span className="sc-tile-body">
                      <span className="sc-tile-name">
                        {i.value}
                        {fresh.has(i.id) && <span className="sc-new">New</span>}
                      </span>
                      <span className="sc-tile-meta">
                        {i.inUse > 0 ? `Picked by ${i.inUse} student${i.inUse === 1 ? '' : 's'}` : 'Not picked yet'}
                      </span>
                    </span>
                    <span className="sc-tile-tools">
                      <button
                        type="button"
                        className="sc-pen"
                        disabled={busy !== null}
                        onClick={() => {
                          setError(null);
                          setEditing({ id: i.id, value: i.value });
                        }}
                        aria-label={`Edit ${i.value}`}
                        title="Rename"
                      >
                        ✎
                      </button>
                      <button
                        type="button"
                        className="sc-x"
                        disabled={busy === i.id}
                        onClick={() => void remove(i)}
                        aria-label={`Remove ${i.value}`}
                        title={i.inUse > 0 ? `${i.inUse} picked it - it will be hidden, not deleted` : 'Remove'}
                      >
                        ×
                      </button>
                    </span>
                  </li>
                ),
              )}
            </ul>
          )}
        </section>
      </div>

      <form className="sc-foot-form" onSubmit={save} noValidate>
        <StepFooter
          busy={busy === 'save'}
          error={error}
          onBack={() => goto('academics')}
          submitLabel="Save & continue"
          note={shown.length ? `${shown.length} skill${shown.length === 1 ? '' : 's'} & interests` : null}
        />
      </form>
    </>
  );
}

/**
 * Skills and interests from Excel, the same size as the one-row form:
 * download the template, drop it back, see each row checked, then add.
 */
function InterestExcel({ onDone }: { onDone: () => void }) {
  const input = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [over, setOver] = useState(false);
  const [busy, setBusy] = useState<'template' | 'read' | 'add' | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [preview, setPreview] = useState<BulkInterestsResult | null>(null);
  const [done, setDone] = useState<{ added: number; skipped: string[] } | null>(null);

  async function template() {
    setBusy('template');
    setError(null);
    try {
      await platformApi.bulkTemplate('interests');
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
      setPreview(await platformApi.bulkInterests(f, true));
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
      const res = await platformApi.bulkInterests(file, false);
      setDone({
        added: res.added ?? 0,
        skipped: res.rows.flatMap((r) => (r.status === 'invalid' ? [`row ${r.row} (${r.problems.join(' ')})`] : [])),
      });
      setPreview(null);
      setFile(null);
      onDone();
    } catch (err) {
      setError(message(err, 'Could not add those.'));
    } finally {
      setBusy(null);
    }
  }

  const s = preview?.summary;
  const ready = s ? s.new + s.revive : 0;

  return (
    <div className="sc-xl">
      {!preview && (
        <div className="sc-xl-row">
          <div className="sc-xl-step">
            <span className="sc-xl-num">1</span>
            <span>
              <strong>Get the template</strong>
              <small>One per row</small>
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
            {s.new > 0 && <span className="pill pill-pass">{s.new} new</span>}
            {s.revive > 0 && <span className="pill pill-idle">{s.revive} brought back</span>}
            {s.exists > 0 && <span className="pill pill-hold">{s.exists} already on the list</span>}
            {s.invalid > 0 && <span className="pill pill-stop">{s.invalid} with a problem</span>}
          </p>
          <div className="sc-xl-table">
            <table>
              <thead>
                <tr>
                  <th>Row</th>
                  <th>Skill or interest</th>
                  <th>Check</th>
                </tr>
              </thead>
              <tbody>
                {preview.rows.map((r) => (
                  <tr key={r.row} className={r.status === 'invalid' ? 'is-bad' : ''}>
                    <td>{r.row}</td>
                    <td>{r.value || <span className="muted">(blank)</span>}</td>
                    <td>
                      {r.status === 'invalid' ? (
                        r.problems.join(' ')
                      ) : r.status === 'exists' ? (
                        <span className="muted">Already on the list - left as it is</span>
                      ) : (
                        <span className="sc-ok-text">✓ {r.status === 'new' ? 'New' : 'Removed before - brought back'}</span>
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
              {busy === 'add' ? 'Adding…' : ready === 0 ? 'Nothing new to add' : `Add ${ready}`}
            </button>
          </div>
        </div>
      )}

      {done && (
        <div className="sc-xl-done">
          <span className="f-ok">✓ Added {done.added}.</span>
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
