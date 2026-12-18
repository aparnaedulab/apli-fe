import Shell from './Shell';
import Grievances from '../shared/Grievances';
import { daysText, useGrievanceRules } from '../../api/grievances';
import { useCollegeWord } from '../../lib/collegeWord';

/** A student's grievances: raised with their college, escalated to the university when needed. */
export default function StudentGrievances() {
  const { word } = useCollegeWord();
  const [rules] = useGrievanceRules();
  return (
    <Shell>
      <section className="sa-hero is-short">
        <div className="sa-wrap">
          <p className="sa-eyebrow">Grievances</p>
          <h1>
            Raise a <span className="sa-mark">grievance</span>
          </h1>
          <p className="sa-lede">
            Something wrong with a posting, an application, an evaluation or someone’s conduct? Your {word} must reply
            within {daysText(rules.respondDays)} and resolve it within {daysText(rules.collegeDays)}. If it does not, or
            you are not satisfied, it goes to the university.
          </p>
        </div>
      </section>
      <div className="sa-wrap sa-body">
        <Grievances desk="mine" raiseAs="STUDENT" />
      </div>
    </Shell>
  );
}
