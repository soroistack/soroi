const MARKED = /(`[^`\n]+`|\*\*[^*\n]+\*\*)/;

export function AboutText({ text }: { text: string }) {
  return text.split(MARKED).map((part, index) => {
    if (index % 2 === 0) return part;
    return part.startsWith("`") ? (
      <code key={index} className="text-fg font-mono text-xs">
        {part.slice(1, -1)}
      </code>
    ) : (
      <strong key={index} className="text-fg font-semibold">
        {part.slice(2, -2)}
      </strong>
    );
  });
}
