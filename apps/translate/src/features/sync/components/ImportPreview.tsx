import type { inferRouterOutputs } from "@trpc/server";
import type { AppRouter } from "~/platform/root-router";

type Preview = inferRouterOutputs<AppRouter>["sync"]["previewImport"];

function plural(count: number, word: string) {
  return `${count} ${count === 1 ? word : `${word}s`}`;
}

export function ImportPreview({
  preview,
  overwrite,
  source = "files",
}: {
  preview: Preview;
  overwrite: boolean;
  // What the texts came from: "files" or "rows".
  source?: string;
}) {
  const changes = preview.textsFilled + preview.textsReplaced;
  return (
    <div className="rounded-control bg-raised/40 flex flex-col gap-2 p-3 text-sm">
      <p>
        {plural(preview.keys, "key")} in the {source}.{" "}
        {preview.edits === 0
          ? preview.conflictCount > 0
            ? "Nothing new to add."
            : "Soroi Translate already has every text."
          : `Adds ${plural(preview.keysCreated, "new key")} and writes ${plural(changes, "text")}${
              preview.textsReplaced > 0
                ? ` (${preview.textsReplaced} replaced)`
                : ""
            }.`}
      </p>
      {preview.edits > preview.maxEdits ? (
        <p className="text-danger">
          That is {preview.edits} changes. One import takes at most{" "}
          {preview.maxEdits}. Import fewer {source} at a time.
        </p>
      ) : null}
      {preview.conflictCount > 0 && !overwrite ? (
        <div className="flex flex-col gap-1">
          <p className="text-fg-muted">
            {plural(preview.conflictCount, "text")} in the {source}{" "}
            {preview.conflictCount === 1 ? "differs" : "differ"} from Soroi
            Translate. Soroi Translate keeps its own, unless you replace them.
          </p>
          <ul className="text-caption flex flex-col gap-1 font-mono">
            {preview.conflicts.map((conflict) => (
              <li key={`${conflict.key}:${conflict.locale}`}>
                <span className="text-fg">{conflict.key}</span>{" "}
                <span className="text-fg-subtle uppercase">
                  [{conflict.locale}]
                </span>
                <br />
                <span className="text-fg-subtle">file: </span>
                {conflict.local}
                <br />
                <span className="text-fg-subtle">copydeck: </span>
                {conflict.remote}
              </li>
            ))}
          </ul>
          {preview.conflictCount > preview.conflicts.length ? (
            <p className="text-caption text-fg-subtle">
              And {preview.conflictCount - preview.conflicts.length} more.
            </p>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
