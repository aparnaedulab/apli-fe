import ConsoleHeader from './ConsoleHeader';
import Grievances from '../shared/Grievances';
import './Platform.css';

/** Grievances about Apli.ai itself - the website, an account, verification - raised by companies. The answer here is final. */
export default function ConsoleGrievances() {
  return (
    <div className="console">
      <ConsoleHeader />
      <main className="console-main">
        <section className="console-hero">
          <div>
            <p className="eyebrow">Grievances</p>
            <h1>Grievances about Apli.ai.</h1>
            <p className="console-lede">
              Raised about the website, an account or verification. Reply within 2 days and answer within 7. Your answer
              closes it.
            </p>
          </div>
        </section>
        <Grievances desk="platform" />
      </main>
    </div>
  );
}
