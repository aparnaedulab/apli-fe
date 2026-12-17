import { Link } from 'react-router-dom';
import MediaGallery from '../../components/media/MediaGallery';
import type { CompanySim } from '../../api/companyApp';
import { FILE_TYPES, type PageDraft, type QuestionDraft } from '../../api/taskPages';

const LEVEL: Record<CompanySim['level'], string> = { BEGINNER: 'Beginner', INTERMEDIATE: 'Intermediate', ADVANCED: 'Advanced' };
const HOW: Record<string, string> = { text: 'written here', link: 'a link', file: 'a file' };

/** A simulation that is out, being checked or retired: the whole of it to read, with nothing that looks like a form. */
export default function SimRead({ sim, analytics }: { sim: CompanySim; analytics: boolean }) {
  const out = sim.status === 'LIVE' || sim.status === 'RETIRED';
  return (
    <div className="simr-page">
      <section className="simr-part">
        <p className="simr-lead">{sim.summary}</p>
        {sim.about && <p className="simr-text">{sim.about}</p>}
        <dl className="sa-facts">
          <div>
            <dt>Field</dt>
            <dd>{sim.field}</dd>
          </div>
          <div>
            <dt>Level</dt>
            <dd>{LEVEL[sim.level]}</dd>
          </div>
          <div>
            <dt>Time shown to students</dt>
            <dd>About {sim.hours} hours</dd>
          </div>
          <div>
            <dt>Skills</dt>
            <dd>{sim.skills.join(', ') || 'None given'}</dd>
          </div>
        </dl>
        <MediaGallery items={sim.media ?? []} />
        {out && analytics && (
          <Link to={`/company/simulations/${sim.id}/analytics`} className="sa-link">
            How students are doing on it <span aria-hidden="true">→</span>
          </Link>
        )}
      </section>

      <h2>
        {sim.tasks.length} task{sim.tasks.length === 1 ? '' : 's'}
      </h2>
      {sim.tasks.map((t, i) => (
        <details key={t.id} className="simr-part" open={i === 0}>
          <summary>
            <b>
              {i + 1}. {t.title}
            </b>
            <span>About {t.minutes} min</span>
          </summary>
          <p className="simr-text">{t.brief}</p>
          <Bullets title="What they learn" items={t.learn} />
          <Bullets title="What they do" items={t.steps} ordered />
          <MediaGallery items={t.media ?? []} compact />
          {t.pages.map((p, k) => (
            <Page key={k} page={p} />
          ))}
          <p className="simr-handin">
            <b>They hand in:</b> {t.handIn || 'their answer'} ({t.handInKinds.map((k) => HOW[k] ?? k).join(' or ')}
            {t.handInKinds.includes('file') && t.fileTypes.length > 0 && `: ${t.fileTypes.map((f) => fileLabel(f)).join(', ')}`})
          </p>
        </details>
      ))}
    </div>
  );
}

const fileLabel = (f: string) => {
  const known = (FILE_TYPES as readonly { key: string; label: string }[]).find((x) => x.key === f);
  return known?.label ?? f;
};

function Bullets({ title, items, ordered }: { title: string; items: string[]; ordered?: boolean }) {
  const list = items.filter((x) => x.trim());
  if (!list.length) return null;
  const rows = list.map((x, i) => <li key={i}>{x}</li>);
  return (
    <div className="simr-bullets">
      <h3>{title}</h3>
      {ordered ? <ol>{rows}</ol> : <ul>{rows}</ul>}
    </div>
  );
}

function Page({ page: p }: { page: PageDraft }) {
  if (p.kind === 'read') {
    return (
      <div className="simr-sub">
        <h3>To read: {p.title}</h3>
        <p className="simr-text">{p.body}</p>
        {p.videoUrl && (
          <a href={p.videoUrl} target="_blank" rel="noreferrer" className="sa-link">
            Video ↗
          </a>
        )}
      </div>
    );
  }
  return (
    <div className="simr-sub">
      <h3>Quick check: {p.title}</h3>
      <ol>
        {p.questions.map((q, i) => (
          <li key={i}>
            {q.prompt}
            <small>{answerOf(q)}</small>
          </li>
        ))}
      </ol>
    </div>
  );
}

/** The right answer in a line. Only the company sees it. */
function answerOf(q: QuestionDraft): string {
  switch (q.kind) {
    case 'text':
      return 'A written answer, for you to read.';
    case 'choice':
      return `Right: ${q.correct.map((c) => q.options[c]).join(', ')}`;
    case 'order':
      return `Right order: ${q.items.join(', then ')}`;
    case 'sort':
      return `Right: ${q.groups.map((g, gi) => `${g} (${q.items.filter((x) => x.group === gi).map((x) => x.text).join(', ')})`).join('; ')}`;
  }
}
