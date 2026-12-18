import { useEffect, useState } from 'react';
import { ApiError } from '../../api/client';
import { applicantApi, type ApplicantRow, type BulkAction, type BulkResult } from '../../api/applications';
import { companyAssessmentApi, type CompanyAssessment } from '../../api/assessments';
import { localNow } from '../../components/InviteToInterview';
import { useAccess } from './access';

const msg = (e: unknown, fb: string) => (e instanceof ApiError ? e.message : fb);
const people = (n: number) => `${n} ${n === 1 ? 'student' : 'students'}`;

/** Who each action can move, by the same rule the server applies. */
const FITS: Record<BulkAction, string[]> = {
  shortlist: ['APPLIED', 'UNDER_REVIEW', 'WAITLISTED'],
  reject: ['APPLIED', 'UNDER_REVIEW', 'SHORTLISTED', 'IN_ROUND', 'WAITLISTED'],
  interview: ['APPLIED', 'UNDER_REVIEW', 'WAITLISTED', 'SHORTLISTED'],
};

type Open = BulkAction | 'test' | null;

/**
 * What can be done to everyone ticked at once: shortlist, turn down, invite
 * to interview, send a test, or download. Each one that tells students
 * something is asked once more with the count, and the answer says what
 * happened to every student, including the ones it did not fit.
 */
