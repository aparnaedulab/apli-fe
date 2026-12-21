import { useEffect, useState, type ChangeEvent, type FormEvent } from 'react';
import CampusLayout from './CampusLayout';
import { ApiError } from '../../api/client';
import { useAuth } from '../../auth/AuthContext';
import { collegePortalApi, type CollegePortal, type PortalForm } from '../../api/collegePortal';
import { monogram } from '../../lib/brand';
import './portal.css';

/**
 * The college's own sign-in page, /c/<address>: its name, logo and colour,
 * and the placement cell's contact. The officer sets it up and decides when
 * it goes live.
 */

const toForm = (c: CollegePortal): PortalForm => ({
  portalSlug: c.portalSlug ?? c.suggestedSlug,
  portalLive: c.portalLive,
  logoUrl: c.logoUrl ?? '',
  brandColor: c.brandColor ?? '',
  tagline: c.tagline ?? '',
  supportEmail: c.supportEmail ?? '',
  supportPhone: c.supportPhone ?? '',
  officeHours: c.officeHours ?? '',
});

export default function CampusPortal() {
  const { can } = useAuth();
  const canEdit = can('team:manage');
  const [college, setCollege] = useState<CollegePortal | null>(null);
  const [form, setForm] = useState<PortalForm | null>(null);
  const [error, setError] = useState('');
  const [saved, setSaved] = useState(false);
  const [busy, setBusy] = useState(false);
  const [uploading, setUploading] = useState(false);

  useEffect(() => {
    collegePortalApi
      .get()
      .then((c) => {
        setCollege(c);
        setForm(toForm(c));
      })
      .catch((e) => setError(e instanceof ApiError ? e.message : 'Could not load your portal.'));
  }, []);

  const set = <K extends keyof PortalForm>(k: K, v: PortalForm[K]) => {
    setSaved(false);
    setForm((f) => (f ? { ...f, [k]: v } : f));
  };

  async function upload(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setUploading(true);
    setError('');
    try {
      set('logoUrl', (await collegePortalApi.logo(file)).url);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'That upload did not work.');
    } finally {
      setUploading(false);
    }
  }

  async function save(e: FormEvent, live?: boolean) {
    e.preventDefault();
    if (!form) return;
    setBusy(true);
    setError('');
    try {
      const c = await collegePortalApi.save(live === undefined ? form : { ...form, portalLive: live });
      setCollege(c);
      setForm(toForm(c));
      setSaved(true);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not save it.');
    } finally {
      setBusy(false);
    }
  }

  const colour = form?.brandColor || college?.tenant.brandColor || '#1d3b8b';
  const address = form ? `${window.location.origin}/c/${form.portalSlug}` : '';

  return (
    <CampusLayout>
      <header className="page-head">
        <div>
          <p className="eyebrow">Placement cell</p>
          <h1>Your portal</h1>
          <p className="page-lede">
            Your college’s own sign-in page, with your name, logo and colour and your placement cell’s contact details. Print the address on
            notices and share it with students and recruiters. Everyone signs in with the same Apli.ai account.
          </p>
        </div>
      </header>
      {error && <p className="clp-error">{error}</p>}
      {!form || !college ? (
        !error && <p className="muted">Loading…</p>
      ) : (
        <div className="clp">
          <form className="clp-form card" onSubmit={(e) => void save(e)}>
            <fieldset disabled={!canEdit || busy}>
              <div className="clp-status">
                <span className={`clp-pill ${college.portalLive ? 'is-live' : ''}`}>{college.portalLive ? 'Live' : 'Not live yet'}</span>
                {college.portalLive && college.portalSlug && (
                  <a href={`/c/${college.portalSlug}`} target="_blank" rel="noreferrer">
                    Open it
                  </a>
                )}
              </div>
              <label>
                <span>Address</span>
                <div className="clp-slug">
                  <span className="muted">{window.location.host}/c/</span>
                  <input value={form.portalSlug} onChange={(e) => set('portalSlug', e.target.value.toLowerCase())} maxLength={40} />
                </div>
                <small className="muted">Lower-case letters, numbers and hyphens. Changing it breaks links already printed.</small>
              </label>
              <div className="clp-logo">
                <span className="clp-logo-well" style={form.logoUrl ? undefined : { background: colour }}>
                  {form.logoUrl ? <img src={form.logoUrl} alt="Your logo" /> : monogram(college.name, null)}
                </span>
                <div>
                  <label className="clp-file">
                    <input type="file" accept="image/png,image/jpeg,image/webp,image/svg+xml,image/gif" onChange={(e) => void upload(e)} />
                    <span className="btn btn-secondary">{uploading ? 'Uploading…' : form.logoUrl ? 'Change logo' : 'Upload a logo'}</span>
                  </label>
                  {form.logoUrl && (
                    <button type="button" className="linkish" onClick={() => set('logoUrl', '')}>
                      Remove
                    </button>
                  )}
                  <small className="muted">Square PNG or SVG, up to 2 MB. Without one, your initials.</small>
                </div>
              </div>
              <label>
                <span>Colour</span>
                <div className="clp-colour">
                  <input type="color" value={colour} onChange={(e) => set('brandColor', e.target.value)} aria-label="Pick a colour" />
                  <input value={form.brandColor} onChange={(e) => set('brandColor', e.target.value)} placeholder={college.tenant.brandColor} maxLength={7} />
                  {form.brandColor && (
                    <button type="button" className="linkish" onClick={() => set('brandColor', '')}>
                      Use the university’s
                    </button>
                  )}
                </div>
              </label>
              <label>
                <span>A line about your placements</span>
                <input value={form.tagline} onChange={(e) => set('tagline', e.target.value)} maxLength={160} placeholder="Placements at your college, in one place." />
              </label>
              <h2>Contact for students and recruiters</h2>
              <label>
                <span>Email</span>
                <input type="email" value={form.supportEmail} onChange={(e) => set('supportEmail', e.target.value)} placeholder="placements@your-college.example" />
              </label>
              <label>
                <span>Phone</span>
                <input value={form.supportPhone} onChange={(e) => set('supportPhone', e.target.value)} placeholder="+91 90000 00000" />
              </label>
              <label>
                <span>Office hours</span>
                <input value={form.officeHours} onChange={(e) => set('officeHours', e.target.value)} maxLength={120} placeholder="Mon to Fri, 10 am to 5 pm" />
              </label>
              {canEdit ? (
                <div className="clp-actions">
                  <button type="submit" className="btn btn-primary">
                    {busy ? 'Saving…' : 'Save'}
                  </button>
                  {college.portalLive ? (
                    <button type="button" className="btn btn-secondary" onClick={(e) => void save(e, false)}>
                      Take it offline
                    </button>
                  ) : (
                    <button type="button" className="btn btn-secondary" onClick={(e) => void save(e, true)}>
                      Save and go live
                    </button>
                  )}
                  {saved && <span className="clp-saved">Saved.</span>}
                </div>
              ) : (
                <p className="muted">Your placement officer sets this up.</p>
              )}
            </fieldset>
          </form>

          <aside className="clp-preview" aria-label="Preview">
            <p className="eyebrow">Preview</p>
            <div className="clp-card" style={{ ['--clp' as string]: colour }}>
              <div className="clp-card-brand">
                <span className="clp-logo-well is-small" style={form.logoUrl ? undefined : { background: colour }}>
                  {form.logoUrl ? <img src={form.logoUrl} alt="" /> : monogram(college.name, null)}
                </span>
                <b>{college.name}</b>
              </div>
              <p className="clp-card-title">Sign in</p>
              <p className="muted">
                The {college.name} placement portal, part of {college.tenant.shortName || college.tenant.name}.
              </p>
              <span className="clp-card-field" />
              <span className="clp-card-field" />
              <span className="clp-card-btn">Sign in</span>
              <p className="clp-card-line">{form.tagline || `Placements at ${college.name}: one verified roster, every drive in one place.`}</p>
            </div>
            <p className="muted clp-address">{address}</p>
          </aside>
        </div>
      )}
    </CampusLayout>
  );
}
