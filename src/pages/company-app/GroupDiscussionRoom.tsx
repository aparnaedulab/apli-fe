import { Link, useParams } from 'react-router-dom';
import { companyGdCallApi } from '../../api/calls';
import { CallRoom } from '../../components/CallRoom';
import Frame from './Frame';
import { CompanyGroupDiscussion } from './GroupDiscussions';
import './people.css';

/** A group discussion on video: the call for the panel and every student, with the marks grid beside it. */
export default function CompanyGroupDiscussionRoom() {
  const { id = '' } = useParams();
  return (
    <Frame>
      <div className="room-bar sa-wrap">
        <Link to={`/company/interviews/group-discussions/${id}`} className="sa-link">
          ← The group discussion
        </Link>
      </div>
      <CallRoom
        inviteId={id}
        calls={companyGdCallApi}
        joinLabel="Start the call"
        them="You come in as the host and let the students in from the lobby. The topic is yours to give."
        wide
        side={() => <CompanyGroupDiscussion discussionId={id} bare />}
      />
    </Frame>
  );
}
