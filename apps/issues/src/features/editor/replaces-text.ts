// Says if a value from outside may replace the text in the editor. While the person types, only a
// reset after send may: its empty value follows the typed text. Any other value is an older save.
export function replacesText({
  value,
  previous,
  typed,
  focused,
}: {
  value: string;
  previous: string;
  typed: string;
  focused: boolean;
}) {
  if (value === typed) return false;
  return !focused || (value === "" && previous === typed);
}
