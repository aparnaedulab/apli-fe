import { Link, Navigate, Route, Routes } from 'react-router-dom';
import Landing from './pages/Landing';
import Login from './pages/Login';
import TenantLogin from './pages/TenantLogin';
import CampusConsent from './pages/campus/Consent';
import CampusAlumni from './pages/campus/Alumni';
import CampusFlags from './pages/campus/Flags';
import Status from './pages/Status';
import AdminDashboard from './pages/admin/AdminDashboard';
import Colleges from './pages/admin/Colleges';
import Departments from './pages/admin/Departments';
import CollegeDetail from './pages/admin/CollegeDetail';
import AdminBatchDetail from './pages/admin/BatchDetail';
import Setup from './pages/admin/Setup';
import MapDataPage from './pages/admin/MapDataPage';
import CampusPrograms from './pages/campus/Programs';
import { Companies, CompanyDetailPage } from './pages/admin/Companies';
import { Batches as AdminBatches, Invites, Users } from './pages/admin/Operations';
import {
  AdminInterviews,
  AdminOffers,
  AdminSimulations,
  AdminStudents,
  AdminWork,
} from './pages/admin/StudentActivityPages';
import ConsoleStudents from './pages/platform/ConsoleStudents';
import Settings from './pages/admin/Settings';
import Roles from './pages/admin/Roles';
import Logins from './pages/admin/Logins';
import AcceptInvite from './pages/AcceptInvite';
import JoinBatch from './pages/JoinBatch';
import StudentSignup from './pages/signup/StudentSignup';
import StudentHome from './pages/student-app/Home';
import StudentLiveSessions, { StudentLiveRoom } from './pages/student-app/LiveSessions';
import CampusLiveSessions, { CampusLiveRoom } from './pages/campus/LiveSessions';
import CampusTests, { CampusTestResults } from './pages/campus/Tests';
import CampusWhoIsReady from './pages/campus/WhoIsReady';
import CompanyLiveSessions, { CompanyLiveRoom } from './pages/company-app/LiveSessions';
import AdminLiveSessions, { AdminLiveRoom } from './pages/admin/LiveSessions';
import { StudentSimulationDetail, StudentSimulationList } from './pages/student-app/Simulations';
import StudentJobsSoon from './pages/student-app/Jobs';
import StudentProfilePage from './pages/student-app/Profile';
import StudentTaskPlayer from './pages/student-app/TaskPlayer';
import CompanyOverview from './pages/company-app/Overview';
import { CompanySimulationList } from './pages/company-app/Simulations';
import CompanySimulationEditor from './pages/company-app/Editor';
import CompanyAnalytics from './pages/company-app/Analytics';
import { CompanyOffers } from './pages/company-app/Offers';
import CompanyReports from './pages/company-app/Reports';
import { CompanyTest, CompanyTests } from './pages/company-app/Tests';
import { CompanyGroupDiscussion, CompanyGroupDiscussions } from './pages/company-app/GroupDiscussions';
import { CompanyShared } from './pages/company-app/Work';
import CompanyWorkDesk from './pages/company-app/WorkDesk';
import { CompanyInterviewList, CompanyInterviewEditor } from './pages/company-app/Interviews';
import CompanyInterviewInvite from './pages/company-app/InterviewInvite';
import CompanyCodePad from './pages/company-app/CodePad';
import StudentCodePad from './pages/student-app/CodePad';
import CompanyInterviewRoom from './pages/company-app/InterviewRoom';
import CompanyGroupDiscussionRoom from './pages/company-app/GroupDiscussionRoom';
import StudentInterviewRoom from './pages/student-app/InterviewRoom';
import StudentInterviews from './pages/student-app/Interviews';
import StudentTests, { TakeTest } from './pages/student-app/Tests';
import StudentCertificates from './pages/student-app/Certificates';
import StudentJobDetail from './pages/student-app/JobDetail';
import StudentStartTest from './pages/student-app/StartTest';
import MockProgress from './pages/student-app/MockProgress';
import PrepPlanPage from './pages/student-app/PrepPlan';
import { CompanyHubPage, CompanyPracticePage, CompanyPrepList } from './pages/student-app/CompanyPrep';
import Prepare from './pages/student-app/Prepare';
import Practice from './pages/student-app/Practice';
import GroupDiscussion from './pages/student-app/GroupDiscussion';
import MockInterview from './pages/student-app/MockInterview';
import ResumePage from './pages/student-app/Resume';
import StudentInternships from './pages/student-app/Internships';
import { MockTestList, MockTestPage } from './pages/student-app/MockTests';
import { CoursePage, LearnList, LessonPage } from './pages/student-app/Learn';
import ConsoleLearn from './pages/platform/ConsoleLearn';
import AdminLearn from './pages/admin/Learn';
import ConsoleTests from './pages/platform/ConsoleTests';
import CompanyStudentPage from './pages/company-app/Student';
import CompanyJobApplicants from './pages/company-app/JobApplicants';
import { CompanyJobList } from './pages/company-app/JobList';
import { CompanyJobEditor } from './pages/company-app/Jobs';
import CompanySignup from './pages/signup/CompanySignup';
import FixSignup from './pages/signup/FixSignup';
import InstitutionSignup from './pages/signup/InstitutionSignup';
import Join from './pages/signup/Join';
import ConsoleRequests from './pages/platform/ConsoleRequests';
import ConsoleGrievances from './pages/platform/ConsoleGrievances';
import ConsoleData from './pages/platform/ConsoleData';
import ConsoleDemoLogins from './pages/platform/ConsoleDemoLogins';
import ConsoleReviews from './pages/platform/ConsoleReviews';
import ConsoleHome from './pages/platform/ConsoleHome';
import ConsoleHelpdesk from './pages/platform/ConsoleHelpdesk';
import ConsoleSystem from './pages/platform/ConsoleSystem';
import HelpdeskPage from './pages/HelpdeskPage';
import CampusDashboard from './pages/campus/CampusDashboard';
import Batches from './pages/campus/Batches';
import BatchDetail from './pages/campus/BatchDetail';
import Drives from './pages/campus/Drives';
import CampusDrives from './pages/campus/CampusDrives';
import DriveDetail from './pages/campus/DriveDetail';
import JobRequests from './pages/campus/JobRequests';
import JobRequestDetail from './pages/campus/JobRequestDetail';
import CampusTeam from './pages/campus/Team';
import CampusCounselling from './pages/campus/Counselling';
import RequireAuth from './auth/RequireAuth';
import Onboarding from './pages/platform/Onboarding';
import ConsoleCompanies from './pages/platform/ConsoleCompanies';
import RegistrationRulesPage from './pages/platform/RegistrationRules';
import CampusReports from './pages/campus/Reports';
import CampusInternships from './pages/campus/Internships';
import CampusMentees from './pages/campus/Mentees';
import CampusGrievances from './pages/campus/Grievances';
import CampusPortal from './pages/campus/Portal';
import StudentGrievances from './pages/student-app/Grievances';
import CompanyGrievances from './pages/company-app/Grievances';
import CompanyProfilePage from './pages/company-app/Profile';
import CompanyTeam from './pages/company-app/Team';
import AdminGrievances from './pages/admin/Grievances';
import AuditTrail from './pages/admin/AuditTrail';
import Mis, { MisTestResults } from './pages/admin/Mis';
import SendEmail from './pages/admin/SendEmail';
import CampusReadiness from './pages/campus/Readiness';
import AdminMockTests from './pages/admin/MockTests';
import CampusStories from './pages/campus/Stories';
import CampusEmployers from './pages/campus/Employers';
import CampusDriveDay from './pages/campus/DriveDay';
import CampusAtRisk from './pages/campus/AtRisk';
import MentorReview from './pages/MentorReview';
import CertificateCheck from './pages/CertificateCheck';
import CampusOffers from './pages/campus/Offers';
import CampusPools from './pages/campus/Pools';
import CampusSkills from './pages/campus/Skills';
import CampusMessages from './pages/campus/Messages';
import CampusCampusWeeks from './pages/campus/CampusWeeks';

