import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ApiError } from '../api/client';
import { twoFactorApi, type TwoFactorState } from '../api/twoFactor';
import './twoFactor.css';

/**
 * Turning two-factor sign-in on or off for your own account. On: add the key
 * to an authenticator app, prove it with a code, save the recovery codes.
 * Off: your password and a code, so an open laptop is not enough.
 */

type Step = 'view' | 'setup' | 'saved' | 'off';
const message = (e: unknown, fallback: string) => (e instanceof ApiError ? e.message : fallback);
const day = (iso: string) => new Date(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });

export default function TwoFactorDialog({ onClose }: { onClose: () => void }) {
  const [state, setState] = useState<TwoFactorState | null>(null);
  const [step, setStep] = useState<Step>('view');
  const [setup, setSetup] = useState<{ key: string; uri: string } | null>(null);
  const [recovery, setRecovery] = useState<string[]>([]);
  const [code, setCode] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  const box = useRef<HTMLDivElement>(null);

  const load = () => twoFactorApi.state().then(setState).catch((e) => setError(message(e, 'Could not load your setting.')));
  useEffect(() => {
    void load();
    box.current?.focus();
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', esc);
    return () => window.removeEventListener('keydown', esc);
  }, [onClose]);

  const run = async (fn: () => Promise<void>) => {
    setBusy(true);
    setError('');
    try {
      await fn();
    } catch (e) {
      setError(message(e, 'Something went wrong. Try again.'));
    } finally {
      setBusy(false);
    }
  };

  const start = () =>
    run(async () => {
      setSetup(await twoFactorApi.setup());
      setCode('');
      setStep('setup');
    });
  const enable = () =>
    run(async () => {
      const r = await twoFactorApi.enable(code);
      setRecovery(r.recovery);
      setStep('saved');
      setCode('');
      await load();
    });
  const disable = () =>
    run(async () => {
      await twoFactorApi.disable(password, code);
      setPassword('');
      setCode('');
      setStep('view');
      await load();
    });

  // On the page itself: the header's blur would otherwise hold a fixed dialog inside the bar.
  return createPortal(
    <div className="tf-shade" role="presentation" onMouseDown={(e) => e.target === e.currentTarget && step !== 'saved' && onClose()}>
      <div className="tf-box" role="dialog" aria-modal="true" aria-labelledby="tf-title" tabIndex={-1} ref={box}>
        <div className="tf-head">
          <h2 id="tf-title">Two-factor sign-in</h2>
          {step !== 'saved' && (
            <button type="button" className="tf-x" aria-label="Close" onClick={onClose}>
              ×
            </button>
          )}
        </div>
        {error && (
          <p className="tf-error" role="alert">
            {error}
          </p>
        )}
        {!state && !error && <p>Loading…</p>}

        {state && step === 'view' && (
          <>
            {state.enabled ? (
              <>
                <p className="tf-on">On since {state.enabledAt ? day(state.enabledAt) : 'earlier'}.</p>
                <p>Signing in asks for your password and then a code from your authenticator app. {state.recoveryLeft} of your recovery codes are left.</p>
                <button type="button" className="tf-btn" onClick={() => setStep('off')}>
                  Turn it off…
                </button>
              </>
            ) : (
              <>
                <p>
                  Add a second step when you sign in: after your password, a six-digit code from an authenticator app on your phone, such as Google
                  Authenticator or Microsoft Authenticator. Someone who learns your password still cannot get in.
                </p>
                <button type="button" className="tf-btn is-primary" disabled={busy} onClick={() => void start()}>
                  Turn it on
                </button>
              </>
            )}
          </>
        )}

        {step === 'setup' && setup && (
          <>
            <ol className="tf-steps">
              <li>
                In your authenticator app, choose to add an account and <b>enter a setup key</b>. Type this key:
                <code className="tf-key">{setup.key}</code>
                <span className="tf-small">
                  On this phone? <a href={setup.uri}>Open it in your authenticator app</a>.
                </span>
              </li>
              <li>Enter the six-digit code the app now shows for Apli.ai.</li>
            </ol>
            <label className="tf-field">
              <span>Code</span>
              <input autoComplete="one-time-code" inputMode="numeric" maxLength={6} value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))} placeholder="123456" />
            </label>
            <div className="tf-actions">
              <button type="button" className="tf-btn is-primary" disabled={busy || code.length !== 6} onClick={() => void enable()}>
                {busy ? 'Checking…' : 'Turn on'}
              </button>
              <button type="button" className="tf-btn" onClick={() => setStep('view')}>
                Cancel
              </button>
            </div>
          </>
        )}

        {step === 'saved' && (
          <>
            <p className="tf-on">Two-factor sign-in is on.</p>
            <p>
              Save these recovery codes somewhere safe. If you lose your phone, each one lets you sign in once. <b>They are shown only now.</b>
            </p>
            <ul className="tf-codes">
              {recovery.map((c) => (
                <li key={c}>
                  <code>{c}</code>
                </li>
              ))}
            </ul>
            <div className="tf-actions">
              <button
                type="button"
                className="tf-btn"
                onClick={() =>
                  void navigator.clipboard
                    ?.writeText(recovery.join('\n'))
                    .then(() => setCopied(true))
                    .catch(() => undefined)
                }
              >
                {copied ? 'Copied' : 'Copy them'}
              </button>
              <button type="button" className="tf-btn is-primary" onClick={onClose}>
                I have saved them
              </button>
            </div>
          </>
        )}

        {step === 'off' && (
          <>
            <p>To turn it off, enter your password and a code from your app (or a recovery code).</p>
            <label className="tf-field">
              <span>Password</span>
              <input type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} />
            </label>
            <label className="tf-field">
              <span>Code</span>
              <input autoComplete="one-time-code" maxLength={12} value={code} onChange={(e) => setCode(e.target.value)} placeholder="123456" />
            </label>
            <div className="tf-actions">
              <button type="button" className="tf-btn is-danger" disabled={busy || !password || code.trim().length < 6} onClick={() => void disable()}>
                {busy ? 'Turning off…' : 'Turn it off'}
              </button>
              <button type="button" className="tf-btn" onClick={() => setStep('view')}>
                Cancel
              </button>
            </div>
          </>
        )}
      </div>
    </div>,
    document.body,
  );
}
