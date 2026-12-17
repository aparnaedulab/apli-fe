import { Link } from 'react-router-dom';
import Shell from './Shell';
import './prepare.css';

/** /student/interview - the AI mock interview, not open yet. */
export default function MockInterview() {
  return (
    <Shell>
      <section className="sa-hero is-short">
        <div className="sa-wrap">
          <p className="sa-eyebrow">
            <Link to="/student/prepare">← Prepare</Link>
          </p>
          <h1>
            AI mock <span className="sa-mark">interview</span>
          </h1>
          <p className="sa-lede">Practise answering interview questions and get feedback on what you said.</p>
        </div>
      </section>

      <div className="sa-wrap mt">
        <div className="pp-soon">
          <span className="pp-badge is-soon">Coming soon</span>
          <h2>Not open yet</h2>
          <p className="pp-note">When it opens, you will be able to:</p>
          <ul className="pp-list">
            <li>choose a role and get questions for it - about you, your projects, and how you handle situations;</li>
            <li>answer by typing or speaking, against the clock if you like;</li>
            <li>see feedback on each answer: structure, examples, clarity and length;</li>
            <li>keep your past interviews and watch your answers improve.</li>
          </ul>
          <p className="pp-note" style={{ marginTop: 14 }}>Until then:</p>
          <div className="pp-row">
            <Link className="sa-btn" to="/student/gd">
              Practise a group discussion
            </Link>
            <Link className="sa-btn is-ghost" to="/student/learn">
              Learn soft skills
            </Link>
          </div>
        </div>
      </div>
    </Shell>
  );
}
