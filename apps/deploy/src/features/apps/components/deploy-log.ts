import type { LOG_STREAMS } from "~/features/apps/host-protocol";

export type LogStream = (typeof LOG_STREAMS)[number];
export type LineTone = "danger" | "flare" | null;

export interface LogLine {
  // Unique and increasing in this buffer, for React keys.
  id: number;
  stream: LogStream;
  text: string;
  tone: LineTone;
}

export interface LogBuffer {
  lines: readonly LogLine[];
  // The last chunk position seen. A resumed stream may resend older chunks.
  lastPosition: number | null;
  // Lines dropped from the front to keep the buffer small.
  dropped: number;
  nextId: number;
}

// Long builds print a lot. The viewer keeps the newest lines; the copy holds the same.
export const MAX_LOG_LINES = 5000;

export function emptyLog(): LogBuffer {
  return { lines: [], lastPosition: null, dropped: 0, nextId: 0 };
}

// Escape sequences: colors (CSI … m), cursor moves and OSC titles.
const ANSI_PATTERN =
  // eslint-disable-next-line no-control-regex
  /\u001B(?:\[[0-?]*[ -/]*[@-~]|\][^\u0007]*(?:\u0007|\u001B\\)|[@-Z\\-_])/g;

export function stripAnsi(text: string) {
  return text.replace(ANSI_PATTERN, "");
}

// Red marks errors and yellow warnings. Other colors are dropped.
export function lineTone(raw: string): LineTone {
  // eslint-disable-next-line no-control-regex
  const colors = [...raw.matchAll(/\u001B\[([\d;]*)m/g)].flatMap((match) =>
    (match[1] ?? "").split(";"),
  );
  if (colors.some((code) => code === "31" || code === "91")) return "danger";
  if (colors.some((code) => code === "33" || code === "93")) return "flare";
  return null;
}

// A progress bar rewrites its line with \r. Only the last state is worth showing.
function lastFrame(raw: string) {
  const parts = raw.split("\r").filter((part) => part.length > 0);
  return parts.at(-1) ?? "";
}

export function appendChunk(
  buffer: LogBuffer,
  chunk: { position: number; stream: LogStream; lines: readonly string[] },
  max = MAX_LOG_LINES,
): LogBuffer {
  if (buffer.lastPosition !== null && chunk.position <= buffer.lastPosition) {
    return buffer;
  }
  let nextId = buffer.nextId;
  const added = chunk.lines.map((raw) => {
    const frame = lastFrame(raw);
    return {
      id: nextId++,
      stream: chunk.stream,
      text: stripAnsi(frame),
      tone: lineTone(frame),
    };
  });
  const all = [...buffer.lines, ...added];
  const overflow = Math.max(0, all.length - max);
  return {
    lines: overflow > 0 ? all.slice(overflow) : all,
    lastPosition: chunk.position,
    dropped: buffer.dropped + overflow,
    nextId,
  };
}

export function filterLines(
  lines: readonly LogLine[],
  streams: ReadonlySet<LogStream>,
) {
  return lines.filter((line) => streams.has(line.stream));
}

export function countByStream(lines: readonly LogLine[]) {
  const counts: Record<LogStream, number> = {
    build: 0,
    release: 0,
    deploy: 0,
    runtime: 0,
  };
  for (const line of lines) counts[line.stream] += 1;
  return counts;
}

// Plain text for the copy button, one "[stream] line" per line.
export function logText(lines: readonly LogLine[]) {
  return lines.map((line) => `[${line.stream}] ${line.text}`).join("\n");
}
