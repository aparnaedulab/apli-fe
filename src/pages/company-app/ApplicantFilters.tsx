import { useMemo, useState } from 'react';
import type { ApplicantRow } from '../../api/applications';
import type { StudentWorkLine } from '../../api/companyApp';

/**
 * The cuts a recruiter makes on one job's applicants: where they study, what,
 * when they finish, their marks and skills, the company's own simulation, and
 * who has been left waiting. Deliberately nothing that sorts people by who
 * they are (gender, age, religion, caste) rather than what they can do.
 */
export interface Filters {
  /** College names; '' stands for "college not given". */
  colleges: string[];
  kind: 'all' | 'unit' | 'college';
  course: string;
  year: string;
  minCgpa: string;
  skills: string[];
  skillMode: 'any' | 'all';
  preferred: boolean;
  allAsked: boolean;
  sim: 'any' | 'done' | 'none';
  minSim: string;
  city: string;
  waitDays: string;
}

export const NO_FILTERS: Filters = {
  colleges: [],
  kind: 'all',
  course: '',
  year: '',
  minCgpa: '',
  skills: [],
  skillMode: 'any',
  preferred: false,
  allAsked: false,
  sim: 'any',
  minSim: '',
  city: '',
  waitDays: '',
};

const NEW = ['APPLIED', 'UNDER_REVIEW'];
const DAY = 86_400_000;

export const courseOf = (r: ApplicantRow) => [r.course, r.specialisation].filter(Boolean).join(' ');

/** The best simulation result they have with this company, as a percentage. */
export function simPct(work: StudentWorkLine[]): number | null {
  const scored = work.filter((w) => w.total !== null && w.total > 0 && w.score !== null);
  if (scored.length === 0) return null;
  return Math.max(...scored.map((w) => Math.round((Number(w.score) / Number(w.total)) * 100)));
}

/** Does this applicant pass every filter that is set? */
export function passes(r: ApplicantRow, f: Filters, work: StudentWorkLine[], now = Date.now()): boolean {
  if (f.colleges.length && !f.colleges.includes(r.collegeName ?? '')) return false;
  if (f.kind === 'unit' && !r.universityUnit) return false;
  if (f.kind === 'college' && (r.universityUnit || !r.collegeName)) return false;
  if (f.course && courseOf(r) !== f.course) return false;
  if (f.year && String(r.graduationYear ?? '') !== f.year) return false;
  if (f.minCgpa && (r.cgpa === null || Number(r.cgpa) < Number(f.minCgpa))) return false;
  if (f.skills.length) {
    const held = new Set(r.skills.map((s) => s.toLowerCase()));
    const hits = f.skills.filter((s) => held.has(s.toLowerCase())).length;
    if (f.skillMode === 'all' ? hits < f.skills.length : hits === 0) return false;
  }
  if (f.preferred && !r.beatsPreferred) return false;
  if (f.allAsked && (r.skillsAsked === 0 || r.skillsAskedHeld < r.skillsAsked)) return false;
  if (f.sim === 'done' && work.length === 0) return false;
  if (f.sim === 'none' && work.length > 0) return false;
  if (f.minSim) {
    const pct = simPct(work);
    if (pct === null || pct < Number(f.minSim)) return false;
  }
  if (f.city && (r.city ?? '').trim().toLowerCase() !== f.city.toLowerCase()) return false;
  if (f.waitDays) {
    if (!NEW.includes(r.status)) return false;
    if (now - new Date(r.appliedAt).getTime() < Number(f.waitDays) * DAY) return false;
  }
  return true;
}

