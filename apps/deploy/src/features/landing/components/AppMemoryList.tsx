import { cssVars } from "~/features/landing/css-vars";
import {
  APP_MEMORY_LIMIT_MB,
  APPS_MEMORY_MB,
  EXAMPLE_APPS,
  SERVER_MEMORY_MB,
} from "~/features/landing/density-example";

const gb = (mb: number) => (mb / 1024).toFixed(1);

// Memory per app against its limit. The fills grow in when the list scrolls into view.
export function AppMemoryList() {
  return (
    <div className="flex flex-col gap-3">
      <div className="text-fg-subtle flex items-baseline justify-between gap-3 text-xs">
        <span>Memory per app</span>
        <span className="font-mono">limit {APP_MEMORY_LIMIT_MB} MB each</span>
      </div>
      <ul className="flex flex-col gap-2">
        {EXAMPLE_APPS.map((app, index) => (
          <li
            key={app.name}
            className="grid grid-cols-[7.5rem_minmax(0,1fr)_3.75rem] items-center gap-3"
          >
            <span className="text-fg truncate font-mono text-[0.8125rem]">
              {app.name}
            </span>
            <span className="bg-raised h-1.5 overflow-hidden rounded-full">
              <span
                className="meter-fill bg-ion block h-full rounded-full"
                style={cssVars({
                  "--fill": (app.memoryMb / APP_MEMORY_LIMIT_MB).toFixed(3),
                  "--i": index,
                })}
              />
            </span>
            <span className="text-fg-muted text-right font-mono text-xs tabular-nums">
              {app.memoryMb} MB
            </span>
          </li>
        ))}
      </ul>
      <p className="border-line text-fg-muted border-t pt-3 text-sm">
        The apps use{" "}
        <span className="text-fg font-mono">{gb(APPS_MEMORY_MB)} GB</span> of
        the server's{" "}
        <span className="text-fg font-mono">{gb(SERVER_MEMORY_MB)} GB</span>.
        The rest is room to grow.
      </p>
    </div>
  );
}
