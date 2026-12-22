import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ApiError } from '../../api/client';
import {
  platformApi,
  type Catalogue,
  type OnboardingState,
  type StepKey,
  type TenantKind,
} from '../../api/platform';
import { SavedAgo } from './ui';
import IdentityStep from './steps/IdentityStep';
import SimpleCoursesStep from './steps/SimpleCoursesStep';
import SimpleCollegesStep from './steps/SimpleCollegesStep';
import FeaturesPending from './steps/FeaturesPending';
import InterestsStep from './steps/InterestsStep';
import HelpStep from './steps/HelpStep';
import PeopleStep from './steps/PeopleStep';
import ReviewStep from './steps/ReviewStep';
import './Platform.css';
import '../../components/MapData.css';

export interface StepProps {
  /** Null only while creating: the identity step before a tenant exists. */
  state: OnboardingState | null;
  catalogue: Catalogue;
  onSaved: (next: OnboardingState, goTo?: StepKey) => void;
  goto: (step: StepKey) => void;
  /** For a step that adds to the shared lists, e.g. a new course. */
  updateCatalogue: (fn: (c: Catalogue) => Catalogue) => void;
}

interface StepMeta {
  key: StepKey;
  title: string;
  /** Said once, at the top of the step: what this is for, in a sentence. */
  lede: string;
  /**
   * What to actually do, in order.
   *
   * Onboarding is done a handful of times a year by somebody who has not
   * done it recently, against an institution whose answers they are reading
   * off an email. A sentence explaining the step is not enough on its own -
   * the question is always "so what do I type". These are that.
   */
  todo: string[];
  /** The one thing worth knowing that is not an instruction. */
  note?: string;
}

export const STEPS: StepMeta[] = [
  {
    key: 'identity',
    title: 'University details',
    lede: 'The university’s name, its address on the platform, and how its portal looks.',
    todo: [
      'Name it as students and recruiters should see it.',
      'Pick its web address. It ends up in bookmarks and on printed posters, so it is not meant to change later.',
      'Add the person we deal with at the university.',
    ],
    note: 'That contact is not a login.',
  },
  {
    key: 'colleges',
    title: 'Colleges',
    lede: 'Every college under the university.',
    todo: [
      'A few colleges: type each one’s name - a short code is suggested - and its city, then Add.',
      'Many colleges: choose Upload Excel, download the template, fill one row per college and upload it. You see every row checked before anything is saved.',
      'Fix a typo with ✎ on its row; a college with no students can be removed with ×.',
    ],
    note: 'An officer email in the Excel sends that person an invitation as the college is added. Leave it blank until you are ready to invite them.',
  },
  {
    key: 'academics',
    title: 'Courses',
    lede: 'The courses the university runs.',
    todo: [
      'Type each course the university runs and press Add. Courses already on the platform are suggested as you type, so they are spelt the same everywhere.',
      'A course that is new to the platform needs its level and length.',
      'Check every course has a level and years, then Save & continue. Nothing is saved until then.',
    ],
    note: 'Students choose their course from this list when they sign up.',
  },
  {
    key: 'interests',
    title: 'Skills & interests',
    lede: 'The fields of work students say they want to try.',
    todo: [
      'A few: type a field, for example Marketing or Data Analytics, and press Add.',
      'Many: choose Upload Excel, download the template, fill one per row and upload it. You check every row first.',
      'Rename with ✎ or remove with × on a card. One already picked by students is hidden, not deleted.',
    ],
    note: 'One list for every university. Students pick up to three at sign-up.',
  },
  {
    key: 'features',
    title: 'Features',
    lede: 'What the university switches on, one tab per group of people.',
    todo: [
      'Students: who can sign up, the welcome email, one offer per student and when the academic year starts.',
      'Companies: whether the university approves each company, and how fast a company must answer.',
      'Grievances: how many days each level has to reply and resolve.',
      'Modules: start from a plan, then switch single parts on or off. Nothing is saved until Save & continue.',
    ],
  },
  {
    key: 'help',
    title: 'Help desk',
    lede: 'Who students and colleges contact, and the answers they see first.',
    todo: [
      'Fill in the help email, phone or WhatsApp the university answers. Leave a box empty if it does not have one.',
      'Below, keep, reword or hide the standard questions, and add your own. The preview on the right is what a student sees.',
      'Save & continue saves both.',
    ],
    note: 'With no contacts filled in, students see Apli.ai’s own help desk.',
  },
  {
    key: 'people',
    title: 'University admins',
    lede: 'The people who run the university’s portal.',
    todo: [
      'Invite at least one admin: name, email and role, then Invite.',
      'They get an email with a link to set their own password. Untick "Email the invitation" to copy the link and send it yourself.',
      'Cancel an invitation with × before it is accepted.',
    ],
    note: 'Inviting sends a real email when "Email the invitation" is ticked.',
  },
  {
    key: 'review',
    title: 'Review & launch',
    lede: 'Check everything, then open the portal.',
    todo: ['Fix anything marked !.', 'Press Launch. Until then the university stays a draft that only the Apli.ai team can see.'],
    note: 'After launch you can still edit every step, or suspend the university.',
  },
];