export default function App() {
  return (
    <Routes>
      <Route path="/" element={<Landing />} />
      <Route path="/login" element={<Login />} />
      {/* An institution's own address: its branded sign-in and Contact us. */}
      <Route path="/t/:slug" element={<TenantLogin />} />
      {/* A college's own branded sign-in page. */}
      <Route path="/c/:slug" element={<TenantLogin college />} />
      <Route path="/register/company" element={<CompanySignup />} />
      <Route path="/register/institution" element={<InstitutionSignup />} />
      <Route path="/join" element={<Join />} />
      <Route path="/status" element={<Status />} />

      <Route path="/invite/:token" element={<AcceptInvite />} />
      {/* No login: the link or code is the credential. */}
      <Route path="/internship-review/:token" element={<MentorReview />} />
      <Route path="/certificates/:code" element={<CertificateCheck />} />

      {/* Phase 1 - the trust core. Each page checks its own module and says so
          plainly when an institution has it switched off. */}
      {(
        [
          ['/campus/reports', 'CAMPUS', <CampusReports key="cr" />],
          // Phase 2
          ['/campus/internships', 'CAMPUS', <CampusInternships key="ci" />],
          ['/campus/mentees', 'CAMPUS', <CampusMentees key="cm" />],
          ['/campus/grievances', 'CAMPUS', <CampusGrievances key="cg" />],
          ['/campus/portal', 'CAMPUS', <CampusPortal key="cpt" />],
          ['/campus/readiness', 'CAMPUS', <CampusReadiness key="crd" />],
          ['/campus/stories', 'CAMPUS', <CampusStories key="cs" />],
          ['/campus/employers', 'CAMPUS', <CampusEmployers key="ce" />],
          ['/campus/drive-day', 'CAMPUS', <CampusDriveDay key="cd" />],
          ['/campus/at-risk', 'CAMPUS', <CampusAtRisk key="ca" />],
          // Gaps closed after Phase 3
          ['/campus/consent', 'CAMPUS', <CampusConsent key="ccn" />],
          ['/campus/alumni', 'CAMPUS', <CampusAlumni key="cal" />],
          ['/campus/flags', 'CAMPUS', <CampusFlags key="cfl" />],
          // Phase 3
          ['/campus/offers', 'CAMPUS', <CampusOffers key="co" />],
          ['/campus/pools', 'CAMPUS', <CampusPools key="cpo" />],
          ['/campus/skills', 'CAMPUS', <CampusSkills key="csk" />],
          ['/campus/messages', 'CAMPUS', <CampusMessages key="cms" />],
          ['/campus/events', 'CAMPUS', <CampusCampusWeeks key="caw" />],
          ['/campus/campus-weeks', 'CAMPUS', <Navigate key="cawo" to="/campus/events" replace />],
        ] as const
      ).map(([path, role, page]) => (
        <Route key={path} path={path} element={<RequireAuth roles={[role]}>{page}</RequireAuth>} />
      ))}
      {/* The old placement screens are gone; anything bookmarked lands on the overview. */}
      {[
        '/admin/drives',
        '/admin/jobs',
        '/admin/applications',
        '/admin/pulse',
        '/admin/notices',
        '/admin/reports',
        '/admin/institution-rules',
        '/admin/interview-questions',
        '/admin/company-access',
        '/admin/skill-demand',
      ].map((path) => (
        <Route key={path} path={path} element={<Navigate to="/admin" replace />} />
      ))}
      <Route path="/join/:code" element={<JoinBatch />} />
      {/* Open sign-up: any student, from any college, no code and no approval. */}
      <Route path="/register/student" element={<StudentSignup />} />

      {/* The platform console: onboarding institutions. Operations accounts
          that belong to an institution are refused, not redirected. */}
      <Route
        path="/platform"
        element={
          <RequireAuth roles={['ADMIN']} platform>
            {/* The super admin's home is the dashboard. */}
            <Navigate to="/admin" replace />
          </RequireAuth>
        }
      />
      <Route
        path="/platform/companies/registration"
        element={
          <RequireAuth roles={['ADMIN']} platform>
            <RegistrationRulesPage />
          </RequireAuth>
        }
      />
      <Route
        path="/platform/companies"
        element={
          <RequireAuth roles={['ADMIN']} platform>
            <ConsoleCompanies />
          </RequireAuth>
        }
      />
      <Route
        path="/platform/grievances"
        element={
          <RequireAuth roles={['ADMIN']} platform>
            <ConsoleGrievances />
          </RequireAuth>
        }
      />
      <Route
        path="/platform/requests"
        element={
          <RequireAuth roles={['ADMIN']} platform>
            <ConsoleRequests />
          </RequireAuth>
        }
      />
      <Route
        path="/platform/reviews"
        element={
          <RequireAuth roles={['ADMIN']} platform>
            <ConsoleReviews />
          </RequireAuth>
        }
      />
      <Route
        path="/platform/system"
        element={
          <RequireAuth roles={['ADMIN']} platform>
            <ConsoleSystem />
          </RequireAuth>
        }
      />
      {['/platform/helpdesk', '/platform/helpdesk/:id'].map((path) => (
        <Route
          key={path}
          path={path}
          element={
            <RequireAuth roles={['ADMIN']} platform>
              <ConsoleHelpdesk />
            </RequireAuth>
          }
        />
      ))}
      {/* The helpdesk, for anyone signed in, in their own layout. */}
      {['/helpdesk', '/helpdesk/:id'].map((path) => (
        <Route
          key={path}
          path={path}
          element={
            <RequireAuth>
              <HelpdeskPage />
            </RequireAuth>
          }
        />
      ))}
      <Route
        path="/platform/home"
        element={
          <RequireAuth roles={['ADMIN']} platform>
            <ConsoleHome />
          </RequireAuth>
        }
      />
      <Route
        path="/platform/students"
        element={
          <RequireAuth roles={['ADMIN']} platform>
            <ConsoleStudents />
          </RequireAuth>
        }
      />
      <Route
        path="/platform/data"
        element={
          <RequireAuth roles={['ADMIN']} platform>
            <ConsoleData />
          </RequireAuth>
        }
      />
      {['/platform/learn', '/platform/learn/:id'].map((path) => (
        <Route
          key={path}
          path={path}
          element={
            <RequireAuth roles={['ADMIN']} platform authors>
              <ConsoleLearn />
            </RequireAuth>
          }
        />
      ))}
      {['/platform/tests', '/platform/tests/:id'].map((path) => (
        <Route
          key={path}
          path={path}
          element={
            <RequireAuth roles={['ADMIN']} platform authors>
              <ConsoleTests />
            </RequireAuth>
          }
        />
      ))}
      <Route
        path="/platform/demo-logins"
        element={
          <RequireAuth roles={['ADMIN']} platform>
            <ConsoleDemoLogins />
          </RequireAuth>
        }
      />
      {['/platform/new', '/platform/tenants/:id', '/platform/tenants/:id/:step'].map((path) => (
        <Route
          key={path}
          path={path}
          element={
            <RequireAuth roles={['ADMIN']} platform>
              <Onboarding />
            </RequireAuth>
          }
        />
      ))}

      <Route
        path="/admin"
        element={
          <RequireAuth roles={['ADMIN']}>
            <AdminDashboard />
          </RequireAuth>
        }
      />
      <Route
        path="/admin/setup"
        element={
          <RequireAuth roles={['ADMIN']}>
            <Setup />
          </RequireAuth>
        }
      />
      <Route
        path="/admin/map-data"
        element={
          <RequireAuth roles={['ADMIN']}>
            <MapDataPage />
          </RequireAuth>
        }
      />
      <Route
        path="/admin/colleges"
        element={
          <RequireAuth roles={['ADMIN']}>
            <Colleges />
          </RequireAuth>
        }
      />
      <Route
        path="/admin/departments"
        element={
          <RequireAuth roles={['ADMIN']}>
            <Departments />
          </RequireAuth>
        }
      />
      <Route
        path="/admin/colleges/:id"
        element={
          <RequireAuth roles={['ADMIN']}>
            <CollegeDetail />
          </RequireAuth>
        }
      />

      {/* The other three roles have no screens yet, but the guard is real -
          signing in as one of them lands here rather than anywhere unprotected. */}
      <Route
        path="/campus"
        element={
          <RequireAuth roles={['CAMPUS']}>
            <CampusDashboard />
          </RequireAuth>
        }
      />
      <Route
        path="/campus/programs"
        element={
          <RequireAuth roles={['CAMPUS']}>
            <CampusPrograms />
          </RequireAuth>
        }
      />
      <Route
        path="/campus/batches"
        element={
          <RequireAuth roles={['CAMPUS']}>
            <Batches />
          </RequireAuth>
        }
      />
      <Route
        path="/campus/batches/:id"
        element={
          <RequireAuth roles={['CAMPUS']}>
            <BatchDetail />
          </RequireAuth>
        }
      />
      <Route
        path="/campus/campus-drives"
        element={
          <RequireAuth roles={['CAMPUS']}>
            <CampusDrives />
          </RequireAuth>
        }
      />
      <Route
        path="/admin/mis"
        element={
          <RequireAuth roles={['ADMIN']}>
            <Mis />
          </RequireAuth>
        }
      />
      <Route
        path="/admin/audit"
        element={
          <RequireAuth roles={['ADMIN']}>
            <AuditTrail />
          </RequireAuth>
        }
      />
      <Route
        path="/admin/grievances"
        element={
          <RequireAuth roles={['ADMIN']}>
            <AdminGrievances />
          </RequireAuth>
        }
      />
      <Route
        path="/admin/companies"
        element={
          <RequireAuth roles={['ADMIN']}>
            <Companies />
          </RequireAuth>
        }
      />
      <Route
        path="/admin/companies/:id"
        element={
          <RequireAuth roles={['ADMIN']}>
            <CompanyDetailPage />
          </RequireAuth>
        }
      />

      <Route
        path="/admin/users"
        element={
          <RequireAuth roles={['ADMIN']}>
            <Users />
          </RequireAuth>
        }
      />
      <Route
        path="/admin/students"
        element={
          <RequireAuth roles={['ADMIN']}>
            <AdminStudents />
          </RequireAuth>
        }
      />
      <Route
        path="/admin/simulations"
        element={
          <RequireAuth roles={['ADMIN']}>
            <AdminSimulations />
          </RequireAuth>
        }
      />
      <Route
        path="/admin/work"
        element={
          <RequireAuth roles={['ADMIN']}>
            <AdminWork />
          </RequireAuth>
        }
      />
      <Route
        path="/admin/offers"
        element={
          <RequireAuth roles={['ADMIN']}>
            <AdminOffers />
          </RequireAuth>
        }
      />
      <Route
        path="/admin/interviews"
        element={
          <RequireAuth roles={['ADMIN']}>
            <AdminInterviews />
          </RequireAuth>
        }
      />
      <Route
        path="/admin/invites"
        element={
          <RequireAuth roles={['ADMIN']}>
            <Invites />
          </RequireAuth>
        }
      />
      <Route
        path="/admin/batches"
        element={
          <RequireAuth roles={['ADMIN']}>
            <AdminBatches />
          </RequireAuth>
        }
      />
      <Route
        path="/admin/batches/:id"
        element={
          <RequireAuth roles={['ADMIN']}>
            <AdminBatchDetail />
          </RequireAuth>
        }
      />
      <Route
        path="/admin/roles"
        element={
          <RequireAuth roles={['ADMIN']}>
            <Roles />
          </RequireAuth>
        }
      />
      <Route
        path="/admin/logins"
        element={
          <RequireAuth roles={['ADMIN']}>
            <Logins />
          </RequireAuth>
        }
      />
      {(
        [
          ['/admin/mock-tests', <AdminMockTests key="amt" />],
          ['/admin/mock-tests/:id', <AdminMockTests key="amt1" />],
          ['/admin/learn', <AdminLearn key="aln" />],
          ['/admin/learn/:id', <AdminLearn key="aln1" />],
        ] as const
      ).map(([path, page]) => (
        <Route key={path} path={path} element={<RequireAuth roles={['ADMIN']}>{page}</RequireAuth>} />
      ))}
      <Route
        path="/admin/settings"
        element={
          <RequireAuth roles={['ADMIN']}>
            <Settings />
          </RequireAuth>
        }
      />

      <Route
        path="/campus/drives"
        element={
          <RequireAuth roles={['CAMPUS']}>
            <Drives />
          </RequireAuth>
        }
      />
      <Route
        path="/campus/drives/:id"
        element={
          <RequireAuth roles={['CAMPUS']}>
            <DriveDetail />
          </RequireAuth>
        }
      />

      <Route
        path="/campus/requests"
        element={
          <RequireAuth roles={['CAMPUS']}>
            <JobRequests />
          </RequireAuth>
        }
      />
      <Route
        path="/campus/requests/:id"
        element={
          <RequireAuth roles={['CAMPUS']}>
            <JobRequestDetail />
          </RequireAuth>
        }
      />
      <Route
        path="/campus/team"
        element={
          <RequireAuth roles={['CAMPUS']}>
            <CampusTeam />
          </RequireAuth>
        }
      />

      <Route
        path="/campus/counselling"
        element={
          <RequireAuth roles={['CAMPUS']}>
            <CampusCounselling />
          </RequireAuth>
        }
      />

      {/* The student app: Dashboard, Simulations, Jobs. Old student
          addresses from before the rebuild land on the dashboard. */}
      <Route
        path="/student"
        element={
          <RequireAuth roles={['CANDIDATE']}>
            <StudentHome />
          </RequireAuth>
        }
      />
      <Route
        path="/student/live"
        element={
          <RequireAuth roles={['CANDIDATE']}>
            <StudentLiveSessions />
          </RequireAuth>
        }
      />
      <Route
        path="/student/live/:id"
        element={
          <RequireAuth roles={['CANDIDATE']}>
            <StudentLiveRoom />
          </RequireAuth>
        }
      />
      <Route
        path="/campus/live-sessions"
        element={
          <RequireAuth roles={['CAMPUS']}>
            <CampusLiveSessions />
          </RequireAuth>
        }
      />
      <Route
        path="/campus/live-sessions/:id"
        element={
          <RequireAuth roles={['CAMPUS']}>
            <CampusLiveRoom />
          </RequireAuth>
        }
      />
      <Route
        path="/company/live-sessions"
        element={
          <RequireAuth roles={['COMPANY']}>
            <CompanyLiveSessions />
          </RequireAuth>
        }
      />
      <Route
        path="/company/live-sessions/:id"
        element={
          <RequireAuth roles={['COMPANY']}>
            <CompanyLiveRoom />
          </RequireAuth>
        }
      />
      <Route
        path="/admin/live-sessions"
        element={
          <RequireAuth roles={['ADMIN']}>
            <AdminLiveSessions />
          </RequireAuth>
        }
      />
      <Route
        path="/admin/live-sessions/:id"
        element={
          <RequireAuth roles={['ADMIN']}>
            <AdminLiveRoom />
          </RequireAuth>
        }
      />
      <Route
        path="/campus/ready"
        element={
          <RequireAuth roles={['CAMPUS']}>
            <CampusWhoIsReady />
          </RequireAuth>
        }
      />
      <Route
        path="/campus/tests"
        element={
          <RequireAuth roles={['CAMPUS']}>
            <CampusTests />
          </RequireAuth>
        }
      />
      <Route
        path="/campus/tests/library"
        element={
          <RequireAuth roles={['CAMPUS']}>
            <CampusTests />
          </RequireAuth>
        }
      />
      <Route
        path="/campus/tests/library/:id"
        element={
          <RequireAuth roles={['CAMPUS']}>
            <CampusTests />
          </RequireAuth>
        }
      />
      <Route
        path="/campus/tests/results/:id"
        element={
          <RequireAuth roles={['CAMPUS']}>
            <CampusTestResults />
          </RequireAuth>
        }
      />
      <Route
        path="/admin/mis/tests/:id"
        element={
          <RequireAuth roles={['ADMIN']}>
            <MisTestResults />
          </RequireAuth>
        }
      />
      <Route
        path="/admin/send-email"
        element={
          <RequireAuth roles={['ADMIN']}>
            <SendEmail />
          </RequireAuth>
        }
      />
      <Route
        path="/student/simulations"
        element={
          <RequireAuth roles={['CANDIDATE']}>
            <StudentSimulationList />
          </RequireAuth>
        }
      />
      <Route
        path="/student/simulations/:slug"
        element={
          <RequireAuth roles={['CANDIDATE']}>
            <StudentSimulationDetail />
          </RequireAuth>
        }
      />
      {(
        [
          ['/student/learn', <LearnList key="ll" />],
          ['/student/learn/:id', <CoursePage key="lc" />],
          ['/student/learn/:id/lessons/:lessonId', <LessonPage key="lp" />],
        ] as const
      ).map(([path, page]) => (
        <Route key={path} path={path} element={<RequireAuth roles={['CANDIDATE']}>{page}</RequireAuth>} />
      ))}
      {(
        [
          ['/student/prepare', <Prepare />],
          ['/student/prepare/plan', <PrepPlanPage />],
          ['/student/companies', <CompanyPrepList />],
          ['/student/companies/:id', <CompanyHubPage />],
          ['/student/companies/:id/practice/:setId', <CompanyPracticePage />],
          ['/student/practice', <Practice />],
          ['/student/gd', <GroupDiscussion />],
          ['/student/interview', <MockInterview />],
          ['/student/resume', <ResumePage />],
          ['/student/internships', <StudentInternships />],
          ['/student/grievances', <StudentGrievances />],
        ] as const
      ).map(([path, page]) => (
        <Route key={path} path={path} element={<RequireAuth roles={['CANDIDATE']}>{page}</RequireAuth>} />
      ))}
      {/* Soft skills now live in Learn. */}
      <Route path="/student/soft-skills" element={<Navigate to="/student/learn" replace />} />
      <Route
        path="/student/mock-tests/progress"
        element={
          <RequireAuth roles={['CANDIDATE']}>
            <MockProgress />
          </RequireAuth>
        }
      />
      <Route
        path="/student/mock-tests"
        element={
          <RequireAuth roles={['CANDIDATE']}>
            <MockTestList />
          </RequireAuth>
        }
      />
      {['/student/mock-tests/:id', '/student/mock-tests/:id/attempts/:number'].map((path) => (
        <Route
          key={path}
          path={path}
          element={
            <RequireAuth roles={['CANDIDATE']}>
              <MockTestPage />
            </RequireAuth>
          }
        />
      ))}
      <Route
        path="/student/start-test"
        element={
          <RequireAuth roles={['CANDIDATE']}>
            <StudentStartTest />
          </RequireAuth>
        }
      />
      <Route
        path="/student/assessments"
        element={
          <RequireAuth roles={['CANDIDATE']}>
            <StudentTests />
          </RequireAuth>
        }
      />
      <Route
        path="/student/assessments/:id"
        element={
          <RequireAuth roles={['CANDIDATE']}>
            <TakeTest />
          </RequireAuth>
        }
      />
      <Route
        path="/student/interviews"
        element={
          <RequireAuth roles={['CANDIDATE']}>
            <StudentInterviews />
          </RequireAuth>
        }
      />
      <Route
        path="/student/jobs"
        element={
          <RequireAuth roles={['CANDIDATE']}>
            <StudentJobsSoon />
          </RequireAuth>
        }
      />
      <Route
        path="/student/simulations/:slug/tasks/:taskId"
        element={
          <RequireAuth roles={['CANDIDATE']}>
            <StudentTaskPlayer />
          </RequireAuth>
        }
      />
      <Route
        path="/student/jobs/:id"
        element={
          <RequireAuth roles={['CANDIDATE']}>
            <StudentJobDetail />
          </RequireAuth>
        }
      />
      <Route
        path="/company/jobs/:id/applicants"
        element={
          <RequireAuth roles={['COMPANY']}>
            <CompanyJobApplicants />
          </RequireAuth>
        }
      />
      <Route
        path="/student/certificates"
        element={
          <RequireAuth roles={['CANDIDATE']}>
            <StudentCertificates />
          </RequireAuth>
        }
      />
      <Route
        path="/student/profile"
        element={
          <RequireAuth roles={['CANDIDATE']}>
            <StudentProfilePage />
          </RequireAuth>
        }
      />
      <Route path="/student/*" element={<Navigate to="/student" replace />} />

      {/* The company app: simulations, students' work, and work shared with them.
          Old company addresses from before the rebuild land on the overview. */}
      {/* A company Apli.ai put on hold fixes its sign-up here, and nowhere else. */}
      <Route
        path="/company/signup-review"
        element={
          <RequireAuth roles={['COMPANY']}>
            <FixSignup />
          </RequireAuth>
        }
      />
      <Route
        path="/company"
        element={
          <RequireAuth roles={['COMPANY']}>
            <CompanyOverview />
          </RequireAuth>
        }
      />
      <Route
        path="/company/profile"
        element={
          <RequireAuth roles={['COMPANY']}>
            <CompanyProfilePage />
          </RequireAuth>
        }
      />
      <Route
        path="/company/team"
        element={
          <RequireAuth roles={['COMPANY']}>
            <CompanyTeam />
          </RequireAuth>
        }
      />
      <Route
        path="/company/simulations"
        element={
          <RequireAuth roles={['COMPANY']}>
            <CompanySimulationList />
          </RequireAuth>
        }
      />
      <Route
        path="/company/simulations/new"
        element={
          <RequireAuth roles={['COMPANY']}>
            <CompanySimulationEditor />
          </RequireAuth>
        }
      />
      <Route
        path="/company/simulations/:id"
        element={
          <RequireAuth roles={['COMPANY']}>
            <CompanySimulationEditor />
          </RequireAuth>
        }
      />
      <Route
        path="/company/simulations/:id/analytics"
        element={
          <RequireAuth roles={['COMPANY']}>
            <CompanyAnalytics />
          </RequireAuth>
        }
      />
      <Route
        path="/company/reviews"
        element={
          <RequireAuth roles={['COMPANY']}>
            <CompanyWorkDesk />
          </RequireAuth>
        }
      />
      <Route
        path="/company/students/:candidateId"
        element={
          <RequireAuth roles={['COMPANY']}>
            <CompanyStudentPage />
          </RequireAuth>
        }
      />
      <Route
        path="/company/shared"
        element={
          <RequireAuth roles={['COMPANY']}>
            <CompanyShared />
          </RequireAuth>
        }
      />
      <Route
        path="/company/grievances"
        element={
          <RequireAuth roles={['COMPANY']}>
            <CompanyGrievances />
          </RequireAuth>
        }
      />
      <Route
        path="/company/tests"
        element={
          <RequireAuth roles={['COMPANY']}>
            <CompanyTests />
          </RequireAuth>
        }
      />
      <Route
        path="/company/tests/:id"
        element={
          <RequireAuth roles={['COMPANY']}>
            <CompanyTest />
          </RequireAuth>
        }
      />
      <Route
        path="/company/reports"
        element={
          <RequireAuth roles={['COMPANY']}>
            <CompanyReports />
          </RequireAuth>
        }
      />
      <Route
        path="/company/offers"
        element={
          <RequireAuth roles={['COMPANY']}>
            <CompanyOffers />
          </RequireAuth>
        }
      />
      <Route
        path="/company/interviews"
        element={
          <RequireAuth roles={['COMPANY']}>
            <CompanyInterviewList />
          </RequireAuth>
        }
      />
      <Route
        path="/company/interviews/group-discussions"
        element={
          <RequireAuth roles={['COMPANY']}>
            <CompanyGroupDiscussions />
          </RequireAuth>
        }
      />
      <Route
        path="/company/interviews/group-discussions/:id/call"
        element={
          <RequireAuth roles={['COMPANY']}>
            <CompanyGroupDiscussionRoom />
          </RequireAuth>
        }
      />
      <Route
        path="/company/interviews/group-discussions/:id"
        element={
          <RequireAuth roles={['COMPANY']}>
            <CompanyGroupDiscussion />
          </RequireAuth>
        }
      />
      <Route
        path="/company/interviews/new"
        element={
          <RequireAuth roles={['COMPANY']}>
            <CompanyInterviewEditor />
          </RequireAuth>
        }
      />
      <Route
        path="/company/interviews/invites/:inviteId/call"
        element={
          <RequireAuth roles={['COMPANY']}>
            <CompanyInterviewRoom />
          </RequireAuth>
        }
      />
      <Route
        path="/student/interviews/:inviteId/call"
        element={
          <RequireAuth roles={['CANDIDATE']}>
            <StudentInterviewRoom />
          </RequireAuth>
        }
      />
      <Route
        path="/company/interviews/code-pads/:id"
        element={
          <RequireAuth roles={['COMPANY']}>
            <CompanyCodePad />
          </RequireAuth>
        }
      />
      <Route
        path="/student/interviews/code-pads/:id"
        element={
          <RequireAuth roles={['CANDIDATE']}>
            <StudentCodePad />
          </RequireAuth>
        }
      />
      <Route
        path="/company/interviews/invites/:inviteId"
        element={
          <RequireAuth roles={['COMPANY']}>
            <CompanyInterviewInvite />
          </RequireAuth>
        }
      />
      <Route
        path="/company/interviews/:id"
        element={
          <RequireAuth roles={['COMPANY']}>
            <CompanyInterviewEditor />
          </RequireAuth>
        }
      />
      <Route
        path="/company/jobs"
        element={
          <RequireAuth roles={['COMPANY']}>
            <CompanyJobList />
          </RequireAuth>
        }
      />
      <Route
        path="/company/jobs/new"
        element={
          <RequireAuth roles={['COMPANY']}>
            <CompanyJobEditor />
          </RequireAuth>
        }
      />
      <Route
        path="/company/jobs/:id"
        element={
          <RequireAuth roles={['COMPANY']}>
            <CompanyJobEditor />
          </RequireAuth>
        }
      />
      <Route path="/company/*" element={<Navigate to="/company" replace />} />

      <Route path="/signup" element={<GetStarted />} />
      <Route path="*" element={<NotFound />} />
    </Routes>
  );
}