export default function BulkBar({
  jobId,
  jobTitle,
  chosen,
  onClear,
  onDone,
}: {
  jobId: string;
  jobTitle: string;
  chosen: ApplicantRow[];
  onClear: () => void;
  /** What happened, in a sentence, and whether the list needs loading again. */
  onDone: (said: string, reload: boolean) => void;
}) {
  const { edits } = useAccess();
  const [open, setOpen] = useState<Open>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [note, setNote] = useState('');
  const [message, setMessage] = useState('');
  const [startsAt, setStartsAt] = useState('');
  const [tests, setTests] = useState<CompanyAssessment[] | null>(null);
  const [testId, setTestId] = useState('');
  const [dueAt, setDueAt] = useState('');

  const n = chosen.length;
  /** How many the open action fits, and a line about the rest. */
  const fit = (a: BulkAction) => chosen.filter((c) => FITS[a].includes(c.status)).length;
  const leftOut = (a: BulkAction, why: string) => {
    const k = n - fit(a);
    return k > 0 ? ` ${people(k)} ${why} ${k === 1 ? 'is' : 'are'} left as they are.` : '';
  };
  const acts = edits('jobs');
  const invites = edits('interviews') || edits('jobs');

  // Asked once: the button shows only for a company that has a test to send.
  useEffect(() => {
    if (!acts || tests) return;
    companyAssessmentApi
      .list()
      .then((t) => {
        setTests(t);
        if (t.length === 1) setTestId(t[0]!.id);
      })
      .catch(() => setTests([]));
  }, [acts, tests]);

  const show = (o: Open) => {
    setError(null);
    setOpen((cur) => (cur === o ? null : o));
  };

  /** One sentence for the whole batch, naming anyone left out and why. */
  const tell = (verb: string, r: BulkResult) => {
    const head = r.done ? `${people(r.done)} ${verb}.` : `No one was ${verb}.`;
    if (!r.skipped.length) return head;
    const why = r.skipped
      .slice(0, 4)
      .map((s) => `${s.name} (${s.reason})`)
      .join(', ');
    return `${head} Left out: ${why}${r.skipped.length > 4 ? ` and ${r.skipped.length - 4} more` : ''}.`;
  };

  async function run(action: BulkAction, verb: string) {
    setBusy(true);
    setError(null);
    try {
      const r = await applicantApi.bulk({
        jobId,
        ids: chosen.map((c) => c.id),
        action,
        note: note.trim() || undefined,
        message: message.trim() || undefined,
        startsAt: startsAt ? new Date(startsAt).toISOString() : undefined,
      });
      setOpen(null);
      setNote('');
      setMessage('');
      setStartsAt('');
      onDone(tell(verb, r), true);
    } catch (e) {
      setError(msg(e, 'That did not go through. Nothing was changed.'));
    } finally {
      setBusy(false);
    }
  }

  async function sendTest() {
    if (!testId) {
      setError('Choose a test.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const r = await companyAssessmentApi.assign(testId, chosen.map((c) => c.id), dueAt ? new Date(dueAt).toISOString() : undefined);
      setOpen(null);
      onDone(`The test went to ${people(r.assigned)}.${r.alreadyHad ? ` ${people(r.alreadyHad)} already had it.` : ''}`, false);
    } catch (e) {
      setError(msg(e, 'Could not send the test.'));
    } finally {
      setBusy(false);
    }
  }

  async function download() {
    setBusy(true);
    setError(null);
    try {
      await applicantApi.download(jobId, chosen.map((c) => c.id), `Applicants - ${jobTitle}.xlsx`);
    } catch (e) {
      setError(msg(e, 'Could not download the list.'));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="bb" role="region" aria-label="Act on the chosen applicants">
      <div className="bb-row">
        <b>{people(n)} chosen</b>
        <div className="bb-acts">
          {acts && (
            <button type="button" className={`sa-btn is-small is-ghost ${open === 'shortlist' ? 'is-on' : ''}`} onClick={() => show('shortlist')}>
              Shortlist
            </button>
          )}
          {acts && (
            <button type="button" className={`sa-btn is-small is-ghost ${open === 'reject' ? 'is-on' : ''}`} onClick={() => show('reject')}>
              Not shortlisted
            </button>
          )}
          {invites && (
            <button type="button" className={`sa-btn is-small is-ghost ${open === 'interview' ? 'is-on' : ''}`} onClick={() => show('interview')}>
              Invite to interview
            </button>
          )}
          {acts && (tests?.length ?? 0) > 0 && (
            <button type="button" className={`sa-btn is-small is-ghost ${open === 'test' ? 'is-on' : ''}`} onClick={() => show('test')}>
              Send a test
            </button>
          )}
          <button type="button" className="sa-btn is-small is-ghost" disabled={busy} onClick={() => void download()}>
            Download (Excel)
          </button>
          <button type="button" className="sa-quiet" onClick={onClear}>
            Clear
          </button>
        </div>
      </div>

      {open === 'shortlist' && (
        <form
          className="bb-form"
          onSubmit={(e) => {
            e.preventDefault();
            void run('shortlist', 'shortlisted');
          }}
        >
          <p>
            <b>Shortlist {people(fit('shortlist'))}?</b> Each one is told they are shortlisted.{leftOut('shortlist', 'already past this stage')}
          </p>
          <input value={note} maxLength={500} onChange={(e) => setNote(e.target.value)} placeholder="A note for your team only (optional)" />
          <Confirm busy={busy || fit('shortlist') === 0} yes={`Yes, shortlist ${fit('shortlist')}`} onCancel={() => setOpen(null)} />
        </form>
      )}

      {open === 'reject' && (
        <form
          className="bb-form"
          onSubmit={(e) => {
            e.preventDefault();
            void run('reject', 'turned down');
          }}
        >
          <p>
            <b>Turn down {people(fit('reject'))}?</b> Each one is told you are not taking their application further. You cannot undo it.
            {leftOut('reject', 'already decided')}
          </p>
          <input value={note} maxLength={500} onChange={(e) => setNote(e.target.value)} placeholder="Why, for your team only (optional)" />
          <Confirm busy={busy || fit('reject') === 0} yes={`Yes, turn down ${fit('reject')}`} onCancel={() => setOpen(null)} />
        </form>
      )}

      {open === 'interview' && (
        <form
          className="bb-form"
          onSubmit={(e) => {
            e.preventDefault();
            void run('interview', 'invited to interview');
          }}
        >
          <p>
            <b>
              Invite {people(fit('interview'))} to interview for {jobTitle}?
            </b>{' '}
            They go through this job's own rounds and are shortlisted too. Each one is told.{leftOut('interview', 'already in interviews or decided')}
          </p>
          <div className="bb-two">
            <label>
              <span>First round starts (optional)</span>
              <input type="datetime-local" min={localNow()} value={startsAt} onChange={(e) => setStartsAt(e.target.value)} />
            </label>
            <label>
              <span>Message to them (optional)</span>
              <input value={message} maxLength={1000} onChange={(e) => setMessage(e.target.value)} placeholder="What to prepare, who they will meet" />
            </label>
          </div>
          <Confirm busy={busy || fit('interview') === 0} yes={`Yes, invite ${fit('interview')}`} onCancel={() => setOpen(null)} />
        </form>
      )}

      {open === 'test' && (
        <form
          className="bb-form"
          onSubmit={(e) => {
            e.preventDefault();
            void sendTest();
          }}
        >
          {tests === null ? (
            <p>Loading your tests…</p>
          ) : tests.length === 0 ? (
            <p>
              You have no tests yet. Add one under <b>Interviews</b>, then send it from here.
            </p>
          ) : (
            <>
              <p>
                <b>Send a test to {people(n)}.</b> Each one is told and sees it in their applications. Anyone who already has it is not sent it twice.
              </p>
              <div className="bb-two">
                <label>
                  <span>Test</span>
                  <select value={testId} onChange={(e) => setTestId(e.target.value)}>
                    <option value="">Choose a test</option>
                    {tests.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.title}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  <span>Due by (optional)</span>
                  <input type="datetime-local" min={localNow()} value={dueAt} onChange={(e) => setDueAt(e.target.value)} />
                </label>
              </div>
              <Confirm busy={busy} yes={`Send to ${n}`} onCancel={() => setOpen(null)} />
            </>
          )}
        </form>
      )}

      {error && <p className="sa-alert">{error}</p>}
    </div>
  );
}

function Confirm({ busy, yes, onCancel }: { busy: boolean; yes: string; onCancel: () => void }) {
  return (
    <div className="cst-actions">
      <button type="button" className="sa-quiet" disabled={busy} onClick={onCancel}>
        Cancel
      </button>
      <button type="submit" className="sa-btn is-small" disabled={busy}>
        {busy ? 'Working…' : yes}
      </button>
    </div>
  );
}