/** Where the "what to do here" preference is kept. */
/**
 * The step's figures, beside its title: what is in it so far, so the space
 * right of the heading says something rather than nothing.
 */
function glanceFor(step: StepKey, state: OnboardingState | null): { n: number; label: string; tone?: 'warn' }[] | null {
  if (!state) return null;
  // Nothing added yet: no figures. A row of zeros says nothing the empty list does not.
  if (step === 'colleges') {
    const c = state.colleges;
    if (c.length === 0) return null;
    const cities = new Set(c.map((x) => x.city.trim().toLowerCase())).size;
    const noOfficer = c.filter((x) => !x.officer).length;
    return [
      { n: c.length, label: c.length === 1 ? 'college' : 'colleges' },
      ...(cities > 1 ? [{ n: cities, label: 'cities' }] : []),
      // The one that asks for something: colleges nobody can sign in to yet.
      ...(noOfficer > 0 ? [{ n: noOfficer, label: 'need an officer', tone: 'warn' as const }] : []),
    ];
  }
  if (step === 'academics') {
    if (state.programs.length === 0) return null;
    return [
      { n: state.programs.length, label: state.programs.length === 1 ? 'course' : 'courses' },
      { n: state.programs.reduce((a, p) => a + p.specialisationIds.length, 0), label: 'branches' },
    ];
  }
  if (step === 'people') {
    const live = state.admins.filter((a) => a.kind === 'member' || !a.expired);
    if (live.length === 0) return null;
    const waiting = live.filter((a) => a.kind === 'invite').length;
    return [
      { n: live.length, label: live.length === 1 ? 'admin' : 'admins' },
      ...(waiting > 0 ? [{ n: waiting, label: 'not joined yet', tone: 'warn' as const }] : []),
    ];
  }
  return null;
}

const GUIDE_KEY = 'apli.onboarding.guide';

/**
 * The onboarding wizard.
 *
 * Two columns: the journey on the left and the step beside it. There was a
 * third - a live repaint of the institution's portal - and it cost a third
 * of the screen for something nobody was doing this job to look at. Its
 * absence is what lets everything else have room.
 *
 * Steps can be visited in any order - the rail shows which are done and what
 * each holds - but "Save & continue" always walks forward, so somebody who
 * simply follows the button never has to think about where to go next.
 */
