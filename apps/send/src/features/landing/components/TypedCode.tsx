// Code with its strings in colour. The part that is not typed yet keeps its place.
export function TypedCode({
  code,
  typed = code.length,
}: {
  code: string;
  typed?: number;
}) {
  const shown = code.slice(0, typed);
  const rest = code.slice(typed);
  return (
    <pre className="font-mono wrap-anywhere whitespace-pre-wrap">
      {shown.split(/("[^"]*"?)/).map((part, index) => (
        <span key={index} className={index % 2 ? "text-accent" : undefined}>
          {part}
        </span>
      ))}
      {shown && rest ? <span className="trail-caret" /> : null}
      <span className="opacity-0">{rest}</span>
    </pre>
  );
}
