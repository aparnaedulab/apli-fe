import { useId } from 'react';
import { useAuth } from '../../auth/AuthContext';
import type { Access, AccessLevel, Area } from '../../api/company';

/**
 * What a person on the company's team may use: the areas, the ready-made
 * picks, and the table the Owner ticks. The server holds the same rules and
 * checks them on every request; this decides what is worth showing.
 */

export const AREAS: { key: Area; label: string; hint: string }[] = [
  { key: 'jobs', label: 'Jobs and applicants', hint: 'Post jobs, see who applied, shortlist' },
  { key: 'simulations', label: 'Simulations', hint: 'Write them and send them to Apli.ai' },
  { key: 'work', label: "Students' work", hint: 'Read it, approve it, issue certificates' },
  { key: 'interviews', label: 'Interviews', hint: 'Build rounds, invite, give verdicts' },
  { key: 'offers', label: 'Offers', hint: 'Make and withdraw offers' },
  { key: 'page', label: 'Company page', hint: 'What students read about you' },
  { key: 'team', label: 'Team', hint: 'Invite people and set their access' },
];

const RANK: Record<AccessLevel, number> = { none: 0, view: 1, full: 2 };
export const atLeast = (have: AccessLevel, need: AccessLevel) => RANK[have] >= RANK[need];

const every = (level: AccessLevel) => Object.fromEntries(AREAS.map((a) => [a.key, level])) as Access;
export const NOTHING = every('none');
const EVERYTHING = every('full');

/** Starting points. Picking one fills in the table, which can then be changed. */
export const PICKS: { name: string; access: Access }[] = [
  { name: 'Recruiter', access: { ...NOTHING, jobs: 'full', interviews: 'full', work: 'view', simulations: 'view', offers: 'view' } },
  { name: 'Interviewer', access: { ...NOTHING, interviews: 'full', jobs: 'view' } },
  { name: 'Work reviewer', access: { ...NOTHING, work: 'full', simulations: 'view' } },
  { name: 'Viewer', access: every('view') },
];

const same = (a: Access, b: Access) => AREAS.every((x) => a[x.key] === b[x.key]);

/** "Recruiter" when it matches a ready-made pick, otherwise "Custom access". */
export const accessName = (a: Access, isOwner: boolean) =>
  isOwner ? (same(a, EVERYTHING) ? 'Owner' : 'Owner, limited access') : (PICKS.find((p) => same(p.access, a))?.name ?? 'Custom access');

/** "Full: Interviews. View: Jobs and applicants." */
export function accessSummary(a: Access, isOwner: boolean): string {
  if (isOwner && same(a, EVERYTHING)) return 'Everything, and can make other Owners';
  const at = (l: AccessLevel) => AREAS.filter((x) => a[x.key] === l).map((x) => x.label);
  const [full, view] = [at('full'), at('view')];
  if (!full.length && !view.length) return 'No access yet';
  return [full.length && `Full: ${full.join(', ')}`, view.length && `View only: ${view.join(', ')}`].filter(Boolean).join(' · ');
}

/** What the signed-in person holds, and whether they may look at or change an area. */
export function useAccess() {
  const { user } = useAuth();
  const access = user?.companyAccess ?? EVERYTHING;
  return {
    access,
    sees: (a: Area) => access[a] !== 'none',
    edits: (a: Area) => access[a] === 'full',
  };
}

/** Which area a company page belongs to. Null: open to the whole team. */
export function areaOf(pathname: string): Area | null {
  const part = pathname.split('/')[2] ?? '';
  const at: Record<string, Area> = {
    jobs: 'jobs',
    reports: 'jobs',
    tests: 'jobs',
    simulations: 'simulations',
    reviews: 'work',
    shared: 'work',
    interviews: 'interviews',
    offers: 'offers',
    profile: 'page',
    team: 'team',
  };
  return at[part] ?? null;
}

/** A page for writing something new: no use to somebody who may only look. */
export const isNewPage = (pathname: string) => /^\/company\/(jobs|simulations|interviews|tests)\/new\/?$/.test(pathname);

export interface Pick {
  owner: boolean;
  access: Access;
}

const LEVELS: { key: AccessLevel; label: string }[] = [
  { key: 'none', label: 'No access' },
  { key: 'view', label: 'View only' },
  { key: 'full', label: 'Full' },
];

/**
 * The quick picks and the table. Somebody who is not an Owner can only hand
 * out what they hold, so anything above that cannot be ticked.
 */
export function AccessPicker({
  value,
  onChange,
  mine,
  iAmOwner,
  disabled,
}: {
  value: Pick;
  onChange: (p: Pick) => void;
  mine: Access;
  iAmOwner: boolean;
  disabled?: boolean;
}) {
  const id = useId();
  const may = (area: Area, l: AccessLevel) => iAmOwner || atLeast(mine[area], l);
  const picks = PICKS.filter((p) => AREAS.every((a) => may(a.key, p.access[a.key])));
  const name = accessName(value.access, value.owner);

  return (
    <div className="ac">
      <div className="ac-picks" role="group" aria-label="Quick picks">
        {picks.map((p) => (
          <button
            key={p.name}
            type="button"
            className={`ac-pick ${name === p.name ? 'is-on' : ''}`}
            aria-pressed={name === p.name}
            disabled={disabled}
            onClick={() => onChange({ owner: false, access: p.access })}
          >
            {p.name}
          </button>
        ))}
        {iAmOwner && (
          <button
            type="button"
            className={`ac-pick ${value.owner ? 'is-on' : ''}`}
            aria-pressed={value.owner}
            disabled={disabled}
            onClick={() => onChange({ owner: true, access: EVERYTHING })}
          >
            Owner
          </button>
        )}
      </div>

      {value.owner && (
        <p className="ac-owner">
          {same(value.access, EVERYTHING) ? (
            <>
              <b>An Owner with full access can do everything,</b> including changing your access or removing you. To limit them, change any row below.
            </>
          ) : (
            <>
              <b>An Owner with limited access.</b> They can only use what is ticked, and cannot make other Owners. Only an Owner with full access can change or remove them.
            </>
          )}
        </p>
      )}
      <table className="ac-table">
          <thead>
            <tr>
              <th scope="col">Feature</th>
              {LEVELS.map((l) => (
                <th key={l.key} scope="col">
                  {l.label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {AREAS.map((a) => (
              <tr key={a.key}>
                <th scope="row">
                  {a.label}
                  <small>{a.hint}</small>
                </th>
                {LEVELS.map((l) => (
                  <td key={l.key}>
                    <label title={may(a.key, l.key) ? undefined : 'You cannot give more access than you have'}>
                      <input
                        type="radio"
                        name={`${id}-${a.key}`}
                        checked={value.access[a.key] === l.key}
                        disabled={disabled || !may(a.key, l.key)}
                        onChange={() => onChange({ owner: value.owner, access: { ...value.access, [a.key]: l.key } })}
                        aria-label={`${a.label}: ${l.label}`}
                      />
                    </label>
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
    </div>
  );
}
