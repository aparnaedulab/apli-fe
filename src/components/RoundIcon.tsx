/** What a round is, as a small line drawing in the colour of the text around it. */
const PATHS: Record<string, string> = {
  RESUME_SCREEN: 'M7 3h7l4 4v14H7zM14 3v4h4M10 12h5M10 16h5',
  MCQ_TEST: 'M4 6l1.5 1.5L8 5M4 13l1.5 1.5L8 12M11 6.5h9M11 13.500h9M4 19h4M11 19h9',
  VIDEO_INTERVIEW: 'M3 7h12v10H3zM15 11l6-3.500v9L15 13',
  LIVE_INTERVIEW: 'M4 5h16v11H10l-4 4v-4H4zM8 9h8M8 12h5',
  GROUP_DISCUSSION: 'M9 11a3 3 0 100-6 3 3 0 000 6zM3 19c0-3 2.500-5 6-5s6 2 6 5M16 5.500a3 3 0 010 5.500M17.500 14.500c2.200.600 3.500 2.300 3.500 4.500',
  ASSIGNMENT: 'M6 5h12v16H6zM9 3h6v4H9zM9 12h6M9 16h4',
  WORK_SIMULATION: 'M3 8h18v12H3zM9 8V5h6v3M3 13h18',
};
const OTHER = 'M12 3l8 4.500v9L12 21l-8-4.500v-9zM12 12l8-4.500M12 12v9M12 12L4 7.500';

export default function RoundIcon({ type, size = 18 }: { type: string; size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.7}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d={PATHS[type] ?? OTHER} />
    </svg>
  );
}
