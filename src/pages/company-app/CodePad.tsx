import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ApiError } from '../../api/client';
import { companyPadApi, LANGUAGES, languageLabel, type CodeQuestion } from '../../api/codePads';
import { CodeEditor, PadStatus, usePad } from '../../components/CodePad';
import Frame from './Frame';
import { useAccess } from './access';
import './people.css';

const msg = (e: unknown, fallback: string) => (e instanceof ApiError ? e.message : fallback);

/**
 * The interviewer's side of a coding pad: the question on the left (typed,
 * or picked from the company's own questions), the shared editor on the
 * right, and End when the interview is over. The code is read, not run.
 */
export default function CompanyCodePad() {
  const { id = '' } = useParams();
  return <CompanyPadScreen id={id} />;
}

/** The pad: a page of its own, or `bare` beside the video in an interview room. */
export function CompanyPadScreen({ id, bare = false }: { id: string; bare?: boolean }) {

  const { edits } = useAccess();
  const may = edits('interviews');
  const { pad, code, type, setLanguage, take, error, state } = usePad(id, companyPadApi);
  const [bank, setBank] = useState<CodeQuestion[]>([]);
  const [draft, setDraft] = useState<string | null>(null);
  const [starter, setStarter] = useState<string | undefined>(undefined);
  const [title, setTitle] = useState('');
  const [busy, setBusy] = useState(false);
  const [said, setSaid] = useState<string | null>(null);
  const [fail, setFail] = useState<string | null>(null);

  useEffect(() => {
    companyPadApi.questions().then(setBank).catch(() => setBank([]));
  }, []);

  if (!pad) {
    if (bare) return error ? <p className="sa-alert">{error}</p> : <p className="sa-loading">Opening the coding pad…</p>;
    return (
      <Frame>
        <div className="sa-wrap sa-body">{error ? <p className="sa-alert">{error}</p> : <p className="sa-loading">Opening the coding pad…</p>}</div>
      </Frame>
    );
  }

  const closed = Boolean(pad.closedAt);
  const editing = draft !== null;

  async function run(what: () => Promise<void>, fallback: string) {
    setBusy(true);
    setFail(null);
    setSaid(null);
    try {
      await what();
    } catch (e) {
      setFail(msg(e, fallback));
    } finally {
      setBusy(false);
    }
  }

  const pick = (qid: string) => {
    const q = bank.find((b) => b.id === qid);
    if (!q) return;
    setDraft(q.prompt);
    setStarter(q.starter ?? undefined);
    setTitle(q.title);
    if (q.language) setLanguage(q.language);
  };

  const giveQuestion = () =>
    run(async () => {
      take(await companyPadApi.setQuestion(pad.id, (draft ?? '').trim(), starter, pad.language));
      setDraft(null);
      setStarter(undefined);
      setSaid(code.trim() || !starter ? 'The student sees the question now.' : 'The student sees the question and the starting code now.');
    }, 'Could not set the question.');

  const keep = () =>
    run(async () => {
      const q = await companyPadApi.addQuestion({ title: title.trim(), prompt: (draft ?? pad.question ?? '').trim(), starter: starter || undefined, language: pad.language });
      setBank((b) => [q, ...b]);
      setSaid('Saved to your questions.');
    }, 'Could not save the question.');

  const end = () =>
    run(async () => {
      take(await companyPadApi.close(pad.id));
      setSaid('Ended. The code is kept with the interview.');
    }, 'Could not end it.');

  const body = (
 <>
        {(fail || error) && <p className="sa-alert">{fail || error}</p>}
        {said && <p className="jl-said">{said}</p>}
        <div className="pad">
          <aside className="pad-side">
            <h2 className="st-h">The question</h2>
            {!editing && (pad.question ? <p className="pad-question">{pad.question}</p> : <p className="iv-muted">No question yet. The student sees an empty pad until you give one.</p>)}
            {may && !closed && !editing && (
              <div className="ts-actions">
                <button type="button" className="sa-btn is-ghost" onClick={() => setDraft(pad.question ?? '')}>
                  {pad.question ? 'Change the question' : 'Write a question'}
                </button>
                {bank.length > 0 && (
                  <select aria-label="Pick one of your questions" value="" onChange={(e) => pick(e.target.value)} className="pad-pick">
                    <option value="">Pick one of yours…</option>
                    {bank.map((q) => (
                      <option key={q.id} value={q.id}>
                        {q.title}
                      </option>
                    ))}
                  </select>
                )}
              </div>
            )}
            {editing && (
              <div className="pad-draft">
                <textarea value={draft ?? ''} onChange={(e) => setDraft(e.target.value)} rows={8} maxLength={5000} placeholder="e.g. Write a function that tells whether a word reads the same backwards." aria-label="The question" />
                {starter && <p className="iv-muted">With starting code, put in the pad if it is still empty.</p>}
                <div className="ts-actions">
                  <button type="button" className="sa-btn" disabled={busy || !(draft ?? '').trim()} onClick={() => void giveQuestion()}>
                    Show it to the student
                  </button>
                  <button type="button" className="sa-quiet" onClick={() => { setDraft(null); setStarter(undefined); }}>
                    Cancel
                  </button>
                </div>
                <label className="pad-keep">
                  <span>Keep it for other interviews as</span>
                  <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Short title, e.g. Palindrome check" maxLength={160} />
                  <button type="button" className="sa-btn is-ghost" disabled={busy || title.trim().length < 3 || (draft ?? '').trim().length < 10} onClick={() => void keep()}>
                    Save to your questions
                  </button>
                </label>
              </div>
            )}
            {may && !closed && (
              <div className="pad-end">
                <button type="button" className="sa-quiet" disabled={busy} onClick={() => void end()}>
                  End the coding pad
                </button>
                <small>When the interview is over. The code is kept, and neither side can change it after.</small>
              </div>
            )}
          </aside>

          <div className="pad-main">
            <div className="pad-top">
              {may && !closed ? (
                <select aria-label="Language" value={pad.language} onChange={(e) => setLanguage(e.target.value)} className="pad-pick">
                  {LANGUAGES.map((l) => (
                    <option key={l.key} value={l.key}>
                      {l.label}
                    </option>
                  ))}
                </select>
              ) : (
                <b>{languageLabel(pad.language)}</b>
              )}
              <PadStatus pad={pad} state={state} them={pad.student} />
            </div>
            <CodeEditor value={code} onChange={type} language={pad.language} readOnly={closed || !may || pad.pen === 'them'} label="Shared code" />
          </div>
        </div>
  </>
  );
  if (bare) return <div className="pad-bare">{body}</div>;
  return (
    <Frame>
      <section className="sa-hero is-short">
        <div className="sa-wrap">
          <p className="sa-eyebrow">
            <Link to={`/company/interviews/invites/${pad.inviteId}`} className="sa-link">
              ← {pad.student}
            </Link>{' '}
            · {pad.role} · {pad.round}
          </p>
          <h1>Coding pad</h1>
          <p className="sa-lede">
            {closed
              ? 'This pad has ended. Here is the code as it was.'
              : `${pad.student} sees this pad on their interview page. You both see every change as it is typed. The code is read, not run.`}
          </p>
        </div>
      </section>

      <div className="sa-wrap sa-body">{body}</div>
    </Frame>
  );
}
