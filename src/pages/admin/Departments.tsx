import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ApiError } from '../../api/client';
import { departmentsApi, type DepartmentList } from '../../api/departments';
import { useAuth } from '../../auth/AuthContext';
import AdminLayout from './AdminLayout';
import './departments.css';

/**
 * The university's own departments, and a way into each one's placement cell
 * from this login - no separate placement-cell account needed.
 */
export default function Departments() {
  const { refresh } = useAuth();
  const navigate = useNavigate();
  const [data, setData] = useState<DepartmentList | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState<string | null>(null);

  useEffect(() => {
    departmentsApi
      .list()
      .then(setData)
      .catch((e) => setError(e instanceof ApiError ? e.message : 'Could not load the departments.'));
  }, []);

  async function enter(id: string) {
    setBusy(id);
    setError('');
    try {
      await departmentsApi.enter(id);
      await refresh();
      navigate('/campus', { replace: true });
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Could not open the placement cell.');
      setBusy(null);
    }
  }

  return (
    <AdminLayout>
      <header className="page-head">
        <div>
          <p className="eyebrow">University departments</p>
          <h1>Run your departments’ placement cells</h1>
          <p className="page-lede">
            The university’s own departments and sub-centres, set up as colleges of the type “University department”.
            Open one to work in its placement cell from this login: jobs, drives, students, offers and grievances, as
            its placement officer would see them. A banner at the top takes you back here. Everything you do there is
            on the audit trail under your name.
          </p>
        </div>
      </header>

      {error && <p className="alert alert-error">{error}</p>}
      {!data && !error && <p className="muted">Loading…</p>}

      {data && data.access === 'read' && (
        <p className="dp-note">Your role can only read colleges, so you will see each placement cell without changing anything.</p>
      )}

      {data && data.departments.length === 0 && (
        <div className="dp-empty">
          <p>
            No university departments yet. Add a college of the type <b>University department</b> under{' '}
            <Link to="/admin/colleges">Colleges</Link> (add the type itself under Setup → Lists if it is missing).
          </p>
        </div>
      )}

      {data && data.departments.length > 0 && (
        <ul className="dp-list">
          {data.departments.map((d) => (
            <li key={d.id} className="dp-row">
              <div className="dp-main">
                <b>{d.name}</b>
                <span className="dp-meta">
                  {d.code} · {d.city} · {d.students.toLocaleString('en-IN')} student{d.students === 1 ? '' : 's'} ·{' '}
                  {d.placementTeam === 0
                    ? 'no placement-cell logins of its own'
                    : `${d.placementTeam} placement-cell login${d.placementTeam === 1 ? '' : 's'} of its own`}
                </span>
              </div>
              <button type="button" className="btn btn-primary" disabled={busy !== null} onClick={() => void enter(d.id)}>
                {busy === d.id ? 'Opening…' : 'Open placement cell'}
              </button>
            </li>
          ))}
        </ul>
      )}
    </AdminLayout>
  );
}
