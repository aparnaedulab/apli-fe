import AdminLayout from './AdminLayout';
import { institutionCoursesApi } from '../../api/learn';
import { CourseLibrary } from '../platform/ConsoleLearn';

/**
 * This institution's own courses: soft skills, a subject refresher, how a
 * company it works with interviews. Seen by its students only, beside the
 * platform's courses.
 */
export default function AdminLearn() {
  return (
    <AdminLayout>
      <header className="page-head">
        <div>
          <p className="eyebrow">Learn</p>
          <h1>Courses for this institution</h1>
          <p className="page-lede">
            Short lessons with a video, notes and a quick check. Only this institution’s students see what you publish
            here, beside the platform’s own courses. Progress stays with each student: no certificates.
          </p>
        </div>
      </header>
      <CourseLibrary api={institutionCoursesApi} base="/admin/learn" />
    </AdminLayout>
  );
}
