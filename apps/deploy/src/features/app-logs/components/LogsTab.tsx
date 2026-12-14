import type { LevelFilter, LogFilters } from "~/features/app-logs/app-logs";
import type { APP_LOG_STREAMS } from "~/features/apps/host-protocol";
import { useRef, useState } from "react";
import { focusFindField, useFindShortcut } from "@soroi/ui";
import { Search, X } from "lucide-react";
import { ClearLogsButton } from "~/features/app-logs/components/ClearLogsButton";
import { DownloadLogsButton } from "~/features/app-logs/components/DownloadLogsButton";
import { LogLinesView } from "~/features/app-logs/components/LogLinesView";
import { cn } from "~/ui/class-names";
import { IconButton } from "~/ui/IconButton";
import { Input } from "~/ui/Input";
import { Select } from "~/ui/Select";

type StreamChoice = "all" | (typeof APP_LOG_STREAMS)[number];

const LEVELS: { value: LevelFilter; label: string }[] = [
  { value: "all", label: "All" },
  { value: "warn", label: "Warnings and errors" },
  { value: "error", label: "Errors" },
];

const STREAMS: { value: StreamChoice; label: string }[] = [
  { value: "all", label: "All output" },
  { value: "stdout", label: "Standard output" },
  { value: "stderr", label: "Error output" },
  { value: "dokkr", label: "Soroi Deploy events" },
];

interface LogsTabProps {
  app: { id: string; name: string };
  filters: LogFilters;
  // Only the filters that change. The route merges them into the URL it has now.
  onFiltersChange: (change: Partial<LogFilters>) => void;
}

// What the app prints, searchable and live. Filters live in the URL, so the first page renders on the server.
export function LogsTab({ app, filters, onFiltersChange }: LogsTabProps) {
  // A new number after a delete starts the view again without the lines it streamed.
  const [generation, setGeneration] = useState(0);
  const level = filters.level ?? "all";
  const searchBox = useRef<HTMLInputElement>(null);
  useFindShortcut(() => focusFindField(searchBox.current));

  function change(next: Partial<LogFilters>) {
    onFiltersChange(next);
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-2">
        <form
          role="search"
          className="relative min-w-60 flex-1"
          onSubmit={(event) => {
            event.preventDefault();
            const q = new FormData(event.currentTarget).get("q");
            change({
              q: typeof q === "string" && q.trim() ? q.trim() : undefined,
            });
          }}
        >
          <Search
            aria-hidden
            className="text-fg-subtle pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2"
          />
          <Input
            ref={searchBox}
            key={filters.q ?? ""}
            name="q"
            type="search"
            defaultValue={filters.q ?? ""}
            placeholder="Search logs, then press Enter"
            aria-label="Search logs"
            className="pr-10 pl-9"
            mono
          />
          {filters.q ? (
            <IconButton
              label="Clear search"
              icon={<X />}
              size="sm"
              className="absolute top-1/2 right-1 -translate-y-1/2"
              onClick={() => change({ q: undefined })}
            />
          ) : null}
        </form>
        <div
          role="group"
          aria-label="Level"
          className="flex flex-wrap items-center gap-1.5"
        >
          {LEVELS.map((choice) => (
            <button
              key={choice.value}
              type="button"
              aria-pressed={level === choice.value}
              onClick={() =>
                change({
                  level: choice.value === "all" ? undefined : choice.value,
                })
              }
              className={cn(
                "rounded-chip inline-flex h-8 cursor-pointer items-center border px-2.5 text-xs transition-colors",
                level === choice.value
                  ? "border-line-strong bg-raised text-fg"
                  : "border-line text-fg-subtle hover:text-fg-muted",
              )}
            >
              {choice.label}
            </button>
          ))}
        </div>
        <Select<StreamChoice>
          items={STREAMS}
          value={filters.stream ?? "all"}
          onValueChange={(stream) =>
            change({ stream: stream === "all" ? undefined : stream })
          }
          className="w-44"
        />
        <div className="ml-auto flex items-center gap-1">
          <DownloadLogsButton appId={app.id} filters={filters} />
          <ClearLogsButton
            appId={app.id}
            appName={app.name}
            onCleared={() => setGeneration((current) => current + 1)}
          />
        </div>
      </div>
      <LogLinesView
        key={`${generation}:${filters.q ?? ""}:${level}:${filters.stream ?? ""}`}
        appId={app.id}
        filters={filters}
      />
    </div>
  );
}
