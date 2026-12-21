import { useCallback, useEffect, useState } from 'react';
import { NavLink, useLocation, useParams } from 'react-router-dom';
import CampusLayout from './CampusLayout';
import { ApiError } from '../../api/client';
import { collegeTestsApi } from '../../api/baseline';
import { campusScheduleApi, campusTestApi, type ScheduleOptions } from '../../api/mis';
import { useAuth } from '../../auth/AuthContext';
import { ScheduledTests, ScheduleResults } from '../../components/ScheduledTests';
import { TestLibrary } from '../platform/ConsoleTests';
import '../shared/Grievances.css';

/**
 * A college's tests: set any test its students can take for its batches,
 * see each batch's results, and write its own tests - seen only by its
 * students, not the rest of the university.
 */
export default function CampusTests() {
  const { can } = useAuth();
  const { pathname } = useLocation();
  const inLibrary = pathname.startsWith('/campus/tests/library');
  const [options, setOptions] = useState<ScheduleOptions | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    if (inLibrary) return;
    campusTestApi
      .options()
      .then((o) =>
        setOptions({
          colleges: [{ id: 'ours', name: 'Your batches' }],
          batches: o.batches.map((b) => ({ id: b.id, name: b.name, collegeId: 'ours', graduationYear: b.graduationYear, students: b.students })),
          tests: o.tests.map((t) => ({ ...t, title: t.ours ? `${t.title} (yours)` : t.title })),
        }),
      )
      .catch((e) => setError(e instanceof ApiError ? e.message : 'Could not load the tests.'));
  }, [inLibrary]);

  return (
    <CampusLayout>
      <header className="page-head">
        <div>
          <p className="eyebrow">Tests</p>
          <h1>Tests for your batches</h1>
          <p className="page-lede">
            Set a test for a batch with a window to take it in, and see who took it, each section’s average and the questions
            most got wrong. Write your own tests too: only your students see them. Students are told that you see their score
            on a test you set.
          </p>
        </div>
      </header>
      <div className="gv">
        <div className="gv-tabs" role="tablist">
          <NavLink to="/campus/tests" end className={({ isActive }) => (isActive ? 'is-on' : '')}>
            Set for batches
          </NavLink>
          {can('mocktest:write') && (
            <NavLink to="/campus/tests/library" className={({ isActive }) => (isActive ? 'is-on' : '')}>
              Your own tests
            </NavLink>
          )}
        </div>
        {error && <p className="gv-error">{error}</p>}
        {inLibrary ? (
          <TestLibrary api={collegeTestsApi} base="/campus/tests/library" />
        ) : (
          options && (
            <ScheduledTests
              viewer="college"
              api={campusScheduleApi}
              options={options}
              canSet={can('mocktest:write')}
              canExport={false}
              resultsPath={(id) => `/campus/tests/results/${id}`}
            />
          )
        )}
      </div>
    </CampusLayout>
  );
}

export function CampusTestResults() {
  const { id = '' } = useParams();
  const load = useCallback(() => campusScheduleApi.detail(id), [id]);
  return (
    <CampusLayout>
      <ScheduleResults load={load} back="/campus/tests" backLabel="Tests for your batches" />
    </CampusLayout>
  );
}
