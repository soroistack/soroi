import type { AppLogLineView } from "~/features/app-logs/server/service";
import { lineTone, stripAnsi } from "~/features/apps/components/deploy-log";

export type LogLineData = AppLogLineView;

export interface LogVersion {
  id: string;
  commitSha: string | null;
  createdAt: string;
}

// The live tail keeps at most this many lines in the browser.
export const MAX_LIVE_LINES = 5_000;

export type ViewRow =
  | { kind: "day"; key: string; label: string }
  | { kind: "version"; key: string; version: LogVersion | null }
  | {
      kind: "line";
      key: string;
      line: LogLineData;
      text: string;
      // The other fields of a JSON line, shown dimmed after its message.
      fields: string | null;
      // Red or yellow from the app's own colors, for lines without a detected level.
      tone: "danger" | "flare" | null;
    };

// Logger fields the row already shows (time, level) or that say nothing (pid, hostname).
const HIDDEN_FIELDS = new Set([
  "level",
  "time",
  "timestamp",
  "pid",
  "hostname",
  "msg",
  "message",
  "severity",
  "v",
]);

function flatten(value: unknown, prefix: string, out: string[]) {
  if (out.length >= 12) return;
  if (typeof value === "object" && value !== null && !Array.isArray(value)) {
    for (const [key, inner] of Object.entries(value)) {
      flatten(inner, prefix ? `${prefix}.${key}` : key, out);
    }
    return;
  }
  out.push(
    `${prefix}=${typeof value === "string" ? value : JSON.stringify(value)}`,
  );
}

// pino, bunyan and similar print one JSON object per line. The message reads first, the rest
// as key=value. Other lines stay as they are.
export function structuredText(text: string): {
  text: string;
  fields: string | null;
} {
  if (!text.startsWith("{")) return { text, fields: null };
  try {
    const parsed: unknown = JSON.parse(text);
    if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed))
      return { text, fields: null };
    const record = parsed as Record<string, unknown>;
    const message = record.msg ?? record.message;
    if (typeof message !== "string") return { text, fields: null };
    const fields: string[] = [];
    for (const [key, value] of Object.entries(record)) {
      if (!HIDDEN_FIELDS.has(key)) flatten(value, key, fields);
    }
    return {
      text: message,
      fields: fields.length > 0 ? fields.join(" ") : null,
    };
  } catch {
    return { text, fields: null };
  }
}

// Pages come newest first. The view shows the oldest line at the top, then the live lines.
export function mergeLines(
  pages: readonly { lines: readonly LogLineData[] }[],
  live: readonly LogLineData[],
): LogLineData[] {
  const seen = new Set<number>();
  const out: LogLineData[] = [];
  const history = pages.flatMap((page) => page.lines).reverse();
  for (const line of [...history, ...live]) {
    if (seen.has(line.id)) continue;
    seen.add(line.id);
    out.push(line);
  }
  return out;
}

export function appendLive(
  current: readonly LogLineData[],
  added: readonly LogLineData[],
  max = MAX_LIVE_LINES,
) {
  const last = current.at(-1)?.id ?? 0;
  const fresh = added.filter((line) => line.id > last);
  if (fresh.length === 0) return current;
  const all = [...current, ...fresh];
  return all.length > max ? all.slice(all.length - max) : all;
}

// A progress bar rewrites its line with \r. Only the last state is worth showing.
function lastFrame(raw: string) {
  return raw.split("\r").filter(Boolean).at(-1) ?? "";
}

const DAY = new Intl.DateTimeFormat("en-GB", {
  timeZone: "UTC",
  weekday: "short",
  day: "numeric",
  month: "short",
});

export function formatTime(at: string) {
  return at.slice(11, 19);
}

// Lines with a day row when the UTC date changes and a version row when another deploy printed them.
export function viewRows(
  lines: readonly LogLineData[],
  versions: ReadonlyMap<string, LogVersion>,
): ViewRow[] {
  const rows: ViewRow[] = [];
  let day: string | null = null;
  let deployment: string | null | undefined;
  for (const line of lines) {
    const lineDay = line.at.slice(0, 10);
    if (lineDay !== day) {
      day = lineDay;
      rows.push({
        kind: "day",
        key: `day-${lineDay}-${line.id}`,
        label: DAY.format(new Date(line.at)),
      });
    }
    // The first line opens no version row: the page starts in the middle of a version.
    if (deployment !== undefined && line.deploymentId !== deployment) {
      rows.push({
        kind: "version",
        key: `version-${line.id}`,
        version: line.deploymentId
          ? (versions.get(line.deploymentId) ?? null)
          : null,
      });
    }
    deployment = line.deploymentId;
    const frame = lastFrame(line.text);
    rows.push({
      kind: "line",
      key: String(line.id),
      line,
      ...structuredText(stripAnsi(frame)),
      tone: line.level ? null : lineTone(frame),
    });
  }
  return rows;
}

// Plain text for the copy button, the same shape as the download.
export function linesText(lines: readonly LogLineData[]) {
  return lines
    .map(
      (line) =>
        `${line.at} ${line.stream} ${line.level ?? "-"} ${stripAnsi(lastFrame(line.text))}`,
    )
    .join("\n");
}