export default function Onboarding() {
  const { id, step: stepParam } = useParams();
  const navigate = useNavigate();

  const [catalogue, setCatalogue] = useState<Catalogue | null>(null);
  const [state, setState] = useState<OnboardingState | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [savedAt, setSavedAt] = useState<number | null>(null);

  const step: StepKey = !id
    ? 'identity'
    : STEPS.some((s) => s.key === stepParam)
      ? (stepParam as StepKey)
      : 'identity';

  useEffect(() => {
    platformApi
      .catalogue()
      .then(setCatalogue)
      .catch((e) => setLoadError(e instanceof ApiError ? e.message : 'Could not load the catalogue.'));
  }, []);

  useEffect(() => {
    if (!id) {
      setState(null);
      return;
    }
    platformApi
      .state(id)
      .then((s) => {
        setState(s);
        // No step in the URL: resume at the first one not yet done.
        if (!stepParam) {
          const finished = new Set([...s.tenant.completedSteps, ...s.checklist.filter((c) => c.done).map((c) => c.step)]);
          const next = STEPS.find((m) => !finished.has(m.key))?.key ?? 'review';
          navigate(`/platform/tenants/${id}/${next}`, { replace: true });
        }
      })
      .catch((e) => setLoadError(e instanceof ApiError ? e.message : 'Could not load this university.'));
    // stepParam is read only to decide the first landing; re-running on every
    // step change would refetch for nothing.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  const updateCatalogue = useCallback((fn: (c: Catalogue) => Catalogue) => {
    setCatalogue((c) => (c ? fn(c) : c));
  }, []);

  const goto = useCallback(
    (key: StepKey) => {
      if (!id) return;
      navigate(`/platform/tenants/${id}/${key}`);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    },
    [id, navigate],
  );

  const onSaved = useCallback(
    (next: OnboardingState, goTo?: StepKey) => {
      setState(next);
      setSavedAt(Date.now());
      if (goTo) {
        navigate(`/platform/tenants/${next.tenant.id}/${goTo}`, { replace: !id });
        window.scrollTo({ top: 0, behavior: 'smooth' });
      }
    },
    [id, navigate],
  );

  /*
   * Whether the instructions are open, remembered across steps and visits.
   * Shut unless somebody opened them last time: the "How to" button is
   * always beside Exit, and open they push the step down the page.
   */
  const [guide, setGuide] = useState(() => {
    try {
      return window.localStorage.getItem(GUIDE_KEY) === 'open';
    } catch {
      return false;
    }
  });

  useEffect(() => {
    try {
      window.localStorage.setItem(GUIDE_KEY, guide ? 'open' : 'shut');
    } catch {
      /* a browser that refuses storage still gets the default */
    }
  }, [guide]);

  const meta = STEPS.find((s) => s.key === step)!;
  const glance = glanceFor(step, state);
  const index = STEPS.indexOf(meta);
  // What the server recorded, plus what the checklist can see is done - a
  // college added on its own does not mark its step.
  const done = new Set<StepKey>([
    ...(state?.tenant.completedSteps ?? []),
    ...(state?.checklist.filter((c) => c.done).map((c) => c.step) ?? []),
  ]);
  for (const k of [...done]) if (!STEPS.some((s) => s.key === k)) done.delete(k);
  const summaries = useMemo(() => {
    const map = new Map<StepKey, string>();
    state?.checklist.forEach((c) => c.done && map.set(c.step, c.detail));
    return map;
  }, [state]);

  if (loadError) {
    return (
      <main className="status-page">
        <p className="eyebrow">Onboarding</p>
        <h1>Something went wrong.</h1>
        <p className="status-lede">{loadError}</p>
        <p className="status-back">
          <Link to="/platform">← Back to universities</Link>
        </p>
      </main>
    );
  }

  const ready = catalogue && (!id || state);
  const stepProps: StepProps | null = ready
    ? { state, catalogue: catalogue!, onSaved, goto, updateCatalogue }
    : null;

  return (
    <div className="ob">
      <aside className="ob-rail">
        <Link to="/platform" className="ob-home">
          <span className="brand-mark" aria-hidden="true" />
          <span>
            <strong>Launchpad</strong>
            <small>University onboarding</small>
          </span>
        </Link>

        <ol className="ob-steps">
          {STEPS.map((s, i) => {
            const isDone = done.has(s.key);
            const isCurrent = s.key === step;
            const reachable = Boolean(id);
            return (
              <li key={s.key} className={`ob-step ${isCurrent ? 'is-current' : ''} ${isDone ? 'is-done' : ''}`}>
                <button
                  type="button"
                  onClick={() => goto(s.key)}
                  disabled={!reachable}
                  aria-current={isCurrent ? 'step' : undefined}
                >
                  <span className="ob-step-dot" aria-hidden="true">
                    {isDone && !isCurrent ? (
                      <svg viewBox="0 0 16 16">
                        <path d="m3.5 8.5 3 3 6-7" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
                      </svg>
                    ) : (
                      i + 1
                    )}
                  </span>
                  <span className="ob-step-text">
                    <span className="ob-step-title">{s.title}</span>
                    <span className="ob-step-sum">
                      {summaries.get(s.key) ?? (isCurrent ? 'In progress' : reachable ? 'Not started' : 'After step one')}
                    </span>
                  </span>
                </button>
              </li>
            );
          })}
        </ol>

        <div className="ob-progress" aria-label={`${done.size} of ${STEPS.length} steps done`}>
          <div className="ob-progress-bar">
            <span style={{ width: `${(done.size / STEPS.length) * 100}%` }} />
          </div>
          <p>
            {done.size} of {STEPS.length} done
            {state?.tenant.status === 'ACTIVE' && <span className="pill pill-pass">Live</span>}
          </p>
        </div>
      </aside>

      <main className="ob-main">
        {/*
          One row: where you are, the step, its figures and the tools. The
          instructions sit behind "How to" - read once, then in the way - and
          open as a panel under the row.
        */}
        <header className="ob-head">
          <div className="ob-bar">
            <div className="ob-bar-title">
              <h1>{meta.title}</h1>
              <p className="ob-bar-sub">
                Step {index + 1} of {STEPS.length}
                {state && ` · ${state.tenant.shortName || state.tenant.name}`} · {meta.lede}
              </p>
            </div>
            {glance && (
              <ul className="ob-glance" aria-label="This step so far">
                {glance.map((g) => (
                  <li key={g.label} className={g.tone === 'warn' ? 'is-warn' : ''}>
                    <b>{g.n}</b> {g.label}
                  </li>
                ))}
              </ul>
            )}
            <div className="ob-head-tools">
              <SavedAgo at={savedAt} />
              <button
                type="button"
                className={`btn btn-ghost ob-help ${guide ? 'is-on' : ''}`}
                onClick={() => setGuide((v) => !v)}
                aria-expanded={guide}
                aria-controls="ob-guide"
              >
                <span aria-hidden="true">?</span> How to
              </button>
              <Link to="/platform" className="btn btn-ghost">
                Exit
              </Link>
            </div>
          </div>

          {guide && (
            <div className="ob-guide" id="ob-guide">
              <ol>
                {meta.todo.map((t) => (
                  <li key={t}>{t}</li>
                ))}
              </ol>
              {meta.note && <p className="ob-guide-note">{meta.note}</p>}
              <button type="button" className="ob-guide-close" onClick={() => setGuide(false)} aria-label="Close the instructions">
                ×
              </button>
            </div>
          )}
        </header>

        {!stepProps ? (
          <div className="ob-loading" role="status">
            <span className="spinner" aria-hidden="true" /> Loading…
          </div>
        ) : (
          <div className="ob-body" key={step}>
            {step === 'identity' && <IdentityStep {...stepProps} />}
            {step === 'academics' && <SimpleCoursesStep {...stepProps} />}
            {step === 'colleges' && <SimpleCollegesStep {...stepProps} />}
            {step === 'interests' && <InterestsStep {...stepProps} />}
            {step === 'features' && <FeaturesPending {...stepProps} />}
            {step === 'help' && <HelpStep {...stepProps} />}
            {step === 'people' && <PeopleStep {...stepProps} />}
            {step === 'review' && <ReviewStep {...stepProps} />}
          </div>
        )}
      </main>
    </div>
  );
}
