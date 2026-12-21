import { useEffect, useRef, useState, type FormEvent } from 'react';
import { ApiError } from '../api/client';
import { useAuth, type AuthUser } from '../auth/AuthContext';

/**
 * The second step of signing in, for an account with two-factor on: the
 * six-digit code from the authenticator app, or a recovery code.
 */
export default function TwoFactorStep({ onDone, onBack }: { onDone: (user: AuthUser) => void; onBack: () => void }) {
  const { loginCode } = useAuth();
  const [code, setCode] = useState('');
  const [recovery, setRecovery] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => input.current?.focus(), [recovery]);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      onDone(await loginCode(code));
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not reach the server. Check that it is running.');
      setCode('');
      setBusy(false);
      // Too many tries, or too long: back to the password.
      if (err instanceof ApiError && /password again/i.test(err.message)) window.setTimeout(onBack, 1800);
    }
  }

  return (
    <form onSubmit={submit} noValidate>
      {error && (
        <p className="login-error" role="alert">
          {error}
        </p>
      )}
      <p className="login-sub">
        {recovery ? 'Enter one of the recovery codes you saved when you turned this on. Each works once.' : 'Open your authenticator app and enter the six-digit code for Apli.ai.'}
      </p>
      <label className="field">
        <span className="field-label">{recovery ? 'Recovery code' : 'Code'}</span>
        <input
          ref={input}
          name="code"
          autoComplete="one-time-code"
          inputMode={recovery ? 'text' : 'numeric'}
          maxLength={recovery ? 12 : 6}
          placeholder={recovery ? 'abcd-efgh' : '123456'}
          value={code}
          onChange={(e) => setCode(recovery ? e.target.value : e.target.value.replace(/\D/g, ''))}
          disabled={busy}
        />
      </label>
      <button type="submit" className="btn btn-primary btn-block" disabled={busy || code.trim().length < 6}>
        {busy ? 'Checking…' : 'Continue'}
      </button>
      <p className="login-foot">
        <button
          type="button"
          className="field-toggle"
          onClick={() => {
            setRecovery((v) => !v);
            setCode('');
            setError(null);
          }}
        >
          {recovery ? 'Use the app instead' : 'Use a recovery code'}
        </button>{' '}
        ·{' '}
        <button type="button" className="field-toggle" onClick={onBack}>
          Back
        </button>
      </p>
    </form>
  );
}
