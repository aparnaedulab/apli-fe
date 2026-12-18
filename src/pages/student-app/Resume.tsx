import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  candidateApi,
  RESUME_LAYOUTS,
  RESUME_SECTIONS,
  type Profile,
  type ResumeBuild,
  type ResumeLayout,
  type ResumeSection,
  type SavedResume,
} from '../../api/candidate';
import { RoleFit } from './ResumeFit';
import Shell from './Shell';
import './prepare.css';

const SECTION_LABEL: Record<ResumeSection, string> = {
  summary: 'Summary',
  education: 'Education',
  experience: 'Experience',
  projects: 'Projects',
  skills: 'Skills',
};

const LAYOUT_TEXT: Record<ResumeLayout, { name: string; text: string }> = {
  classic: { name: 'Classic', text: 'One column, top to bottom. Reads well in applicant-tracking systems.' },
  compact: { name: 'Compact', text: 'Tighter spacing, to keep a fuller profile on one page.' },
  sidebar: { name: 'Sidebar', text: 'Skills and contact down the side; best printed or read as a PDF.' },
};

const MAX_LINES = 8;

const START: ResumeBuild = { sections: [...RESUME_SECTIONS], layout: 'classic', showMarks: true, summary: '', headline: '', edits: {} };

/** Move one item in a list up or down. */
function move<T>(list: T[], i: number, by: -1 | 1): T[] {
  const j = i + by;
  if (j < 0 || j >= list.length) return list;
  const next = [...list];
  [next[i], next[j]] = [next[j]!, next[i]!];
  return next;
}

/**
 * /student/resume - a resume for each role, worded line by line.
 *
 * Every version starts from the profile; what is written here (the headline,
 * the wording of each project and experience, which skills and in what order)
 * belongs to that version only, so a student can keep one resume for data
 * roles and another for marketing without touching their profile.
 */
