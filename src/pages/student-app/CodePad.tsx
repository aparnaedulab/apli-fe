import { useParams, Link } from 'react-router-dom';
import { studentPadApi, languageLabel } from '../../api/codePads';
import { CodeEditor, PadStatus, usePad } from '../../components/CodePad';
import Shell from './Shell';

/**
 * The student's side of a coding pad: the interviewer's question and the
 * shared editor. The interviewer sees every change as it is typed.
 */
export default function StudentCodePad() {
  const { id = '' } = useParams();
  return <StudentPadScreen id={id} />;
}

/** The pad: a page of its own, or `bare` beside the video in an interview room. */
export function StudentPadScreen({ id, bare = false }: { id: string; bare?: boolean }) {
  const { pad, code, type, error, state } = usePad(id, studentPadApi);
  const body = (
    <>
      {error && <p className="sa-alert">{error}</p>}
      {!pad && !error && <p className="sa-loading">Opening the coding pad…</p>}
      {pad && (
        <div className="pad">
          <aside className="pad-side">
            <h2 className="st-h">The question</h2>
            {pad.question ? <p className="pad-question">{pad.question}</p> : <p className="iv-muted">Your interviewer has not given a question yet. It appears here as soon as they do.</p>}
          </aside>
          <div className="pad-main">
            <div className="pad-top">
              <b>{languageLabel(pad.language)}</b>
              <PadStatus pad={pad} state={state} them="Your interviewer" />
            </div>
            <CodeEditor value={code} onChange={type} language={pad.language} readOnly={Boolean(pad.closedAt) || pad.pen === 'them'} label="Your code" />
          </div>
        </div>
      )}
    </>
  );
  if (bare) return <div className="pad-bare">{body}</div>;

  return (
    <Shell>
      <section className="sa-hero is-short">
        <div className="sa-wrap">
          <p className="sa-eyebrow">
            <Link to="/student/interviews" className="sa-link">
              ← Interviews
            </Link>
            {pad && ` · ${pad.company} · ${pad.role}`}
          </p>
          <h1>Coding pad</h1>
          <p className="sa-lede">
            {pad?.closedAt
              ? 'Your interviewer has ended this pad. Here is your code as it was.'
              : 'Write your answer here while you talk. Your interviewer sees every change as you type, and may type too. Think out loud: how you get there matters more than finishing.'}
          </p>
        </div>
      </section>
      <div className="sa-wrap sa-body">{body}</div>
    </Shell>
  );
}