/** What is set, each as a short label and how to take it off. */
export function chipsOf(f: Filters): { key: string; label: string; clear: Partial<Filters> }[] {
  const out: { key: string; label: string; clear: Partial<Filters> }[] = [];
  if (f.kind !== 'all') out.push({ key: 'kind', label: f.kind === 'unit' ? 'University departments' : 'Affiliated colleges', clear: { kind: 'all' } });
  for (const c of f.colleges) out.push({ key: `c:${c}`, label: c || 'College not given', clear: { colleges: f.colleges.filter((x) => x !== c) } });
  if (f.course) out.push({ key: 'course', label: f.course, clear: { course: '' } });
  if (f.year) out.push({ key: 'year', label: `Graduating ${f.year}`, clear: { year: '' } });
  if (f.minCgpa) out.push({ key: 'cgpa', label: `CGPA ${f.minCgpa}+`, clear: { minCgpa: '' } });
  if (f.skills.length) out.push({ key: 'skills', label: `${f.skillMode === 'all' ? 'All of' : 'Any of'}: ${f.skills.join(', ')}`, clear: { skills: [] } });
  if (f.preferred) out.push({ key: 'pref', label: 'Above your preferred mark', clear: { preferred: false } });
  if (f.allAsked) out.push({ key: 'asked', label: 'Every skill you asked for', clear: { allAsked: false } });
  if (f.sim !== 'any') out.push({ key: 'sim', label: f.sim === 'done' ? 'Did your simulation' : 'No simulation yet', clear: { sim: 'any' } });
  if (f.minSim) out.push({ key: 'minSim', label: `Simulation ${f.minSim}%+`, clear: { minSim: '' } });
  if (f.city) out.push({ key: 'city', label: f.city, clear: { city: '' } });
  if (f.waitDays) out.push({ key: 'wait', label: `Waiting over ${f.waitDays} days`, clear: { waitDays: '' } });
  return out;
}

const uniq = (xs: (string | null | undefined)[]) =>
  [...new Set(xs.filter((x): x is string => !!x && x.trim() !== '').map((x) => x.trim()))].sort((a, b) => a.localeCompare(b));

/**
 * The filter panel. Every choice comes from the applicants themselves, so a
 * recruiter is never offered a college or a skill nobody in the list has.
 */
