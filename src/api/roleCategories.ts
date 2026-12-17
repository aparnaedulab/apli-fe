/**
 * The kinds of role a job can be - the same fixed list as the server's
 * jobs/roleCategory.ts. Companies pick one; students filter by it.
 */
export const ROLE_CATEGORIES = [
  { key: 'SOFTWARE', label: 'Software engineering' },
  { key: 'SECURITY', label: 'Cybersecurity' },
  { key: 'DATA', label: 'Data and analytics' },
  { key: 'PRODUCT', label: 'Product management' },
  { key: 'DESIGN', label: 'Design' },
  { key: 'CORE', label: 'Core engineering' },
  { key: 'CONSULTING', label: 'Consulting' },
  { key: 'FINANCE', label: 'Finance and accounts' },
  { key: 'SALES', label: 'Sales and business development' },
  { key: 'MARKETING', label: 'Marketing and content' },
  { key: 'OPERATIONS', label: 'Operations and supply chain' },
  { key: 'HR', label: 'Human resources' },
  { key: 'SUPPORT', label: 'Customer support' },
  { key: 'OTHER', label: 'Other' },
] as const;

export const roleCategoryLabel = (key: string | null | undefined) =>
  ROLE_CATEGORIES.find((c) => c.key === key)?.label ?? 'Other';

/** "Freshers", "0-2 years", "3+ years". */
export function experienceText(min: number, max: number | null | undefined): string {
  if (min === 0 && (max === null || max === undefined || max === 0)) return 'Freshers';
  if (max === null || max === undefined) return `${min}+ years`;
  if (min === max) return `${min} year${min === 1 ? '' : 's'}`;
  return `${min}–${max} years`;
}
