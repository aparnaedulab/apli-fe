import { useEffect, useRef, useState, type CSSProperties, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import type { CountryCode } from 'libphonenumber-js';
import ApliLogo from '../../components/ApliLogo';
import { ApiError } from '../../api/client';
import {
  signupApi,
  type CollegeOption,
  type DegreeLevel,
  type SignupOptions,
} from '../../api/signup';
import { useAuth } from '../../auth/AuthContext';
import { prefersReducedMotion } from '../../lib/useReveal';
import { Field, Strength } from './parts';
import CityInput from './CityInput';
import { guessCountry, isValidMobile } from './phone';
import CountryCodePicker from './CountryCodePicker';
import './signup.css';

/**
 * Student sign-up for the work simulation portal.
 *
 * Open to every student: no college code, no invitation, no approval. Three
 * short steps, because each asks a different kind of question and a student
 * on a phone should only ever see a few fields at once:
 *
 *   1  You              name, email, a password, city, mobile (a country
 *                       code from the list and the number), date of birth,
 *                       gender
 *   2  Your studies     where (picked from the colleges on Apli.ai, or typed
 *                       in if theirs is not one), level, course (only that
 *                       level's), branch, batch, CGPA (optional)
 *   3  Your choice      up to three fields to try, what happens to their
 *                       details, and the terms
 *
 * Then they are signed in and sent to the simulations - the reason they came.
 *
 * The other half of the screen shows what they are joining, so the form is
 * never the only thing to look at.
 */

const STEPS = ['You', 'Your studies', 'Your choice'] as const;
const thisYear = new Date().getFullYear();
const OTHER_COURSE = '__other__';

/** How long a course runs when nobody has said: what most of each level take. */
const USUAL_YEARS: Record<DegreeLevel, number> = { DIPLOMA: 3, UG: 3, PG: 2, PHD: 4 };

/** Used only if the platform's own gender list cannot be loaded. */
const FALLBACK_GENDERS = ['Female', 'Male', 'Other', 'Prefer not to say'];

/** The ages a student can be: the same limits the server checks. */
const MIN_AGE = 14;
const MAX_AGE = 70;

/** A date this many years before today, as YYYY-MM-DD for the date picker. */
function yearsAgo(years: number) {
  const d = new Date();
  d.setFullYear(d.getFullYear() - years);
  return d.toISOString().slice(0, 10);
}

/** The latest date of birth allowed (at least 14 years old) and the earliest (at most 70). */
const LATEST_DOB = yearsAgo(MIN_AGE);
const EARLIEST_DOB = yearsAgo(MAX_AGE);
const TODAY = new Date().toISOString().slice(0, 10);

/** How far back a batch can go: alumni are welcome too. The server checks the same. */
const OLDEST_START = thisYear - 50;

/**
 * The academic year runs June to May, so in December 2026 the class
 * finishing in 2027 is in its final year. This is that finishing year.
 */
const FINISHING_NOW = new Date().getMonth() >= 5 ? thisYear + 1 : thisYear;

/**
 * Every batch a student can be in, newest first: still studying, in the
 * final year, or alumni who finished years ago. "2022 - 2026" for a
 * four-year course. Nobody joins a class that has not started yet.
 */
function batchesFor(years: number): { start: number; end: number }[] {
  const out: { start: number; end: number }[] = [];
  for (let start = FINISHING_NOW - 1; start >= OLDEST_START; start -= 1) {
    out.push({ start, end: start + years });
  }
  return out;
}

/** "Final year", "2 years to go" or "Alumni", by the academic year. */
function batchNote(end: number) {
  if (end < FINISHING_NOW) return 'Alumni';
  if (end === FINISHING_NOW) return 'Final year';
  const left = end - FINISHING_NOW;
  return `Studying · ${left} year${left === 1 ? '' : 's'} to go`;
}

interface Errors {
  [field: string]: string | undefined;
}

export default function StudentSignup() {
  const navigate = useNavigate();
  const { refresh } = useAuth();
  const [motion] = useState(() => !prefersReducedMotion());

  const [step, setStep] = useState(0);
  const [dir, setDir] = useState<'fwd' | 'back'>('fwd');

  // Step 1
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [city, setCity] = useState('');
  // India by default; the student can pick another code.
  const [phoneCountry, setPhoneCountry] = useState<CountryCode>('IN');
  // India, and the browser's country when that is somewhere else.
  const [suggestedCountries] = useState<CountryCode[]>(() => [...new Set<CountryCode>(['IN', guessCountry()])]);
  const [phone, setPhone] = useState('');
  const [dob, setDob] = useState('');
  const [gender, setGender] = useState('');

  // Step 2
  const [college, setCollege] = useState<CollegeOption | null>(null);
  const [notListed, setNotListed] = useState(false);
  const [otherCollege, setOtherCollege] = useState('');
  const [options, setOptions] = useState<SignupOptions>({
    courses: [],
    genders: [],
    degreeLevels: [],
    interests: [],
  });
  const [level, setLevel] = useState<DegreeLevel | ''>('');
  const [branch, setBranch] = useState('');
  const [course, setCourse] = useState('');
  const [otherCourse, setOtherCourse] = useState('');
  /** The batch, by the year they joined. */
  const [startYear, setStartYear] = useState<number | ''>('');
  const [cgpa, setCgpa] = useState('');

  // Only the chosen level's courses; one with no level yet is offered at every level.
  const courses = options.courses.filter((c) => !level || !c.level || c.level === level);
  const picked = options.courses.find((c) => c.name === course);
  const courseYears = picked?.years ?? (level ? USUAL_YEARS[level] : 4);
  const batches = batchesFor(courseYears);
  const batch = batches.find((b) => b.start === startYear);
  const genders = options.genders.length ? options.genders : FALLBACK_GENDERS;

  // Step 3
  const [interests, setInterests] = useState<string[]>([]);
  // "Other": a field of their own that the list does not have. It counts
  // towards the three.
  const [otherOn, setOtherOn] = useState(false);
  const [otherInterest, setOtherInterest] = useState('');
  const interestCount = interests.length + (otherOn ? 1 : 0);
  const [agree, setAgree] = useState(false);

  const [errors, setErrors] = useState<Errors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [welcome, setWelcome] = useState<string | null>(null);

  useEffect(() => {
    signupApi
      .options()
      .then(setOptions)
      .catch(() => undefined);
  }, []);

  /** Checks only the current step, so a student is never told off for what is ahead. */
  function check(at: number): Errors {
    const e: Errors = {};
    if (at === 0) {
      if (fullName.trim().length < 2) e.fullName = 'Enter your full name.';
      if (!/^\S+@\S+\.\S+$/.test(email.trim())) e.email = 'Enter a valid email address.';
      if (password.length < 10) e.password = 'Use at least 10 characters.';
      if (city.trim().length < 2) e.city = 'Enter the city you live in.';
      if (!phone.trim()) e.phone = 'Enter your mobile number.';
      else if (!isValidMobile(phone, phoneCountry)) e.phone = 'Enter a valid mobile number for that country.';
      if (!dob) e.dateOfBirth = 'Enter your date of birth.';
      else if (dob >= TODAY) e.dateOfBirth = 'Your date of birth cannot be today or in the future.';
      else if (dob > LATEST_DOB) e.dateOfBirth = `You need to be at least ${MIN_AGE} years old to sign up.`;
      else if (dob < EARLIEST_DOB) e.dateOfBirth = 'Check the year - that is more than 70 years ago.';
      if (!gender) e.gender = 'Choose one, or “Prefer not to say”.';
    }
    if (at === 1) {
      if (!college && !(notListed && otherCollege.trim().length >= 3)) {
        e.college = notListed ? 'Type the name of your college.' : 'Pick your college, or say it is not listed.';
      }
      if (!level) e.level = 'Choose your level of study.';
      if (!course) e.course = 'Choose your course.';
      else if (course === OTHER_COURSE && otherCourse.trim().length < 2) e.course = 'Type your course.';
      if (!batch) e.startYear = 'Pick your batch.';
      if (cgpa.trim() && !(Number(cgpa) >= 0 && Number(cgpa) <= 10)) e.cgpa = 'A CGPA is between 0 and 10.';
    }
    if (at === 2 && otherOn && otherInterest.trim().length < 2) e.interests = 'Type the field you would like to try, or untick Other.';
    if (at === 2 && !agree) e.agree = 'Agree to the terms to create your account.';
    return e;
  }

  function next() {
    const e = check(step);
    setErrors(e);
    if (Object.keys(e).length > 0) return;
    setDir('fwd');
    setStep((s) => Math.min(s + 1, STEPS.length - 1));
  }

  function back() {
    setErrors({});
    setFormError(null);
    setDir('back');
    setStep((s) => Math.max(s - 1, 0));
  }

  async function submit(ev: FormEvent) {
    ev.preventDefault();
    if (step < STEPS.length - 1) {
      next();
      return;
    }
    const e = check(2);
    setErrors(e);
    if (Object.keys(e).length > 0 || saving) return;

    setSaving(true);
    setFormError(null);
    try {
      await signupApi.student({
        fullName: fullName.trim(),
        email: email.trim(),
        password,
        collegeId: college?.source === 'partner' ? college.id : undefined,
        listingId: college?.source === 'listing' ? college.id : undefined,
        otherCollege: college ? undefined : otherCollege.trim(),
        course: course === OTHER_COURSE ? otherCourse.trim() : course,
        degreeLevel: level as DegreeLevel,
        specialisation: branch.trim() || undefined,
        city: city.trim(),
        phoneCountry,
        phone: phone.trim(),
        gender,
        dateOfBirth: dob,
        cgpa: cgpa.trim() ? Number(cgpa) : undefined,
        interests: otherOn && otherInterest.trim() ? [...interests, otherInterest.trim()] : interests,
        startYear: batch!.start,
        graduationYear: batch!.end,
        agree: true,
      });
      await refresh();
      setWelcome(fullName.trim().split(/\s+/)[0] ?? '');
    } catch (err) {
      setSaving(false);
      if (err instanceof ApiError) {
        // Send the student back to the step that holds the problem.
        const fieldErrors: Errors = {};
        const alias: Record<string, string> = {
          collegeId: 'college',
          listingId: 'college',
          degreeLevel: 'level',
          specialisation: 'branch',
          graduationYear: 'startYear',
        };
        for (const f of err.fields ?? []) fieldErrors[alias[f.path] ?? f.path] = f.message;
        if (err.code === 'CONFLICT') fieldErrors.email = err.message;
        setErrors(fieldErrors);
        const onStep = (fields: string[]) => fields.some((f) => fieldErrors[f]);
        if (onStep(['fullName', 'email', 'password', 'city', 'phone', 'dateOfBirth', 'gender'])) setStep(0);
        else if (onStep(['college', 'level', 'course', 'branch', 'startYear', 'cgpa'])) setStep(1);
        setFormError(Object.keys(fieldErrors).length ? null : err.message);
      } else {
        setFormError('Could not create your account. Check your connection and try again.');
      }
    }
  }

  return (
    <div className={`su ${motion ? 'is-motion' : ''}`}>
      <aside className="su-side" aria-hidden="true">
        <Link to="/" className="su-brand" tabIndex={-1}>
          <ApliLogo className="su-brand-logo" />
        </Link>
        <SidePreview step={step} done={welcome !== null} />
      </aside>

      <main className="su-main">
        <header className="su-top">
          <Link to="/" className="su-brand su-brand-mobile" aria-label="Apli.ai, home">
            <ApliLogo className="su-brand-logo" />
          </Link>
          <p>
            Already have an account? <Link to="/login">Sign in</Link>
          </p>
        </header>

        {welcome !== null ? (
          <Welcome name={welcome} onGo={() => navigate('/student', { replace: true })} />
        ) : (
          <form className="su-form" onSubmit={submit} noValidate>
            <div className="su-head">
              <p className="su-eyebrow">Free for every student</p>
              <h1>Create your account</h1>
            </div>

            <ol className="su-progress" aria-label="Sign-up steps">
              {STEPS.map((s, i) => (
                <li
                  key={s}
                  className={i < step ? 'is-done' : i === step ? 'is-now' : ''}
                  aria-current={i === step ? 'step' : undefined}
                >
                  <span className="su-progress-dot">{i < step ? '✓' : i + 1}</span>
                  <span className="su-progress-label">{s}</span>
                </li>
              ))}
            </ol>

            {formError && (
              <p className="su-alert" role="alert">
                {formError}
              </p>
            )}

            <div className={`su-step is-${dir}`} key={step}>
              {step === 0 && (
                <>
                  <Field id="su-name" label="Full name" error={errors.fullName}>
                    <input
                      id="su-name"
                      autoComplete="name"
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      placeholder="As it should appear on your certificates"
                      autoFocus
                    />
                  </Field>
                  <Field id="su-email" label="Email" error={errors.email}>
                    <input
                      id="su-email"
                      type="email"
                      autoComplete="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="you@example.com"
                    />
                  </Field>
                  <Field id="su-password" label="Password" error={errors.password} hint="At least 10 characters.">
                    <span className="su-password">
                      <input
                        id="su-password"
                        type={showPassword ? 'text' : 'password'}
                        autoComplete="new-password"
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                      />
                      <button type="button" onClick={() => setShowPassword((v) => !v)}>
                        {showPassword ? 'Hide' : 'Show'}
                      </button>
                    </span>
                    <Strength password={password} />
                  </Field>
                  <Field id="su-city" label="City you live in" error={errors.city}>
                    <CityInput id="su-city" value={city} onChange={setCity} />
                  </Field>
                  <Field id="su-phone" label="Mobile" error={errors.phone}>
                    <div className="su-phone">
                      <CountryCodePicker value={phoneCountry} onChange={setPhoneCountry} suggested={suggestedCountries} />
                      <input
                        id="su-phone"
                        type="tel"
                        inputMode="tel"
                        autoComplete="tel-national"
                        value={phone}
                        onChange={(e) => setPhone(e.target.value)}
                        placeholder="Mobile number"
                      />
                    </div>
                  </Field>
                  <div className="su-row">
                    <Field id="su-dob" label="Date of birth" error={errors.dateOfBirth}>
                      <input
                        id="su-dob"
                        type="date"
                        autoComplete="bday"
                        min={EARLIEST_DOB}
                        max={LATEST_DOB}
                        value={dob}
                        onChange={(e) => setDob(e.target.value)}
                      />
                    </Field>
                    <Field id="su-gender" label="Gender" error={errors.gender}>
                      <select id="su-gender" value={gender} onChange={(e) => setGender(e.target.value)}>
                        <option value="">Choose…</option>
                        {genders.map((g) => (
                          <option key={g} value={g}>
                            {g}
                          </option>
                        ))}
                      </select>
                    </Field>
                  </div>
                </>
              )}

              {step === 1 && (
                <>
                  <Field id="su-college" label="Where do you study?" error={errors.college}>
                    {notListed ? (
                      <input
                        id="su-college"
                        value={otherCollege}
                        onChange={(e) => setOtherCollege(e.target.value)}
                        placeholder="Your college's full name"
                        autoFocus
                      />
                    ) : (
                      <CollegePicker value={college} onChange={setCollege} />
                    )}
                    <button
                      type="button"
                      className="su-link"
                      onClick={() => {
                        setNotListed((v) => !v);
                        setCollege(null);
                        setErrors((e) => ({ ...e, college: undefined }));
                      }}
                    >
                      {notListed ? 'Search the list instead' : 'My college is not listed'}
                    </button>
                  </Field>

                  <Field id="su-level" label="Level of study" error={errors.level}>
                    <div className="su-levels" role="radiogroup" aria-label="Level of study">
                      {options.degreeLevels.map((l) => (
                        <button
                          key={l.key}
                          type="button"
                          role="radio"
                          aria-checked={level === l.key}
                          className={level === l.key ? 'is-on' : ''}
                          onClick={() => {
                            setLevel(l.key);
                            const c = options.courses.find((x) => x.name === course);
                            if (c?.level && c.level !== l.key) setCourse('');
                            setStartYear('');
                          }}
                        >
                          {l.label}
                        </button>
                      ))}
                    </div>
                  </Field>

                  <Field id="su-course" label="Course" error={errors.course}>
                    <Pick
                      id="su-course"
                      value={course}
                      disabled={!level}
                      placeholder={level ? 'Choose your course' : 'Choose your level first'}
                      search
                      searchLabel="Search courses"
                      options={[
                        ...courses.map((c) => ({ value: c.name, label: c.name })),
                        { value: OTHER_COURSE, label: 'Something else', sub: 'Type your course in the next box' },
                      ]}
                      onChange={(v) => {
                        setCourse(v);
                        setStartYear('');
                      }}
                    />
                  </Field>
                  {course === OTHER_COURSE && (
                    <Field id="su-course-other" label="Your course" error={errors.course}>
                      <input
                        id="su-course-other"
                        value={otherCourse}
                        onChange={(e) => setOtherCourse(e.target.value)}
                        placeholder="For example, B.Des or BBA"
                      />
                    </Field>
                  )}
                  <Field id="su-branch" label="Branch or main subject" error={errors.branch} optional>
                    <input
                      id="su-branch"
                      value={branch}
                      onChange={(e) => setBranch(e.target.value)}
                      // The chosen course's usual branches, offered as the student types;
                      // anything else can still be typed.
                      list={picked?.specialisations?.length ? 'su-branch-list' : undefined}
                      autoComplete="off"
                      placeholder={
                        picked?.specialisations?.length
                          ? `For example, ${picked.specialisations.slice(0, 2).join(' or ')}`
                          : 'For example, Computer Science or Economics'
                      }
                    />
                    {picked?.specialisations?.length ? (
                      <datalist id="su-branch-list">
                        {picked.specialisations.map((s) => (
                          <option key={s} value={s} />
                        ))}
                      </datalist>
                    ) : null}
                  </Field>
                  <div className="su-row">
                    <Field id="su-batch" label="Batch" error={errors.startYear}>
                      <Pick
                        id="su-batch"
                        value={startYear === '' ? '' : String(startYear)}
                        disabled={!course}
                        placeholder={course ? 'Joined – finishing' : 'Choose your course first'}
                        options={batches.map((b) => ({
                          value: String(b.start),
                          label: `${b.start} – ${b.end}`,
                          sub: batchNote(b.end),
                        }))}
                        search
                        searchLabel="Type a year, e.g. 2018"
                        onChange={(v) => setStartYear(v ? Number(v) : '')}
                      />
                    </Field>
                    <Field id="su-cgpa" label="CGPA" error={errors.cgpa} optional hint="Your college will verify this.">
                      <input
                        id="su-cgpa"
                        type="number"
                        inputMode="decimal"
                        min={0}
                        max={10}
                        step={0.01}
                        value={cgpa}
                        onChange={(e) => setCgpa(e.target.value)}
                        placeholder="Out of 10, e.g. 8.2"
                      />
                    </Field>
                  </div>
                </>
              )}

              {step === 2 && (
                <>
                  {options.interests.length > 0 && (
                    <div className="su-field">
                      <span className="su-label">
                        What would you like to try? <span className="su-optional">Pick up to 3</span>
                      </span>
                      <div className="su-interests" role="group" aria-label="Fields you would like to try">
                        {options.interests.map((i) => {
                          const on = interests.includes(i);
                          const full = !on && interestCount >= 3;
                          return (
                            <button
                              key={i}
                              type="button"
                              aria-pressed={on}
                              disabled={full}
                              className={on ? 'is-on' : ''}
                              onClick={() => setInterests((list) => (on ? list.filter((x) => x !== i) : [...list, i]))}
                            >
                              {on ? '✓ ' : ''}
                              {i}
                            </button>
                          );
                        })}
                        <button
                          type="button"
                          aria-pressed={otherOn}
                          disabled={!otherOn && interestCount >= 3}
                          className={otherOn ? 'is-on' : ''}
                          onClick={() => {
                            setOtherOn((v) => !v);
                            setErrors((e) => ({ ...e, interests: undefined }));
                          }}
                        >
                          {otherOn ? '✓ ' : ''}Other
                        </button>
                      </div>
                      {otherOn && (
                        <input
                          id="su-interest-other"
                          className="su-interest-other"
                          value={otherInterest}
                          onChange={(e) => setOtherInterest(e.target.value)}
                          placeholder="Which field? e.g. Architecture, Journalism"
                          maxLength={40}
                          aria-label="The field you would like to try"
                          aria-invalid={Boolean(errors.interests)}
                          autoFocus
                        />
                      )}
                      {errors.interests && <span className="su-error">{errors.interests}</span>}
                      <span className="su-hint">We show you simulations in these first. You can try anything.</span>
                    </div>
                  )}

                  <ul className="su-promises">
                    <li>
                      <b>Your profile is private.</b>
                      <span>No company sees your details until you choose to share them.</span>
                    </li>
                    <li>
                      <b>You choose, company by company.</b>
                      <span>Share with one, keep it from another, and change your mind whenever you like.</span>
                    </li>
                    <li>
                      <b>Free, always.</b>
                      <span>You will never be asked to pay for a simulation or a certificate.</span>
                    </li>
                  </ul>
                  <label className={`su-check ${errors.agree ? 'has-error' : ''}`} htmlFor="su-agree">
                    <input id="su-agree" type="checkbox" checked={agree} onChange={(e) => setAgree(e.target.checked)} />
                    <span>
                      I agree to the terms of use and the privacy notice, and I am a student or a recent graduate.
                    </span>
                  </label>
                  {errors.agree && <p className="su-error">{errors.agree}</p>}
                </>
              )}
            </div>

            <div className="su-actions">
              {step > 0 && (
                <button type="button" className="su-btn su-btn-ghost" onClick={back} disabled={saving}>
                  Back
                </button>
              )}
              <button type="submit" className="su-btn su-btn-primary" disabled={saving}>
                {step < STEPS.length - 1 ? 'Continue' : saving ? 'Creating your account…' : 'Create my account'}
              </button>
            </div>

            <p className="su-foot">
              Joining as a company? <Link to="/register/company">Partner with us</Link>
            </p>
          </form>
        )}
      </main>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* Pieces                                                                      */
/* -------------------------------------------------------------------------- */

/**
 * A dropdown in the same look as "Where do you study?": a box that opens a
 * list, with a search on top once the list is long enough to need one.
 */
function Pick({
  id,
  value,
  options,
  onChange,
  placeholder,
  disabled,
  searchLabel = 'Search',
  search,
}: {
  id: string;
  value: string;
  options: { value: string; label: string; sub?: string }[];
  onChange: (v: string) => void;
  placeholder: string;
  disabled?: boolean;
  searchLabel?: string;
  /** Always show the search box; otherwise only when the list is long. */
  search?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState('');
  const [active, setActive] = useState(0);
  const box = useRef<HTMLDivElement>(null);
  const list = useRef<HTMLUListElement>(null);
  const current = options.find((o) => o.value === value);
  const searchable = search || options.length > 8;
  const shown = q.trim() ? options.filter((o) => o.label.toLowerCase().includes(q.trim().toLowerCase())) : options;

  useEffect(() => {
    if (!open) return;
    const away = (e: MouseEvent) => {
      if (!box.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', away);
    return () => document.removeEventListener('mousedown', away);
  }, [open]);

  useEffect(() => {
    list.current?.querySelector('.is-active')?.scrollIntoView({ block: 'nearest' });
  }, [active, open]);

  function openList() {
    setQ('');
    setActive(Math.max(0, options.findIndex((o) => o.value === value)));
    setOpen(true);
  }

  function choose(v: string) {
    onChange(v);
    setOpen(false);
  }

  function keys(e: React.KeyboardEvent) {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (!open) return openList();
      setActive((a) => Math.min(a + 1, shown.length - 1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActive((a) => Math.max(a - 1, 0));
    } else if (e.key === 'Enter' && open) {
      e.preventDefault();
      if (shown[active]) choose(shown[active].value);
    } else if (e.key === 'Escape') {
      setOpen(false);
    }
  }

  return (
    <div className="su-cc su-cp" ref={box}>
      <button
        id={id}
        type="button"
        className={`su-cc-btn su-cp-btn is-plain ${current ? 'has-value' : ''}`}
        aria-haspopup="listbox"
        aria-expanded={open}
        disabled={disabled}
        onClick={() => (open ? setOpen(false) : openList())}
        onKeyDown={searchable && open ? undefined : keys}
      >
        <span className={`su-cp-text ${current ? '' : 'is-placeholder'}`}>{current ? <b>{current.label}</b> : placeholder}</span>
        <span className="su-cc-caret" aria-hidden="true">
          ▾
        </span>
      </button>
      {open && (
        <div className="su-cc-pop su-cp-pop">
          {searchable && (
            <input
              autoFocus
              className="su-cc-search"
              value={q}
              placeholder={searchLabel}
              aria-label={searchLabel}
              autoComplete="off"
              onChange={(e) => {
                setQ(e.target.value);
                setActive(0);
              }}
              onKeyDown={keys}
            />
          )}
          <ul className="su-cc-list su-cp-list" role="listbox" ref={list}>
            {shown.length === 0 && <li className="su-cc-empty">Nothing matches “{q.trim()}”.</li>}
            {shown.map((o, i) => (
              <li
                key={o.value}
                role="option"
                aria-selected={o.value === value}
                className={[i === active ? 'is-active' : '', o.value === value ? 'is-on' : ''].join(' ')}
                onMouseDown={(e) => {
                  e.preventDefault();
                  choose(o.value);
                }}
                onMouseEnter={() => setActive(i)}
              >
                <span className="su-cp-text">
                  <b>{o.label}</b>
                  {o.sub && <i>{o.sub}</i>}
                </span>
                {o.value === value && (
                  <span className="su-cp-tick" aria-hidden="true">
                    ✓
                  </span>
                )}
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

/** Two capital letters for a college's tile: "Shivneri Institute of Technology" -> "SI". */
function initials(name: string) {
  return (
    name
      .split(/\s+/)
      .filter((w) => /^[A-Z]/.test(w))
      .slice(0, 2)
      .map((w) => w[0])
      .join('') || name.slice(0, 2).toUpperCase()
  );
}

/**
 * "Where do you study?" as a dropdown, built like the country code picker.
 *
 * Closed, it shows the college picked (or "Choose your college"). Open, the
 * colleges on Apli.ai are listed straight away with a search box on top;
 * typing two letters searches every college the platform knows, by name or
 * city.
 */
function CollegePicker({
  value,
  onChange,
}: {
  value: CollegeOption | null;
  onChange: (c: CollegeOption | null) => void;
}) {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState('');
  const [results, setResults] = useState<CollegeOption[]>([]);
  const [busy, setBusy] = useState(false);
  const [active, setActive] = useState(0);
  const latest = useRef(0);
  const box = useRef<HTMLDivElement>(null);
  const list = useRef<HTMLUListElement>(null);
  const searching = q.trim().length >= 2;

  // Before two letters the server offers the partner colleges, so the list is never empty when opened.
  useEffect(() => {
    if (!open) return;
    const text = searching ? q.trim() : '';
    const ticket = ++latest.current;
    setBusy(true);
    const t = window.setTimeout(() => {
      signupApi
        .colleges(text)
        .then((r) => {
          if (ticket === latest.current) {
            setResults(r);
            setActive(0);
          }
        })
        .catch(() => ticket === latest.current && setResults([]))
        .finally(() => ticket === latest.current && setBusy(false));
    }, searching ? 220 : 0);
    return () => window.clearTimeout(t);
  }, [q, searching, open]);

  // Close on a click anywhere else.
  useEffect(() => {
    if (!open) return;
    const away = (e: MouseEvent) => {
      if (!box.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', away);
    return () => document.removeEventListener('mousedown', away);
  }, [open]);

  // Keep the highlighted row in view while arrowing through the list.
  useEffect(() => {
    list.current?.querySelector('.is-active')?.scrollIntoView({ block: 'nearest' });
  }, [active, open]);

  function openList() {
    setQ('');
    setActive(0);
    setOpen(true);
  }

  function choose(c: CollegeOption) {
    onChange(c);
    setOpen(false);
  }

  return (
    <div className="su-cc su-cp" ref={box}>
      <button
        id="su-college"
        type="button"
        className={`su-cc-btn su-cp-btn ${value ? 'has-value' : ''}`}
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={() => (open ? setOpen(false) : openList())}
        onKeyDown={(e) => {
          if (e.key === 'ArrowDown' && !open) {
            e.preventDefault();
            openList();
          }
        }}
      >
        {value ? (
          <>
            <span className="su-chosen-tile" aria-hidden="true">
              {initials(value.name)}
            </span>
            <span className="su-cp-text">
              <b>{value.name}</b>
              <i>{[value.city, value.institution].filter(Boolean).join(' · ')}</i>
            </span>
          </>
        ) : (
          <span className="su-cp-text is-placeholder">Choose your college</span>
        )}
        <span className="su-cc-caret" aria-hidden="true">
          ▾
        </span>
      </button>

      {open && (
        <div className="su-cc-pop su-cp-pop">
          <div className="su-cp-search">
            <input
              autoFocus
              className="su-cc-search"
              value={q}
              placeholder="Search by college name or city"
              aria-label="Search colleges"
              aria-controls="su-college-list"
              autoComplete="off"
              onChange={(e) => setQ(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'ArrowDown') {
                  e.preventDefault();
                  setActive((a) => Math.min(a + 1, results.length - 1));
                } else if (e.key === 'ArrowUp') {
                  e.preventDefault();
                  setActive((a) => Math.max(a - 1, 0));
                } else if (e.key === 'Enter') {
                  e.preventDefault();
                  if (results[active]) choose(results[active]);
                } else if (e.key === 'Escape') {
                  e.preventDefault();
                  setOpen(false);
                }
              }}
            />
            {busy && <span className="su-spinner" aria-hidden="true" />}
          </div>
          {!searching && results.length > 0 && <p className="su-cp-label">Colleges on Apli.ai</p>}
          <ul className="su-cc-list su-cp-list" id="su-college-list" role="listbox" ref={list}>
            {results.length === 0 && !busy && (
              <li className="su-cc-empty">
                {searching ? `No college matches “${q.trim()}”. Try another spelling, or choose “My college is not listed”.` : 'Type to search for your college.'}
              </li>
            )}
            {results.map((c, i) => (
              <li
                key={c.id}
                id={`su-college-${c.id}`}
                role="option"
                aria-selected={value?.id === c.id}
                className={[i === active ? 'is-active' : '', value?.id === c.id ? 'is-on' : ''].join(' ')}
                onMouseDown={(e) => {
                  e.preventDefault();
                  choose(c);
                }}
                onMouseEnter={() => setActive(i)}
              >
                <span className="su-cp-tile" aria-hidden="true">
                  {initials(c.name)}
                </span>
                <span className="su-cp-text">
                  <b>{c.name}</b>
                  <i>{[c.city, c.institution].filter(Boolean).join(' · ')}</i>
                </span>
                {value?.id === c.id && <span className="su-cp-tick" aria-hidden="true">✓</span>}
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

/**
 * The other half of the screen: what the student is joining. It follows the
 * form - step one shows simulations to choose from, step two the tasks,
 * step three the certificate and who sees it - so the picture always answers
 * "why am I filling this in?".
 */
function SidePreview({ step, done }: { step: number; done: boolean }) {
  const scenes = [
    {
      title: 'Real work from real companies',
      body: 'A few hours of tasks set by the team that does the job.',
    },
    {
      title: 'Done at your own pace',
      body: 'Save as you go, finish over a few evenings, explain it on a short call.',
    },
    {
      title: 'Proof you control',
      body: 'A certificate anyone can verify, shared only with the companies you choose.',
    },
  ];
  const at = done ? 2 : step;
  const scene = scenes[at]!;

  return (
    <div className="su-preview">
      <div className="su-scene" key={at}>
        {at === 0 && (
          <div className="su-cards">
            {[
              ['IS', 'Software Engineering', 'Indus Systems · 5 hrs', 'blue'],
              ['NA', 'Data Analytics', 'Northwind Analytics · 4 hrs', 'green'],
              ['ZL', 'Product Design', 'Zenith Labs · 4 hrs', 'violet'],
            ].map(([tile, title, meta, tone], i) => (
              <div key={title} className="su-mini" style={{ '--i': i } as CSSProperties}>
                <span className={`su-tile is-${tone}`}>{tile}</span>
                <span>
                  <b>{title}</b>
                  <i>{meta}</i>
                </span>
              </div>
            ))}
          </div>
        )}
        {at === 1 && (
          <div className="su-mini su-tasks">
            <b>Your tasks</b>
            {['Read the brief from the team', 'Build and test the endpoint', 'Explain it on a 10-minute call'].map(
              (t, i) => (
                <span key={t} className={i < 2 ? 'is-done' : ''} style={{ '--i': i } as CSSProperties}>
                  {t}
                </span>
              ),
            )}
          </div>
        )}
        {at === 2 && (
          <div className="su-cert-wrap">
            <div className="su-mini su-cert">
              <span className="su-cert-label">Certificate</span>
              <b>Software Engineering</b>
              <i>Indus Systems · verified by code</i>
              <span className="su-cert-seal">✓</span>
            </div>
            <div className="su-share">
              <span className="is-on">Indus Systems</span>
              <span>Harbour Fintech</span>
              <span className="is-on">Zenith Labs</span>
            </div>
          </div>
        )}
      </div>
      <h2>{scene.title}</h2>
      <p>{scene.body}</p>
      <p className="su-sample">Sample companies from the demo.</p>
    </div>
  );
}

function Welcome({ name, onGo }: { name: string; onGo: () => void }) {
  return (
    <div className="su-welcome" role="status">
      <span className="su-burst" aria-hidden="true">
        {Array.from({ length: 10 }, (_, i) => (
          <i key={i} style={{ '--i': i } as CSSProperties} />
        ))}
        <b>✓</b>
      </span>
      <h1>Welcome{name ? `, ${name}` : ''}.</h1>
      <p>Your account is ready. Pick your first work simulation - most take a few hours.</p>
      <button type="button" className="su-btn su-btn-primary su-btn-lg" onClick={onGo} autoFocus>
        Browse simulations
      </button>
    </div>
  );
}