export default function ApplicantFilters({
  rows,
  value,
  onChange,
  seesWork,
}: {
  rows: ApplicantRow[];
  value: Filters;
  onChange: (f: Filters) => void;
  seesWork: boolean;
}) {
  const set = (p: Partial<Filters>) => onChange({ ...value, ...p });
  const choices = useMemo(
    () => ({
      units: uniq(rows.filter((r) => r.universityUnit).map((r) => r.collegeName)),
      colleges: uniq(rows.filter((r) => !r.universityUnit).map((r) => r.collegeName)),
      noCollege: rows.some((r) => !r.collegeName),
      courses: uniq(rows.map(courseOf)),
      years: uniq(rows.map((r) => (r.graduationYear ? String(r.graduationYear) : null))),
      skills: uniq(rows.flatMap((r) => r.skills)),
      cities: uniq(rows.map((r) => r.city)),
      hasUnits: rows.some((r) => r.universityUnit),
    }),
    [rows],
  );

  return (
    <div className="af" role="group" aria-label="Filter applicants">
      <MultiPick
        label="College or department"
        groups={[
          ...(choices.units.length ? [{ title: "The university's own departments", items: choices.units }] : []),
          { title: choices.units.length ? 'Affiliated colleges' : '', items: choices.colleges },
          ...(choices.noCollege ? [{ title: '', items: [''] }] : []),
        ]}
        value={value.colleges}
        onChange={(colleges) => set({ colleges })}
        nameOf={(x) => x || 'College not given'}
      />
      {choices.hasUnits && (
        <label className="af-field">
          <span>Studies at</span>
          <select value={value.kind} onChange={(e) => set({ kind: e.target.value as Filters['kind'] })}>
            <option value="all">Anywhere</option>
            <option value="unit">University departments</option>
            <option value="college">Affiliated colleges</option>
          </select>
        </label>
      )}
      <label className="af-field">
        <span>Course</span>
        <select value={value.course} onChange={(e) => set({ course: e.target.value })}>
          <option value="">Any course</option>
          {choices.courses.map((c) => (
            <option key={c}>{c}</option>
          ))}
        </select>
      </label>
      <label className="af-field">
        <span>Graduating</span>
        <select value={value.year} onChange={(e) => set({ year: e.target.value })}>
          <option value="">Any year</option>
          {choices.years.map((y) => (
            <option key={y}>{y}</option>
          ))}
        </select>
      </label>
      <label className="af-field is-narrow">
        <span>CGPA at least</span>
        <input type="number" min={0} max={10} step={0.1} inputMode="decimal" value={value.minCgpa} onChange={(e) => set({ minCgpa: e.target.value })} placeholder="Any" />
      </label>
      <MultiPick
        label="Skills"
        groups={[{ title: '', items: choices.skills }]}
        value={value.skills}
        onChange={(skills) => set({ skills })}
        extra={
          <div className="af-mode" role="radiogroup" aria-label="How skills match">
            {(['any', 'all'] as const).map((m) => (
              <label key={m}>
                <input type="radio" name="af-skill-mode" checked={value.skillMode === m} onChange={() => set({ skillMode: m })} />
                {m === 'any' ? 'Has any' : 'Has all'}
              </label>
            ))}
          </div>
        }
      />
      {seesWork && (
        <>
          <label className="af-field">
            <span>Your simulation</span>
            <select value={value.sim} onChange={(e) => set({ sim: e.target.value as Filters['sim'] })}>
              <option value="any">Done or not</option>
              <option value="done">Did it</option>
              <option value="none">Not yet</option>
            </select>
          </label>
          <label className="af-field is-narrow">
            <span>Score at least %</span>
            <input type="number" min={0} max={100} step={5} inputMode="numeric" value={value.minSim} onChange={(e) => set({ minSim: e.target.value })} placeholder="Any" />
          </label>
        </>
      )}
      {choices.cities.length > 0 && (
        <label className="af-field">
          <span>City</span>
          <select value={value.city} onChange={(e) => set({ city: e.target.value })}>
            <option value="">Any city</option>
            {choices.cities.map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
        </label>
      )}
      <label className="af-field is-narrow">
        <span>Waiting over (days)</span>
        <input type="number" min={1} max={365} inputMode="numeric" value={value.waitDays} onChange={(e) => set({ waitDays: e.target.value })} placeholder="Any" />
      </label>
      <div className="af-checks">
        <label>
          <input type="checkbox" checked={value.preferred} onChange={(e) => set({ preferred: e.target.checked })} /> Above your preferred mark
        </label>
        <label>
          <input type="checkbox" checked={value.allAsked} onChange={(e) => set({ allAsked: e.target.checked })} /> Has every skill you asked for
        </label>
      </div>
    </div>
  );
}

/** Many at once from a long list, with a search box once the list is long. */
function MultiPick({
  label,
  groups,
  value,
  onChange,
  nameOf = (x) => x,
  extra,
}: {
  label: string;
  groups: { title: string; items: string[] }[];
  value: string[];
  onChange: (v: string[]) => void;
  nameOf?: (x: string) => string;
  extra?: React.ReactNode;
}) {
  const [q, setQ] = useState('');
  const total = groups.reduce((n, g) => n + g.items.length, 0);
  const toggle = (x: string) => onChange(value.includes(x) ? value.filter((v) => v !== x) : [...value, x]);
  const match = (x: string) => nameOf(x).toLowerCase().includes(q.trim().toLowerCase());

  return (
    <div className="af-field">
    <span>{label}</span>
    <details className="af-multi">
      <summary>
        <b>{value.length ? `${value.length} chosen` : `Any ${label.toLowerCase().split(' ')[0]}`}</b>
        <i aria-hidden="true">▾</i>
      </summary>
      <div className="af-pop">
        {total > 8 && <input className="af-find" value={q} onChange={(e) => setQ(e.target.value)} placeholder={`Search ${label.toLowerCase()}`} aria-label={`Search ${label}`} />}
        {extra}
        {total === 0 && <p className="af-none">None in this list.</p>}
        {groups.map((g, i) => {
          const items = g.items.filter(match);
          if (items.length === 0) return null;
          return (
            <div key={i}>
              {g.title && <p className="af-sub">{g.title}</p>}
              {items.map((x) => (
                <label key={x || '-'} className="af-opt">
                  <input type="checkbox" checked={value.includes(x)} onChange={() => toggle(x)} />
                  {nameOf(x)}
                </label>
              ))}
            </div>
          );
        })}
        {value.length > 0 && (
          <button type="button" className="sa-quiet" onClick={() => onChange([])}>
            Clear
          </button>
        )}
      </div>
    </details>
    </div>
  );
}