function ComingSoon({ role }: { role: string }) {
  return (
    <main className="status-page">
      <p className="eyebrow">{role}</p>
      <h1>Your dashboard is not built yet.</h1>
      <p className="status-lede">
        Sign-in works and your role is recognised. This area arrives with the next milestone.
      </p>
      <p className="status-back">
        <Link to="/">← Back to the site</Link>
      </p>
    </main>
  );
}

/**
 * Who can create an account, and how. There is exactly one open door - a
 * company registering itself - and everyone else arrives by invitation, so
 * this page routes people rather than pretending there is one signup for all.
 */
function GetStarted() {
  return (
    <main className="status-page">
      <p className="eyebrow">Accounts</p>
      <h1>How you get an account.</h1>
      <p className="status-lede">
        It depends on who you are. Only companies sign themselves up; everyone else is invited by
        the college or company they belong to.
      </p>

      <div className="paths">
        <section className="path">
          <h2>You are hiring</h2>
          <p>
            Register your company. You can draft roles straight away; the Apli.ai team verifies the
            registration before anything reaches a student.
          </p>
          <Link to="/register/company" className="btn btn-primary">
            Register your company
          </Link>
        </section>

        <section className="path">
          <h2>You are a college</h2>
          <p>
            Your university, or the Apli.ai team, sets up your placement cell and sends the first
            login. Your placement officer adds the rest of the team and the student roster.
          </p>
          <a href="mailto:hello@apli.example" className="btn btn-secondary">
            Ask to be set up
          </a>
        </section>

        <section className="path">
          <h2>You are a student</h2>
          <p>
            Your placement cell adds you to your batch and sends you a link. Nobody else can create
            a student account, which is what makes the roster worth trusting.
          </p>
          <span className="path-note">Ask your placement cell for your link.</span>
        </section>
      </div>

      <p className="status-back">
        <Link to="/login">← Sign in instead</Link>
      </p>
    </main>
  );
}

function NotFound() {
  return (
    <main className="status-page">
      <p className="eyebrow">404</p>
      <h1>No page here.</h1>
      <p className="status-lede">The link may be out of date, or the page may not exist yet.</p>
      <p className="status-back">
        <Link to="/">← Back to the site</Link>
      </p>
    </main>
  );
}
