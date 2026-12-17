import { useEffect, useRef, useState } from 'react';
import { ApiError } from '../../api/client';
import {
  companyApi,
  MAX_PHOTOS,
  type CompanyPhoto,
  type CompanyProfile,
  type CompanySize,
} from '../../api/company';
import { ID_FIELDS, registrationApi, type IdField, type PublicRegistrationRules } from '../../api/registration';
import { showcaseApi, type CompanyPageView } from '../../api/showcase';
import { COMPANY_SIZES } from '../../components/CompanyFields';
import { useAuth } from '../../auth/AuthContext';
import CompanyPageLayers from '../shared/CompanyPageView';
import Frame from './Frame';
import { SETUP_CHANGED } from './setup';
import './company-settings.css';

const message = (e: unknown, fallback: string) => (e instanceof ApiError ? e.message : fallback);
const OTHER = '__other__';

/**
 * The company's page: what students read about it.
 *
 * Everything here is the company's to change, except what Apli.ai checked
 * before letting it reach students - the name, the registered name, the GSTIN
 * and the CIN. Those are shown, locked, with a way to ask for a change.
 * "Preview as a student" renders the very component students read.
 */
export default function CompanyProfilePage() {
  const { can } = useAuth();
  const mayEdit = can('company:profile');

  const [company, setCompany] = useState<CompanyProfile | null>(null);
  const [industries, setIndustries] = useState<{ id: string; name: string }[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [preview, setPreview] = useState<CompanyPageView | null>(null);
  const [showPreview, setShowPreview] = useState(false);

  // The form.
  const [headline, setHeadline] = useState('');
  const [about, setAbout] = useState('');
  const [whyJoin, setWhyJoin] = useState('');
  const [howWeHire, setHowWeHire] = useState('');
  const [logoUrl, setLogoUrl] = useState('');
  const [coverUrl, setCoverUrl] = useState('');
  const [photos, setPhotos] = useState<CompanyPhoto[]>([]);
  const [website, setWebsite] = useState('');
  const [careersUrl, setCareersUrl] = useState('');
  const [linkedinUrl, setLinkedinUrl] = useState('');
  const [industryId, setIndustryId] = useState('');
  const [industryOther, setIndustryOther] = useState('');
  const [sizeBand, setSizeBand] = useState<CompanySize | ''>('');
  const [foundedYear, setFoundedYear] = useState('');
  const [city, setCity] = useState('');
  const [state, setState] = useState('');
  const [address, setAddress] = useState('');
  const [pincode, setPincode] = useState('');
  const saved = useRef('');

  function take(c: CompanyProfile) {
    setCompany(c);
    setHeadline(c.headline ?? '');
    setAbout(c.about ?? '');
    setWhyJoin(c.whyJoin ?? '');
    setHowWeHire(c.howWeHire ?? '');
    setLogoUrl(c.logoUrl ?? '');
    setCoverUrl(c.coverUrl ?? '');
    setPhotos(c.photos ?? []);
    setWebsite(c.website ?? '');
    setCareersUrl(c.careersUrl ?? '');
    setLinkedinUrl(c.linkedinUrl ?? '');
    setIndustryId(c.industry?.id ?? (c.industryOther ? OTHER : ''));
    setIndustryOther(c.industryOther ?? '');
    setSizeBand(c.sizeBand ?? '');
    setFoundedYear(c.foundedYear ? String(c.foundedYear) : '');
    setCity(c.city ?? '');
    setState(c.state ?? '');
    setAddress(c.address ?? '');
    setPincode(c.pincode ?? '');
  }

  useEffect(() => {
    companyApi
      .overview()
      .then((o) => o.company && take(o.company))
      .catch((e) => setError(message(e, 'Could not load your company.')));
    registrationApi
      .options()
      .then((r) => setIndustries(r.industries))
      .catch(() => undefined);
  }, []);

  const body = {
    headline,
    about,
    whyJoin,
    howWeHire,
    logoUrl,
    coverUrl,
    photos,
    website,
    careersUrl,
    linkedinUrl,
    ...(industryId === OTHER ? { industryOther } : industryId ? { industryId } : {}),
    sizeBand,
    ...(foundedYear ? { foundedYear: Number(foundedYear) } : {}),
    city,
    state,
    address,
    pincode,
  };
  const snapshot = JSON.stringify(body);
  if (company && !saved.current) saved.current = snapshot;
  const dirty = Boolean(company) && snapshot !== saved.current;

  async function save() {
    setBusy('save');
    setError(null);
    setNotice(null);
    try {
      const c = await companyApi.saveProfile(body);
      take({ ...company!, ...c });
      saved.current = '';
      setNotice('Saved. Students see the new page now.');
      // The setup bar above moves on to the next step.
      window.dispatchEvent(new Event(SETUP_CHANGED));
      if (showPreview) setPreview(await showcaseApi.mine());
    } catch (e) {
      setError(message(e, 'Could not save.'));
    } finally {
      setBusy(null);
    }
  }

  async function togglePreview() {
    if (showPreview) {
      setShowPreview(false);
      return;
    }
    try {
      setPreview(await showcaseApi.mine());
      setShowPreview(true);
    } catch (e) {
      setError(message(e, 'Could not load the preview.'));
    }
  }

  async function upload(kind: 'logo' | 'cover' | 'photo', file: File | undefined) {
    if (!file) return;
    setBusy(kind);
    setError(null);
    try {
      const url = await companyApi.uploadImage(kind, file);
      if (kind === 'logo') setLogoUrl(url);
      else if (kind === 'cover') setCoverUrl(url);
      else setPhotos((p) => [...p, { url }].slice(0, MAX_PHOTOS));
    } catch (e) {
      setError(message(e, 'Could not upload that picture.'));
    } finally {
      setBusy(null);
    }
  }

  const steps = [
    { done: Boolean(logoUrl), label: 'A logo' },
    { done: headline.trim().length > 0, label: 'A one-line headline' },
    { done: about.trim().length >= 80, label: 'About you, in a few sentences' },
    { done: howWeHire.trim().length > 0, label: 'How you hire' },
    { done: photos.length > 0, label: 'At least one photo' },
  ];
  const ready = steps.filter((s) => s.done).length;

  return (
    <Frame>
      <section className="sa-hero is-short">
        <div className="sa-wrap sa-ov-head">
          <div>
            <p className="sa-eyebrow">Company page</p>
            <h1>
              What students <span className="sa-mark">read about you</span>
            </h1>
            <p className="sa-lede">
              Students look here before they apply. A clear page with a logo, a few photos and how you hire gets more
              good applicants.
            </p>
          </div>
          {company && (
            <button type="button" className="sa-btn is-ghost" onClick={() => void togglePreview()}>
              {showPreview ? 'Back to editing' : 'Preview as a student'}
            </button>
          )}
        </div>
      </section>

      <div className="sa-wrap sa-body cs">
        {error && <p className="sa-alert">{error}</p>}
        {notice && <p className="cs-notice" role="status">{notice}</p>}
        {!company && !error && <p className="sa-loading">Loading…</p>}

        {company && showPreview && preview && (
          <div className="cs-preview">
            <p className="cs-hint">This is exactly what a student sees. Save your changes first to see them here.</p>
            <CompanyPageLayers view={preview} />
          </div>
        )}

        {company && !showPreview && (
          <div className="cs-grid">
            <div className="cs-main">
              <Verified company={company} mayEdit={mayEdit} onChanged={(c) => setCompany(c)} />

              <fieldset className="cs-card" disabled={!mayEdit}>
                <legend>Pictures</legend>
                <div className="cs-pics">
                  <div className="cs-logo">
                    {logoUrl ? <img src={logoUrl} alt="Your logo" /> : <span>No logo yet</span>}
                    <label className="sa-btn is-ghost cs-upload">
                      {busy === 'logo' ? 'Uploading…' : logoUrl ? 'Change logo' : 'Upload logo'}
                      <input type="file" accept="image/png,image/jpeg,image/webp" onChange={(e) => void upload('logo', e.target.files?.[0])} />
                    </label>
                    <small>Square works best. PNG, JPG or WebP.</small>
                  </div>
                  <div className="cs-cover">
                    {coverUrl ? <img src={coverUrl} alt="Your cover" /> : <span>No cover picture</span>}
                    <div className="cs-row">
                      <label className="sa-btn is-ghost cs-upload">
                        {busy === 'cover' ? 'Uploading…' : coverUrl ? 'Change cover' : 'Upload cover'}
                        <input type="file" accept="image/png,image/jpeg,image/webp" onChange={(e) => void upload('cover', e.target.files?.[0])} />
                      </label>
                      {coverUrl && (
                        <button type="button" className="sa-quiet" onClick={() => setCoverUrl('')}>
                          Remove
                        </button>
                      )}
                    </div>
                    <small>Optional. A wide picture of your office or team.</small>
                  </div>
                </div>

                <h3 className="cs-sub">
                  Photos <i>{photos.length} of {MAX_PHOTOS}</i>
                </h3>
                <div className="cs-photos">
                  {photos.map((p, i) => (
                    <figure key={p.url + i}>
                      <img src={p.url} alt={p.caption ?? ''} />
                      <input
                        value={p.caption ?? ''}
                        maxLength={120}
                        placeholder="Caption (optional)"
                        onChange={(e) => setPhotos((l) => l.map((x, j) => (j === i ? { ...x, caption: e.target.value } : x)))}
                      />
                      <button type="button" className="sa-quiet" onClick={() => setPhotos((l) => l.filter((_, j) => j !== i))}>
                        Remove
                      </button>
                    </figure>
                  ))}
                  {photos.length < MAX_PHOTOS && (
                    <label className="cs-photo-add">
                      {busy === 'photo' ? 'Uploading…' : '+ Add a photo'}
                      <input type="file" accept="image/png,image/jpeg,image/webp" onChange={(e) => void upload('photo', e.target.files?.[0])} />
                    </label>
                  )}
                </div>
              </fieldset>

              <fieldset className="cs-card" disabled={!mayEdit}>
                <legend>In your words</legend>
                <Text label="Headline" hint="One line under your name." value={headline} onChange={setHeadline} max={140} placeholder="e.g. We move goods across India, on time" />
                <Text label="About you" hint="What you do, for whom, and where." value={about} onChange={setAbout} max={2000} rows={5} />
                <Text label="Why join you" hint="What a fresher learns and gets here." value={whyJoin} onChange={setWhyJoin} max={2000} rows={4} />
                <Text label="How you hire" hint="The rounds, and how long it takes." value={howWeHire} onChange={setHowWeHire} max={2000} rows={3} placeholder="e.g. An online test, then two interviews. You hear back within a week." />
              </fieldset>

              <fieldset className="cs-card" disabled={!mayEdit}>
                <legend>Facts</legend>
                <div className="cs-two">
                  <label className="cs-field">
                    <span>Industry</span>
                    <select value={industryId} onChange={(e) => setIndustryId(e.target.value)}>
                      <option value="">Choose one</option>
                      {industries.map((i) => (
                        <option key={i.id} value={i.id}>
                          {i.name}
                        </option>
                      ))}
                      <option value={OTHER}>Something else</option>
                    </select>
                  </label>
                  {industryId === OTHER ? (
                    <label className="cs-field">
                      <span>Your industry</span>
                      <input value={industryOther} maxLength={60} onChange={(e) => setIndustryOther(e.target.value)} />
                    </label>
                  ) : (
                    <span />
                  )}
                  <label className="cs-field">
                    <span>Size</span>
                    <select value={sizeBand} onChange={(e) => setSizeBand(e.target.value as CompanySize | '')}>
                      <option value="">Choose one</option>
                      {COMPANY_SIZES.map((s) => (
                        <option key={s.value} value={s.value}>
                          {s.label}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="cs-field">
                    <span>Year founded</span>
                    <input inputMode="numeric" maxLength={4} value={foundedYear} onChange={(e) => setFoundedYear(e.target.value.replace(/\D/g, ''))} />
                  </label>
                  <label className="cs-field">
                    <span>City</span>
                    <input value={city} onChange={(e) => setCity(e.target.value)} />
                  </label>
                  <label className="cs-field">
                    <span>State</span>
                    <input value={state} onChange={(e) => setState(e.target.value)} />
                  </label>
                </div>
                <label className="cs-field">
                  <span>Head office address</span>
                  <textarea rows={2} value={address} onChange={(e) => setAddress(e.target.value)} />
                </label>
                <label className="cs-field cs-narrow">
                  <span>PIN code</span>
                  <input inputMode="numeric" maxLength={6} value={pincode} onChange={(e) => setPincode(e.target.value.replace(/\D/g, ''))} />
                </label>
              </fieldset>

              <fieldset className="cs-card" disabled={!mayEdit}>
                <legend>Links</legend>
                <Link_ label="Website" value={website} onChange={setWebsite} placeholder="yourcompany.com" />
                <Link_ label="Careers page" value={careersUrl} onChange={setCareersUrl} placeholder="yourcompany.com/careers" />
                <Link_ label="LinkedIn" value={linkedinUrl} onChange={setLinkedinUrl} placeholder="linkedin.com/company/…" />
              </fieldset>
            </div>

            <aside className="cs-side">
              <div className="cs-card cs-sticky">
                <h3>Your page</h3>
                <p className="cs-hint">
                  {ready} of {steps.length} done
                </p>
                <ul className="cs-checks">
                  {steps.map((s) => (
                    <li key={s.label} className={s.done ? 'is-done' : ''}>
                      <span aria-hidden="true">{s.done ? '✓' : '○'}</span> {s.label}
                    </li>
                  ))}
                </ul>
                {mayEdit ? (
                  <button type="button" className="sa-btn cs-save" disabled={!dirty || busy !== null} onClick={() => void save()}>
                    {busy === 'save' ? 'Saving…' : dirty ? 'Save changes' : 'All saved'}
                  </button>
                ) : (
                  <p className="cs-hint">Only the account owner can change the company page.</p>
                )}
              </div>
            </aside>
          </div>
        )}
      </div>
    </Frame>
  );
}

/** What Apli.ai checked: the names, the kind of business and its registration numbers. Locked; changes are asked for. */
function Verified({ company, mayEdit, onChanged }: { company: CompanyProfile; mayEdit: boolean; onChanged: (c: CompanyProfile) => void }) {
  const [rules, setRules] = useState<PublicRegistrationRules | null>(null);
  const [asking, setAsking] = useState(false);
  const [form, setForm] = useState<Record<string, string>>({});
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const waiting = company.registrationChange;
  const current = company as unknown as Record<string, string | null | undefined>;

  useEffect(() => {
    registrationApi
      .options()
      .then((r) => setRules(r.registration))
      .catch(() => undefined);
  }, []);

  const typeName = (key: string | null | undefined) => (key ? (rules?.businessTypes.find((t) => t.key === key)?.name ?? key) : null);
  const label = (f: IdField) => rules?.fields[f]?.label ?? f.toUpperCase();
  /** The numbers worth showing for a kind of business: the ones it is asked for, and any already on record. */
  const shown = (typeKey: string | null | undefined, values: Record<string, string | null | undefined>) => {
    const type = rules?.businessTypes.find((t) => t.key === typeKey);
    return ID_FIELDS.filter((f) => values[f] || (type && type.fields[f] !== 'hidden'));
  };

  function open() {
    setForm({
      name: company.name,
      legalName: company.legalName ?? '',
      businessType: company.businessType ?? '',
      ...Object.fromEntries(ID_FIELDS.map((f) => [f, current[f] ?? ''])),
    });
    setFieldErrors({});
    setError(null);
    setAsking(true);
  }

  async function send() {
    setBusy(true);
    setError(null);
    setFieldErrors({});
    try {
      const fields = ['name', 'legalName', 'businessType', ...shown(form.businessType, form)];
      const data = Object.fromEntries(fields.map((k) => [k, (form[k] ?? '').trim()]).filter(([, v]) => v));
      const change = await companyApi.requestChange({ ...data, reason });
      onChanged({ ...company, registrationChange: change });
      setAsking(false);
      setReason('');
    } catch (e) {
      const byField = e instanceof ApiError ? (e.details as { fields?: Record<string, string> } | undefined)?.fields : undefined;
      if (byField) setFieldErrors(byField);
      setError(message(e, 'Could not send the request.'));
    } finally {
      setBusy(false);
    }
  }

  async function withdraw() {
    setBusy(true);
    try {
      await companyApi.withdrawChange();
      onChanged({ ...company, registrationChange: null });
    } catch (e) {
      setError(message(e, 'Could not withdraw it.'));
    } finally {
      setBusy(false);
    }
  }

  const rows: [string, string | null | undefined, string | undefined][] = [
    ['Name students see', company.name, waiting?.name],
    ['Registered name', company.legalName, waiting?.legalName],
    ['Kind of business', typeName(company.businessType), waiting?.businessType ? (typeName(waiting.businessType) ?? undefined) : undefined],
    ...shown(company.businessType, current).map(
      (f) => [label(f), current[f], (waiting as Record<string, string> | null | undefined)?.[f]] as [string, string | null | undefined, string | undefined],
    ),
  ];
  const askType = rules?.businessTypes.find((t) => t.key === form.businessType);

  return (
    <section className="cs-card cs-verified">
      <div className="cs-verified-head">
        <h3>
          Checked by Apli.ai
        </h3>
        {mayEdit && !waiting && !asking && (
          <button type="button" className="sa-quiet" onClick={open}>
            Ask to change these
          </button>
        )}
      </div>
      <p className="cs-hint">
        Apli.ai checked these before your company could reach students, so they can only change after Apli.ai checks
        again.
      </p>
      <dl className="cs-dl">
        {rows.map(([lbl, now, next]) => (
          <div key={lbl}>
            <dt>{lbl}</dt>
            <dd>
              {now || '—'}
              {next && <span className="cs-next"> → {next} (waiting)</span>}
            </dd>
          </div>
        ))}
      </dl>
      {waiting && (
        <div className="cs-waiting">
          <b>Waiting for Apli.ai.</b> Asked by {waiting.requestedBy} on{' '}
          {new Date(waiting.requestedAt).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}: “{waiting.reason}”
          {mayEdit && (
            <button type="button" className="sa-quiet" disabled={busy} onClick={() => void withdraw()}>
              Withdraw
            </button>
          )}
        </div>
      )}
      {asking && (
        <div className="cs-ask">
          <div className="cs-two">
            <label className="cs-field">
              <span>Name students see</span>
              <input value={form.name ?? ''} onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))} />
              {fieldErrors.name && <small className="cs-err">{fieldErrors.name}</small>}
            </label>
            <label className="cs-field">
              <span>Registered name</span>
              <input value={form.legalName ?? ''} onChange={(e) => setForm((f) => ({ ...f, legalName: e.target.value }))} />
            </label>
            <label className="cs-field">
              <span>Kind of business</span>
              <select value={form.businessType ?? ''} onChange={(e) => setForm((f) => ({ ...f, businessType: e.target.value }))}>
                <option value="">Choose one</option>
                {rules?.businessTypes.map((t) => (
                  <option key={t.key} value={t.key}>
                    {t.name}
                  </option>
                ))}
                {company.businessType && !rules?.businessTypes.some((t) => t.key === company.businessType) && (
                  <option value={company.businessType}>{typeName(company.businessType)}</option>
                )}
              </select>
              {fieldErrors.businessType && <small className="cs-err">{fieldErrors.businessType}</small>}
            </label>
            {shown(form.businessType, form).map((f) => (
              <label key={f} className="cs-field">
                <span>
                  {label(f)}
                  {askType?.fields[f] === 'optional' && <i>optional</i>}
                  {askType?.fields[f] === 'oneOf' && <i>one of these</i>}
                </span>
                <input value={form[f] ?? ''} maxLength={80} onChange={(e) => setForm((m) => ({ ...m, [f]: e.target.value.toUpperCase() }))} />
                {fieldErrors[f] ? <small className="cs-err">{fieldErrors[f]}</small> : rules && <small>It has {rules.fields[f].shape}.</small>}
              </label>
            ))}
          </div>
          <label className="cs-field">
            <span>Why is it changing?</span>
            <textarea rows={2} value={reason} placeholder="e.g. The company was renamed in March; the new certificate is ready to share." onChange={(e) => setReason(e.target.value)} />
          </label>
          {error && <p className="sa-alert">{error}</p>}
          <div className="cs-row">
            <button type="button" className="sa-btn" disabled={busy} onClick={() => void send()}>
              {busy ? 'Sending…' : 'Send to Apli.ai'}
            </button>
            <button type="button" className="sa-quiet" onClick={() => setAsking(false)}>
              Cancel
            </button>
          </div>
        </div>
      )}
    </section>
  );
}

function Text({
  label,
  hint,
  value,
  onChange,
  max,
  rows,
  placeholder,
}: {
  label: string;
  hint: string;
  value: string;
  onChange: (v: string) => void;
  max: number;
  rows?: number;
  placeholder?: string;
}) {
  return (
    <label className="cs-field">
      <span>
        {label} <i>{hint}</i>
      </span>
      {rows ? (
        <textarea rows={rows} maxLength={max} value={value} placeholder={placeholder} onChange={(e) => onChange(e.target.value)} />
      ) : (
        <input maxLength={max} value={value} placeholder={placeholder} onChange={(e) => onChange(e.target.value)} />
      )}
      {value.length > max * 0.8 && (
        <small>
          {value.length} / {max}
        </small>
      )}
    </label>
  );
}

/** A link box that adds https:// itself, so "yourcompany.com" just works. */
function Link_({ label, value, onChange, placeholder }: { label: string; value: string; onChange: (v: string) => void; placeholder: string }) {
  return (
    <label className="cs-field">
      <span>{label}</span>
      <input
        value={value}
        placeholder={placeholder}
        onChange={(e) => onChange(e.target.value)}
        onBlur={() => {
          const v = value.trim();
          if (v && !/^https?:\/\//i.test(v)) onChange(`https://${v}`);
        }}
      />
    </label>
  );
}
