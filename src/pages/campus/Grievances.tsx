import { useState } from 'react';
import CampusLayout from './CampusLayout';
import Grievances from '../shared/Grievances';
import { useAuth } from '../../auth/AuthContext';
import { daysText, useGrievanceRules } from '../../api/grievances';

/** The placement cell's grievance desk, and the college's own grievances to the university. */
export default function CampusGrievances() {
  const { hasModule } = useAuth();
  const [view, setView] = useState<'desk' | 'own'>('desk');
  const [rules] = useGrievanceRules();

  return (
    <CampusLayout>
      <header className="page-head">
        <div>
          <p className="eyebrow">Placement cell</p>
          <h1>Grievances</h1>
          <p className="page-lede">
            {hasModule('compliance.grievances')
              ? `From your students and the companies you work with. Reply within ${daysText(rules.respondDays)} and resolve within ${daysText(rules.collegeDays)} - anything left past that goes to the university by itself. Your university sets these days.`
              : 'Your institution has not switched grievance redressal on.'}
          </p>
        </div>
      </header>
      {hasModule('compliance.grievances') && (
        <>
          <div className="tabs" role="tablist" style={{ marginBottom: 16 }}>
            <button type="button" role="tab" aria-selected={view === 'desk'} className={`tab ${view === 'desk' ? 'is-current' : ''}`} onClick={() => setView('desk')}>
              To handle
            </button>
            <button type="button" role="tab" aria-selected={view === 'own'} className={`tab ${view === 'own' ? 'is-current' : ''}`} onClick={() => setView('own')}>
              Raised by you, to the university
            </button>
          </div>
          {view === 'desk' ? <Grievances key="desk" desk="college" /> : <Grievances key="own" desk="mine" raiseAs="COLLEGE" />}
        </>
      )}
    </CampusLayout>
  );
}
