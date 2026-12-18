import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { companyCallApi } from '../../api/calls';
import { companyPadApi } from '../../api/codePads';
import { companyInviteApi, type CompanyInvite } from '../../api/interviewInvites';
import { CallRoom } from '../../components/CallRoom';
import { CompanyPadScreen } from './CodePad';
import Frame from './Frame';
import { Verdict } from './InterviewInvite';
import { useAccess } from './access';
import './interviews.css';
import './people.css';

/** The interviewer's room: the video, with the coding pad and the verdict beside it. */
export default function CompanyInterviewRoom() {
  const { inviteId = '' } = useParams();
  const { edits } = useAccess();
  const [inv, setInv] = useState<CompanyInvite | null>(null);
  useEffect(() => {
    companyInviteApi.get(inviteId).then(setInv).catch(() => setInv(null));
  }, [inviteId]);

  return (
    <Frame>
      <div className="room-bar sa-wrap">
        <Link to={`/company/interviews/invites/${inviteId}`} className="sa-link">
          ← {inv ? `${inv.candidate.name} · ${inv.role}` : 'The interview'}
        </Link>
      </div>
      <CallRoom
        inviteId={inviteId}
        calls={companyCallApi}
        joinLabel="Start the call"
        them="You come in as the host, and let the student in from the lobby."
        side={() => <Side inviteId={inviteId} inv={inv} may={edits('interviews')} onSaved={setInv} />}
      />
    </Frame>
  );
}

function Side({ inviteId, inv, may, onSaved }: { inviteId: string; inv: CompanyInvite | null; may: boolean; onSaved: (i: CompanyInvite) => void }) {
  const [tab, setTab] = useState<'verdict' | 'pad'>('verdict');
  const [pad, setPad] = useState<string | null>(null);
  const [fail, setFail] = useState<string | null>(null);
  const round = inv?.process.rounds.find((r) => r.order === inv.currentRoundOrder);

  async function openPad() {
    setTab('pad');
    if (pad) return;
    try {
      setPad(await companyPadApi.open(inviteId));
    } catch (e) {
      setFail(e instanceof Error ? e.message : 'Could not open the coding pad.');
    }
  }

  return (
    <>
      <div className="room-tabs" role="tablist">
        <button type="button" role="tab" aria-selected={tab === 'verdict'} className={tab === 'verdict' ? 'is-on' : ''} onClick={() => setTab('verdict')}>
          Notes and verdict
        </button>
        <button type="button" role="tab" aria-selected={tab === 'pad'} className={tab === 'pad' ? 'is-on' : ''} onClick={() => void openPad()}>
          Coding pad
        </button>
      </div>
      <div>
        {tab === 'pad' && (fail ? <p className="sa-alert">{fail}</p> : pad ? <CompanyPadScreen id={pad} bare /> : <p className="sa-loading">Opening the coding pad…</p>)}
        {tab === 'verdict' &&
          (!inv ? (
            <p className="sa-loading">Loading…</p>
          ) : inv.status === 'ACCEPTED' && round && may ? (
            <div className="iv-round is-current">
              <Verdict inv={inv} round={round} onSaved={onSaved} />
            </div>
          ) : (
            <p className="iv-muted">{inv.status === 'ACCEPTED' ? 'Only your team members who manage interviews give verdicts.' : 'This interview has moved on.'}</p>
          ))}
      </div>
    </>
  );
}
