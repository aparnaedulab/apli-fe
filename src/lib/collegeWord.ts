import { useAuth } from '../auth/AuthContext';

/**
 * What a student calls the place that looks after their placements.
 *
 * Most students are at an affiliated college. Students of the university's
 * own departments study under no college, so "your college" would be wrong
 * for them: they read "your department".
 */
export function useCollegeWord() {
  const { user } = useAuth();
  const dept = user?.inUniversityUnit === true;
  return {
    /** "college" or "department" */
    word: dept ? 'department' : 'college',
    /** "College" or "Department" */
    Word: dept ? 'Department' : 'College',
  };
}
