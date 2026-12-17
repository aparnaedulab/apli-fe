import { useEffect, useRef } from 'react';
import { Link } from 'react-router-dom';
import type { StudentWorkLine } from '../../api/companyApp';
import type { AppStatus } from '../../api/applications';
import './people.css';

/** Pieces shared by every page that names a student. */

export const STAGE: Record<AppStatus, { label: string; tone: string }> = {
  APPLIED: { label: 'New', tone: 'is-review' },
  UNDER_REVIEW: { label: 'Reviewing', tone: 'is-review' },
  SHORTLISTED: { label: 'Shortlisted', tone: 'is-working' },
  IN_ROUND: { label: 'In rounds', tone: 'is-working' },
  WAITLISTED: { label: 'Waitlisted', tone: '' },
  OFFERED: { label: 'Offered', tone: 'is-verified' },
  ACCEPTED: { label: 'Accepted', tone: 'is-verified' },
  HIRED: { label: 'Hired', tone: 'is-verified' },
  DECLINED: { label: 'Declined', tone: '' },
  REJECTED: { label: 'Not shortlisted', tone: 'is-changes' },
  WITHDRAWN: { label: 'Withdrawn', tone: '' },
};

export const WORK_STATUS: Record<StudentWorkLine['status'], { label: string; tone: string }> = {
  ACTIVE: { label: 'Working on it', tone: 'is-working' },
  IN_REVIEW: { label: 'Waiting for your review', tone: 'is-review' },
  NEEDS_WORK: { label: 'Sent back for changes', tone: 'is-changes' },
  COMPLETED: { label: 'Approved', tone: 'is-verified' },
  LEFT: { label: 'Stopped', tone: '' },
};

/** "FULL_TIME" -> "Full time" */
export const jobTypeText = (t: string) => t.charAt(0) + t.slice(1).toLowerCase().replace(/_/g, ' ');

/** A student's name, opening everything the company has on them. */
export function StudentLink({ id, name }: { id: string; name: string }) {
  return (
    <Link to={`/company/students/${id}`} className="cst-name">
      {name}
    </Link>
  );
}

/** Their simulations in a line each: which one, where it stands, and how the tests went. */
export function WorkLines({ work }: { work: StudentWorkLine[] }) {
  return (
    <ul className="cst-work">
      {work.map((w) => {
        const st = WORK_STATUS[w.status];
        return (
          <li key={w.runId}>
            <Link to={`/company/students/${w.candidateId}`}>
              <b>{w.simulation}</b>
              <span className={`sa-status ${st.tone}`}>{w.company ? 'Verified' : st.label}</span>
              {w.total !== null && (
                <span className="cst-score">
                  Tests {w.score} of {w.total} right
                </span>
              )}
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

/** Who opened a job or a simulation was not kept before this day, so older ones show fewer than they had. */
export const COUNTED_FROM = '2026-12-14';
export const daysSince = (iso: string) => Math.floor((Date.now() - new Date(iso).getTime()) / 86_400_000);
/** Enough people looked to mean something, and few of them went on to apply or start. */
export const fewWentOn = (opened: number, went: number) => opened >= 10 && went / opened < 0.2;

/** Facts that would make somebody stop on this one. */
export function Worth({ points }: { points: string[] }) {
  if (!points.length) return null;
  return (
    <div>
      <h2>Worth knowing</h2>
      <ul className="ap-worth">
        {points.map((p) => (
          <li key={p}>{p}</li>
        ))}
      </ul>
    </div>
  );
}

/** The last one was decided on from the foot of the page: this one starts at the top. */
export function useFromTop(loaded = true) {
  const top = useRef<HTMLElement>(null);
  useEffect(() => {
    if (top.current && top.current.getBoundingClientRect().top < 60) top.current.scrollIntoView({ block: 'start' });
    // Again once they have loaded: until then the page is too short to hold its place.
  }, [loaded]);
  return top;
}
