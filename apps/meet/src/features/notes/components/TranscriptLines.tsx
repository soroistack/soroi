import type { Line } from "~/features/notes/server/service";

// Newest at the bottom. The reversed column keeps the newest line in view without a script.
export function TranscriptLines({ lines }: { lines: Line[] }) {
  if (lines.length === 0)
    return (
      <p className="text-fg-muted text-caption">
        Nothing yet. Words show up after each sentence.
      </p>
    );
  return (
    <div className="flex max-h-64 flex-col-reverse overflow-y-auto">
      <ol className="flex flex-col gap-2" data-testid="transcript">
        {lines.map((line) => (
          <li key={line.id} className="text-caption wrap-anywhere">
            <span className="text-fg-muted">{line.speaker}: </span>
            {line.text}
          </li>
        ))}
      </ol>
    </div>
  );
}
