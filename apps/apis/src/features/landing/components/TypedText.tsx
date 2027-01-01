// Text that is being typed. The part that is not there yet keeps its place.
export function TypedText({ text, typed }: { text: string; typed: number }) {
  const rest = text.slice(typed);
  return (
    <>
      {text.slice(0, typed)}
      {typed > 0 && rest ? <span className="trail-caret" /> : null}
      <span className="opacity-0">{rest}</span>
    </>
  );
}
