// The SQL RPC still serialises alert creation and limits it to one per UTC day.
export function shouldCheckForAlert(
  lastSent: string | null,
  now: number,
  changed: boolean,
  overdue: boolean,
) {
  if (!lastSent || changed || overdue) return true;
  return now - Date.parse(lastSent) >= 7 * 86400000;
}
