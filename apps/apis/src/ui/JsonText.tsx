const TOKENS =
  /("(?:\\.|[^"\\])*"(?=\s*:))|("(?:\\.|[^"\\])*")|\b(true|false|null)\b|(-?\b\d[\d.eE+-]*)/g;

// Pretty JSON where names, texts and numbers look different.
export function JsonText({ text }: { text: string }) {
  const parts: { text: string; kind?: string }[] = [];
  let at = 0;
  for (const match of text.matchAll(TOKENS)) {
    parts.push({ text: text.slice(at, match.index) });
    parts.push({
      text: match[0],
      kind: match[1] ? undefined : match[2] ? "text-accent" : "text-add",
    });
    at = match.index + match[0].length;
  }
  parts.push({ text: text.slice(at) });
  return parts.map((part, index) => (
    <span key={index} className={part.kind}>
      {part.text}
    </span>
  ));
}
