/**
 * A saved time (ISO, UTC) as a datetime-local box wants it: in the user's own
 * timezone. Slicing the ISO string shows UTC instead - 23:59 IST reads 18:29,
 * and saving it back moves the time 5.5 hours earlier each time.
 */
export function toLocalInput(iso: string | null | undefined): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (isNaN(d.getTime())) return '';
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
}
