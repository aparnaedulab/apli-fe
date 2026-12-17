import { useEffect, useState } from 'react';
import { ApiError } from '../../api/client';
import { consentApi, type ConsentPurpose } from '../../api/consent';

const KEY = 'share_readiness_with_college';

/**
 * The student's one switch for their readiness: off, the placement cell sees
 * them only inside counts; on, by name, for drives and coaching. Their test
 * answers and analysis stay theirs either way.
 */
export default function ShareReadiness() {
  const [p, setP] = useState<ConsentPurpose | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    consentApi
      .mine()
      .then((all) => setP(all.find((x) => x.key === KEY) ?? null))
      .catch(() => setP(null));
  }, []);

  if (!p) return null;
  const on = p.granted === true;

  async function flip() {
    setBusy(true);
    setError('');
    try {
      const all = await consentApi.set(KEY, !on);
      setP(all.find((x) => x.key === KEY) ?? null);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Could not save that.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className={`share-readiness ${on ? 'is-on' : ''}`} aria-label="Share readiness with your college">
      <label>
        <input type="checkbox" checked={on} disabled={busy} onChange={() => void flip()} />
        <span>
          <b>{p.title}</b>
          <span className="share-readiness-text">
            {on
              ? 'On. Your placement cell sees your name with your readiness for each drive, so it can coach you and put you forward. Your answers and test analysis stay yours. Untick to stop at any time.'
              : 'Off. Your placement cell sees you only inside counts, never by name. Tick to let it see your readiness for drives and coaching. Your answers and test analysis stay yours either way.'}
          </span>
        </span>
      </label>
      {error && <p className="sa-alert">{error}</p>}
    </section>
  );
}
