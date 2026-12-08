// A boost is named after the start of its post, like Meta does.
export function boostName(text: string) {
  const line = text.split("\n")[0]?.trim() ?? "";
  const short = line.length > 40 ? `${line.slice(0, 38).trimEnd()}…` : line;
  return `Boost: ${short}`;
}