export default function Resume() {
  const [resumes, setResumes] = useState<SavedResume[] | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [inUse, setInUse] = useState<string | null>(null);
  const [build, setBuild] = useState<ResumeBuild>(START);
  const [name, setName] = useState('');
  const [preview, setPreview] = useState<string | null>(null);
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const [saved, setSaved] = useState('');
  const file = useRef<HTMLInputElement>(null);

  useEffect(() => {
    candidateApi
      .getProfile()
      .then((p) => {
        setProfile(p);
        setInUse(p.resumeUrl);
        if (p.resumeBuild) setBuild((b) => ({ ...b, ...p.resumeBuild }));
      })
      .catch(() => undefined);
    candidateApi
      .resumes()
      .then(setResumes)
      .catch((e: Error) => setError(e.message));
  }, []);

  // Let go of the last preview's object URL.
  useEffect(() => () => void (preview && URL.revokeObjectURL(preview)), [preview]);

  const run = async (label: string, fn: () => Promise<void>) => {
    setBusy(label);
    setError('');
    setSaved('');
    try {
      await fn();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy('');
    }
  };

  /* --- what goes to the server: blank lines dropped, skills only when chosen --- */
  const payload = (): ResumeBuild => {
    const edits: NonNullable<ResumeBuild['edits']> = {};
    for (const [id, e] of Object.entries(build.edits ?? {})) {
      const lines = (e.lines ?? []).map((l) => l.trim()).filter(Boolean).slice(0, MAX_LINES);
      const title = (e.title ?? '').trim();
      if (title || lines.length) edits[id] = { ...(title ? { title } : {}), ...(lines.length ? { lines } : {}) };
    }
    return { ...build, headline: (build.headline ?? '').trim(), edits, skills: build.skills };
  };

  const sections = build.sections ?? [];
  const hidden = new Set(build.hide ?? []);
  const toggleHide = (id: string) =>
    setBuild((b) => {
      const h = new Set(b.hide ?? []);
      if (h.has(id)) h.delete(id);
      else h.add(id);
      return { ...b, hide: [...h] };
    });
  const edit = (id: string, change: { title?: string; lines?: string[] }) =>
    setBuild((b) => ({ ...b, edits: { ...(b.edits ?? {}), [id]: { ...(b.edits?.[id] ?? {}), ...change } } }));

  const allSkills = profile?.skills ?? [];
  const chosenSkills = build.skills ?? allSkills;

  const doPreview = () =>
    run('preview', async () => {
      const blob = await candidateApi.previewResume(payload());
      setPreview(URL.createObjectURL(blob));
    });

  const doBuild = () =>
    run('build', async () => {
      const r = await candidateApi.buildResume({ ...payload(), name: name.trim() || undefined });
      setResumes((x) => [r.resume, ...(x ?? [])]);
      setInUse(r.url);
      setSaved(`Saved "${r.resume.name}" and set it as the one you send.`);
    });

  const doUpload = (f: File) =>
    run('upload', async () => {
      const r = await candidateApi.uploadResume(f);
      setResumes((x) => [r.resume, ...(x ?? [])]);
      setSaved(`Uploaded "${r.resume.name}".`);
    });

  const use = (r: SavedResume) =>
    run(r.id, async () => {
      await candidateApi.updateResume(r.id, { use: true });
      setInUse(r.url);
    });

  const remove = (r: SavedResume) =>
    run(r.id, async () => {
      const res = await candidateApi.deleteResume(r.id);
      setResumes((x) => (x ?? []).filter((y) => y.id !== r.id));
      setInUse(res.profile.resumeUrl);
    });

  const copy = (r: SavedResume) => {
    setBuild({ ...START, ...(r.build ?? {}) });
    setName(`${r.name} (copy)`);
    setSaved(`Editing a copy of "${r.name}". Saving makes a new version; the original stays as it is.`);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <Shell>
      <section className="sa-hero is-short">
        <div className="sa-wrap">
          <p className="sa-eyebrow">
            <Link to="/student/prepare">← Prepare</Link>
          </p>
          <h1>
            Your <span className="sa-mark">resume</span>
          </h1>
          <p className="sa-lede">
            Make a version for each kind of role. It starts from your <Link to="/student/profile">profile</Link>; what you
            change here - the headline, the wording of each line, the skills - belongs to that version only.
          </p>
        </div>
      </section>

      <div className="sa-wrap mt">
        {error && <p className="sa-alert">{error}</p>}
        {saved && (
          <p className="pp-badge is-green" role="status" style={{ marginBottom: 14 }}>
            {saved}
          </p>
        )}

        <RoleFit
          build={payload()}
          onApply={(sug) => {
            setBuild((b) => ({ ...b, headline: sug.headline, skills: sug.skills, layout: sug.layout }));
            setName(sug.name);
          }}
        />

        <div className="pp-resume">
          <div>
            <section className="pp-panel">
              <h2>The top</h2>
              <label className="pp-field">
                <span>Role this version is for</span>
                <input
                  value={build.headline ?? ''}
                  maxLength={160}
                  placeholder={profile?.headline || 'e.g. Data analyst'}
                  onChange={(e) => setBuild((b) => ({ ...b, headline: e.target.value }))}
                />
                <small>Shown under your name. Blank uses your profile's headline.</small>
              </label>
              <label className="pp-field">
                <span>Summary</span>
                <textarea
                  rows={4}
                  maxLength={600}
                  value={build.summary ?? ''}
                  placeholder={profile?.about ?? ''}
                  onChange={(e) => setBuild((b) => ({ ...b, summary: e.target.value }))}
                />
                <small>Two or three lines for this role: what you are good at and what you are looking for.</small>
              </label>
            </section>

            <section className="pp-panel">
              <h2>Sections and their order</h2>
              <ul className="pp-order">
                {sections.map((s, i) => (
                  <li key={s}>
                    <span>{SECTION_LABEL[s]}</span>
                    <button type="button" className="pp-link" aria-label={`Move ${SECTION_LABEL[s]} up`} disabled={i === 0} onClick={() => setBuild((b) => ({ ...b, sections: move(sections, i, -1) }))}>
                      ↑
                    </button>
                    <button type="button" className="pp-link" aria-label={`Move ${SECTION_LABEL[s]} down`} disabled={i === sections.length - 1} onClick={() => setBuild((b) => ({ ...b, sections: move(sections, i, 1) }))}>
                      ↓
                    </button>
                    <button type="button" className="pp-link" onClick={() => setBuild((b) => ({ ...b, sections: sections.filter((x) => x !== s) }))}>
                      Leave out
                    </button>
                  </li>
                ))}
              </ul>
              {RESUME_SECTIONS.some((s) => !sections.includes(s)) && (
                <p className="pp-note" style={{ marginTop: 10 }}>
                  Left out:{' '}
                  {RESUME_SECTIONS.filter((s) => !sections.includes(s)).map((s) => (
                    <button key={s} type="button" className="pp-link" style={{ marginRight: 10 }} onClick={() => setBuild((b) => ({ ...b, sections: [...sections, s] }))}>
                      + {SECTION_LABEL[s]}
                    </button>
                  ))}
                </p>
              )}
            </section>

            {profile && (profile.experiences.length > 0 || profile.projects.length > 0) && (
              <section className="pp-panel">
                <h2>Line by line</h2>
                <p className="pp-note">
                  Reword each entry for this role. One point per line, up to {MAX_LINES}. Lead with what you did and what
                  came of it. Blank keeps your profile's wording.
                </p>
                {[
                  ...profile.experiences.map((x) => ({ id: x.id, kind: 'Experience', title: x.title, sub: x.organisation, text: x.description })),
                  ...profile.projects.map((p) => ({ id: p.id, kind: 'Project', title: p.title, sub: '', text: p.description })),
                ].map((e) => {
                  const ed = build.edits?.[e.id] ?? {};
                  const off = hidden.has(e.id);
                  return (
                    <div key={e.id} className={`pp-entry${off ? ' is-off' : ''}`}>
                      <label className="pp-checks" style={{ marginBottom: 6 }}>
                        <span>
                          <input type="checkbox" checked={!off} onChange={() => toggleHide(e.id)} /> <b>{e.kind}:</b> {e.title}
                          {e.sub && `, ${e.sub}`}
                        </span>
                      </label>
                      {!off && (
                        <>
                          <label className="pp-field">
                            <span>Title</span>
                            <input value={ed.title ?? ''} maxLength={200} placeholder={e.title} onChange={(v) => edit(e.id, { title: v.target.value })} />
                          </label>
                          <label className="pp-field">
                            <span>Points</span>
                            <textarea
                              rows={4}
                              value={(ed.lines ?? []).join('\n')}
                              placeholder={e.text ?? 'What you did, one point per line'}
                              onChange={(v) => edit(e.id, { lines: v.target.value.split('\n').slice(0, MAX_LINES) })}
                            />
                            {(ed.lines ?? []).some((l) => l.length > 300) && <small className="pp-warn">Keep each point under 300 characters.</small>}
                          </label>
                        </>
                      )}
                    </div>
                  );
                })}
                {profile.educations.length > 0 && (
                  <>
                    <h3>Education to show</h3>
                    <div className="pp-checks">
                      {profile.educations.map((ed) => (
                        <label key={ed.id}>
                          <input type="checkbox" checked={!hidden.has(ed.id)} onChange={() => toggleHide(ed.id)} />
                          {ed.degree}
                        </label>
                      ))}
                    </div>
                  </>
                )}
              </section>
            )}

            {allSkills.length > 0 && (
              <section className="pp-panel">
                <h2>Skills for this role</h2>
                <p className="pp-note">Put the ones this role asks for first. Only skills on your profile can be shown.</p>
                <ul className="pp-order">
                  {chosenSkills.map((sk, i) => (
                    <li key={sk}>
                      <span>{sk}</span>
                      <button type="button" className="pp-link" aria-label={`Move ${sk} up`} disabled={i === 0} onClick={() => setBuild((b) => ({ ...b, skills: move(chosenSkills, i, -1) }))}>
                        ↑
                      </button>
                      <button type="button" className="pp-link" aria-label={`Move ${sk} down`} disabled={i === chosenSkills.length - 1} onClick={() => setBuild((b) => ({ ...b, skills: move(chosenSkills, i, 1) }))}>
                        ↓
                      </button>
                      <button type="button" className="pp-link" onClick={() => setBuild((b) => ({ ...b, skills: chosenSkills.filter((x) => x !== sk) }))}>
                        Leave out
                      </button>
                    </li>
                  ))}
                </ul>
                {allSkills.some((s) => !chosenSkills.includes(s)) && (
                  <p className="pp-note" style={{ marginTop: 10 }}>
                    Left out:{' '}
                    {allSkills
                      .filter((s) => !chosenSkills.includes(s))
                      .map((s) => (
                        <button key={s} type="button" className="pp-link" style={{ marginRight: 10 }} onClick={() => setBuild((b) => ({ ...b, skills: [...chosenSkills, s] }))}>
                          + {s}
                        </button>
                      ))}
                  </p>
                )}
              </section>
            )}

            <section className="pp-panel">
              <h2>Look</h2>
              <fieldset className="pp-scale">
                <legend className="sr-only">Layout</legend>
                {RESUME_LAYOUTS.map((l) => (
                  <label key={l} className="pp-checks" style={{ marginBottom: 6 }}>
                    <span>
                      <input type="radio" name="layout" checked={build.layout === l} onChange={() => setBuild((b) => ({ ...b, layout: l }))} />{' '}
                      <b>{LAYOUT_TEXT[l].name}</b> - {LAYOUT_TEXT[l].text}
                    </span>
                  </label>
                ))}
              </fieldset>
              <div className="pp-checks">
                <label>
                  <input type="checkbox" checked={build.showMarks !== false} onChange={(e) => setBuild((b) => ({ ...b, showMarks: e.target.checked }))} />
                  Show marks and CGPA
                </label>
              </div>
              <label className="pp-field">
                <span>Name this version</span>
                <input value={name} maxLength={80} placeholder="e.g. Data roles" onChange={(e) => setName(e.target.value)} />
              </label>
              <div className="pp-row">
                <button type="button" className="sa-btn is-ghost" disabled={Boolean(busy)} onClick={doPreview}>
                  {busy === 'preview' ? 'Drawing…' : 'Preview'}
                </button>
                <button type="button" className="sa-btn" disabled={Boolean(busy) || sections.length === 0} onClick={doBuild}>
                  {busy === 'build' ? 'Saving…' : 'Save and use it'}
                </button>
                <button type="button" className="pp-link" onClick={() => { setBuild(START); setName(''); setSaved(''); }}>
                  Start again from the profile
                </button>
              </div>
            </section>
          </div>

          <section className="pp-panel pp-sticky">
            <h2>Preview</h2>
            {preview ? (
              <iframe className="pp-preview" src={preview} title="Resume preview" />
            ) : (
              <p className="pp-note">Press Preview to see the PDF before you save it.</p>
            )}
          </section>
        </div>

        <section className="pp-panel">
          <div className="pp-row" style={{ justifyContent: 'space-between' }}>
            <h2 style={{ margin: 0 }}>Your versions</h2>
            <button type="button" className="sa-btn is-ghost" disabled={Boolean(busy)} onClick={() => file.current?.click()}>
              {busy === 'upload' ? 'Uploading…' : 'Upload a PDF'}
            </button>
            <input
              ref={file}
              type="file"
              accept="application/pdf"
              hidden
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) void doUpload(f);
                e.target.value = '';
              }}
            />
          </div>
          {resumes === null && <p className="sa-loading">Loading…</p>}
          {resumes?.length === 0 && <p className="pp-note">None yet. Make one above, or upload your own.</p>}
          {resumes && resumes.length > 0 && (
            <table className="pp-table" style={{ marginTop: 10 }}>
              <thead>
                <tr>
                  <th scope="col">Version</th>
                  <th scope="col">For</th>
                  <th scope="col">Made</th>
                  <th scope="col">
                    <span className="sr-only">Actions</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {resumes.map((r) => (
                  <tr key={r.id}>
                    <td>
                      <a href={r.url} target="_blank" rel="noreferrer">
                        {r.name}
                      </a>{' '}
                      {r.url === inUse && <span className="pp-badge is-green">Sent with applications</span>}
                    </td>
                    <td>{r.source === 'BUILT' ? r.build?.headline || '–' : 'Uploaded'}</td>
                    <td>{new Date(r.createdAt).toLocaleDateString()}</td>
                    <td>
                      <div className="pp-row">
                        {r.url !== inUse && (
                          <button type="button" className="pp-link" disabled={Boolean(busy)} onClick={() => use(r)}>
                            Use this one
                          </button>
                        )}
                        {r.source === 'BUILT' && (
                          <button type="button" className="pp-link" disabled={Boolean(busy)} onClick={() => copy(r)}>
                            Edit a copy
                          </button>
                        )}
                        <button type="button" className="pp-link" disabled={Boolean(busy)} onClick={() => remove(r)}>
                          Delete
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </section>
      </div>
    </Shell>
  );
}
