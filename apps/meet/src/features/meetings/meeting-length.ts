export const LENGTHS = [15, 30, 45, 60, 90, 120, 180];

export function lengthLabel(minutes: number) {
  if (minutes < 60) return `${minutes} min`;
  const hours = minutes / 60;
  return Number.isInteger(hours)
    ? `${hours} h`
    : `${Math.floor(hours)} h 30 min`;
}
