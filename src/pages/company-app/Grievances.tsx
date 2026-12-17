import Frame from './Frame';
import Grievances from '../shared/Grievances';

/** A company's grievances: about a college, a student, the university or Apli.ai. */
export default function CompanyGrievances() {
  return (
    <Frame>
      <section className="sa-hero is-short">
        <div className="sa-wrap">
          <p className="sa-eyebrow">Grievances</p>
          <h1>
            Raise a <span className="sa-mark">grievance</span>
          </h1>
          <p className="sa-lede">
            About a college, a student, the university or Apli.ai itself. Each goes to the people who can settle it, with
            dates by which they must reply and resolve it.
          </p>
        </div>
      </section>
      <div className="sa-wrap sa-body">
        <Grievances desk="mine" raiseAs="COMPANY" />
      </div>
    </Frame>
  );
}
