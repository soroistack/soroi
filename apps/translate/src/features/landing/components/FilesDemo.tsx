import { useContext, useState } from "react";
import { cn } from "@soroi/ui";
import { useSuspenseQuery } from "@tanstack/react-query";
import {
  demoProject,
  LOCALES,
  oldFiles,
} from "~/features/landing/demo-project";
import { SectionLanguage } from "~/features/landing/section-language";
import {
  diffValues,
  isEmptyDiff,
  localeFilePath,
  stringifyLocaleFile,
} from "~/features/sync/sync-format";
import { useTRPC } from "~/platform/trpc-client";
import { Button } from "~/ui/Button";

const pathOf = (code: string) =>
  localeFilePath("src/locales/{locale}.json", code);
const linesOf = (values: Record<string, string>) =>
  stringifyLocaleFile(values, "nested").trimEnd().split("\n");

// The language files of the site, with the app's own file format. The two commands
// answer like the translate tool does.
export function FilesDemo() {
  const { locale } = useContext(SectionLanguage);
  const trpc = useTRPC();
  const { data: sheet } = useSuspenseQuery(
    trpc.translations.sheet.queryOptions({ project: demoProject.slug }),
  );
  const [files, setFiles] = useState(oldFiles);
  const [before, setBefore] = useState(oldFiles);
  const [command, setCommand] = useState<"check" | "pull">("check");

  const remote = Object.fromEntries(
    LOCALES.map(({ code }) => [
      code,
      Object.fromEntries(
        sheet.rows.map((row) => [row.key, row.cells[code]?.value ?? ""]),
      ),
    ]),
  );
  const changed = (from: typeof files, to: typeof files, code: string) => {
    const diff = diffValues(from[code] ?? {}, to[code] ?? {});
    return isEmptyDiff(diff) ? null : `${diff.changed.length} changed`;
  };
  const behind = LOCALES.filter(({ code }) => changed(files, remote, code));

  const output =
    command === "pull"
      ? [
          ...LOCALES.map(
            ({ code }) =>
              `${pathOf(code)}: ${changed(before, files, code) ?? "up to date"}`,
          ),
          `Pulled ${demoProject.name}.`,
        ]
      : behind.length > 0
        ? behind.map(
            ({ code }) =>
              `✗ ${pathOf(code)} is behind Soroi Translate: ${changed(files, remote, code)}. Run translate pull.`,
          )
        : [
            `✓ ${sheet.rows.length} keys in ${LOCALES.length} languages match Soroi Translate.`,
          ];
  const failed = command === "check" && behind.length > 0;

  function pull() {
    setBefore(files);
    setFiles(remote);
    setCommand("pull");
  }

  const old = new Set(linesOf(before[locale] ?? {}));
  return (
    <div className="bg-raised/60 rounded-panel flex flex-col gap-4 p-4 sm:p-6">
      <p className="text-fg-muted font-mono text-sm">{pathOf(locale)}</p>
      <pre
        tabIndex={0}
        aria-label={pathOf(locale)}
        className="bg-surface rounded-control overflow-x-auto py-3 font-mono text-xs leading-5 sm:text-sm sm:leading-6"
      >
        {linesOf(files[locale] ?? {}).map((line, i) => (
          <span
            key={i}
            className={cn(
              "tr-line block break-words whitespace-pre-wrap transition-colors duration-300",
              !old.has(line) && "bg-add-bg text-add",
            )}
          >
            {line}
          </span>
        ))}
      </pre>
      <div className="flex flex-wrap gap-2">
        <Button
          variant={behind.length > 0 ? "primary" : "secondary"}
          onClick={pull}
          className="h-11 font-mono"
        >
          translate pull
        </Button>
        <Button
          variant={behind.length > 0 ? "secondary" : "primary"}
          onClick={() => setCommand("check")}
          className="h-11 font-mono"
        >
          translate check
        </Button>
      </div>
      <ul
        aria-live="polite"
        className={cn(
          "tr-output flex flex-col gap-1 font-mono text-xs leading-5",
          failed ? "text-danger" : "text-fg-muted",
        )}
      >
        {output.map((line) => (
          <li key={line} className="break-words">
            {line}
          </li>
        ))}
      </ul>
    </div>
  );
}
