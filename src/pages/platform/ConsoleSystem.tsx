import { useCallback, useEffect, useState } from 'react';
import ConsoleHeader from './ConsoleHeader';
import { ApiError } from '../../api/client';
import { systemApi, type Level, type SystemReport } from '../../api/system';
import '../shared/Grievances.css';
import './Platform.css';
import './system.css';

/**
 * How the system is, for the platform team: the same checks the server runs
 * every ten minutes to ring the bell, the last backup, and where alerts go.
 */

const WORD: Record<Level, string> = { ok: 'Fine', warn: 'Needs attention', fail: 'Problem' };
const TONE: Record<Level, string> = { ok: 'is-good', warn: 'is-warn', fail: 'is-bad' };

function uptime(s: number) {
  const d = Math.floor(s / 86400);
  const h = Math.floor((s % 86400) / 3600);
  const m = Math.floor((s % 3600) / 60);
  return d ? `${d} d ${h} h` : h ? `${h} h ${m} min` : `${m} min`;
}

export default function ConsoleSystem() {
  const [data, setData] = useState<SystemReport | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const load = useCallback(() => {
    setBusy(true);
    systemApi
      .get()
      .then((r) => {
        setData(r);
        setError('');
      })
      .catch((e) => setError(e instanceof ApiError ? e.message : 'Could not read the system checks.'))
      .finally(() => setBusy(false));
  }, []);
  useEffect(load, [load]);

  const worst: Level | null = data ? (data.checks.some((c) => c.level === 'fail') ? 'fail' : data.checks.some((c) => c.level === 'warn') ? 'warn' : 'ok') : null;

  return (
    <div className="console">
      <ConsoleHeader />
      <main className="console-main">
        <section className="console-hero">
          <div>
            <p className="eyebrow">System</p>
            <h1>How the system is.</h1>
            <p className="console-lede">
              The server checks these every ten minutes. When one goes wrong, or comes right again, your bell rings
              {data?.alerts.webhook ? ' and the team chat is told' : ''}.
            </p>
          </div>
        </section>
        {error && <p className="gv-error">{error}</p>}
        {data && worst && (
          <>
            <div className={`sy-summary ${TONE[worst]}`}>
              <b>{worst === 'ok' ? 'Everything is working.' : worst === 'warn' ? 'Working, with something to look at.' : 'Something is wrong.'}</b>
              <span>
                Up {uptime(data.uptimeSeconds)}
                {data.version ? ` · version ${data.version}` : ''}
              </span>
              <button type="button" className="gv-btn" onClick={load} disabled={busy}>
                {busy ? 'Checking…' : 'Check again'}
              </button>
            </div>
            <ul className="sy-checks">
              {data.checks.map((c) => (
                <li key={c.key}>
                  <span className={`gv-pill ${TONE[c.level]}`}>{WORD[c.level]}</span>
                  <b>{c.label}</b>
                  <span className="sy-detail">{c.detail}</span>
                </li>
              ))}
            </ul>
            <section className="sy-notes">
              <h2>Backups</h2>
              <p>
                The database and uploaded files are backed up together every night at 02:30. 14 daily and 8 weekly copies are kept.
                {data.backup?.ok && data.backup.name ? ` The last one is ${data.backup.name}.` : ''}
              </p>
              <p>
                Restoring a backup, and testing a restore each month, is done on the server. See <i>Backups and recovery</i> in
                DEPLOYMENT.md.
              </p>
              <h2>Alerts</h2>
              <p>
                Your bell, always.{' '}
                {data.alerts.webhook
                  ? 'Also the team chat set in ALERT_WEBHOOK_URL.'
                  : 'To have the team chat told too, set ALERT_WEBHOOK_URL on the server.'}{' '}
                If the whole site stops answering, a separate check on the server posts to the same chat after ten minutes.
              </p>
            </section>
          </>
        )}
      </main>
    </div>
  );
}
