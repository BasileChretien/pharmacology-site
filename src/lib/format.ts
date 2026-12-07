// Short French wording for delays, as shown on the answer buttons.
const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

export function formatDelay(milliseconds: number): string {
  if (milliseconds < MINUTE) return 'maintenant';
  if (milliseconds < HOUR) return `${Math.round(milliseconds / MINUTE)} min`;
  if (milliseconds < 2 * DAY) return `${Math.round(milliseconds / HOUR)} h`;
  if (milliseconds < 60 * DAY) return `${Math.round(milliseconds / DAY)} j`;
  return `${Math.round(milliseconds / (30 * DAY))} mois`;
}

export function cardCountLabel(count: number): string {
  return `${count} ${count > 1 ? 'cartes' : 'carte'}`;
}
