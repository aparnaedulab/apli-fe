import AdminLayout from './AdminLayout';
import { institutionTestsApi } from '../../api/baseline';
import { TestLibrary } from '../platform/ConsoleTests';

/**
 * This institution's own mock tests, written by its admin.
 *
 * Seen by the institution's students, in every one of its colleges, beside
 * the platform's mock tests - and by nobody else's. The same screens the
 * platform team uses, narrowed by the server to this institution.
 */
export default function AdminMockTests() {
  return (
    <AdminLayout>
      <header className="page-head">
        <div>
          <p className="eyebrow">Mock tests</p>
          <h1>Practice tests for this institution</h1>
          <p className="page-lede">
            Make a mock test, add its questions and publish it. Only this institution’s students see it, beside the
            platform’s own mock tests. Practice only: no review and no certificate.
          </p>
        </div>
      </header>
      <TestLibrary api={institutionTestsApi} base="/admin/mock-tests" />
    </AdminLayout>
  );
}
