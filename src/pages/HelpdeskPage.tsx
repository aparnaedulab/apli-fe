import type { ReactNode } from 'react';
import { Navigate } from 'react-router-dom';
import { useAuth } from '../auth/AuthContext';
import MyHelpdesk from './shared/Helpdesk';
import Shell from './student-app/Shell';
import Frame from './company-app/Frame';
import CampusLayout from './campus/CampusLayout';
import AdminLayout from './admin/AdminLayout';

/** The Apli.ai helpdesk, in whichever layout the person signed in with. */

const LEDE = 'Stuck signing in, something not working, or not sure how to do a thing? The Apli.ai team answers here, and you will see their reply in your bell.';

function Hero({ children }: { children: ReactNode }) {
  return (
    <>
      <section className="sa-hero is-short">
        <div className="sa-wrap">
          <p className="sa-eyebrow">Helpdesk</p>
          <h1>
            Get <span className="sa-mark">help</span>
          </h1>
          <p className="sa-lede">{LEDE}</p>
        </div>
      </section>
      <div className="sa-wrap sa-body">{children}</div>
    </>
  );
}

function Head({ eyebrow, children }: { eyebrow: string; children: ReactNode }) {
  return (
    <>
      <header className="page-head">
        <div>
          <p className="eyebrow">{eyebrow}</p>
          <h1>Helpdesk</h1>
          <p className="page-lede">{LEDE}</p>
        </div>
      </header>
      {children}
    </>
  );
}

export default function HelpdeskPage() {
  const { user } = useAuth();
  // The platform team answers; it does not ask.
  if (user?.isPlatform) return <Navigate to="/platform/helpdesk" replace />;
  const body = <MyHelpdesk />;
  switch (user?.role) {
    case 'CANDIDATE':
      return (
        <Shell>
          <Hero>{body}</Hero>
        </Shell>
      );
    case 'COMPANY':
      return (
        <Frame>
          <Hero>{body}</Hero>
        </Frame>
      );
    case 'CAMPUS':
      return (
        <CampusLayout>
          <Head eyebrow="Placement cell">{body}</Head>
        </CampusLayout>
      );
    default:
      return (
        <AdminLayout>
          <Head eyebrow="Apli.ai">{body}</Head>
        </AdminLayout>
      );
  }
}
