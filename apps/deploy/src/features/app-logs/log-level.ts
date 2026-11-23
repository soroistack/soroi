import type { LogLevel } from "~/features/app-logs/app-logs";

const WORDS: Record<string, LogLevel> = {
  fatal: "error",
  panic: "error",
  critical: "error",
  crit: "error",
  emerg: "error",
  alert: "error",
  error: "error",
  err: "error",
  warning: "warn",
  warn: "warn",
  notice: "info",
  info: "info",
  debug: "debug",
  trace: "debug",
  verbose: "debug",
};

// Escape sequences: colors (CSI … m), cursor moves and OSC titles.
const ANSI =
  // eslint-disable-next-line no-control-regex
  /\u001B(?:\[[0-?]*[ -/]*[@-~]|\][^\u0007]*(?:\u0007|\u001B\\)|[@-Z\\-_])/g;

function fromWord(value: unknown): LogLevel | null {
  if (typeof value === "number") {
    // pino and bunyan: 10 trace, 20 debug, 30 info, 40 warn, 50 error, 60 fatal.
    if (value >= 50) return "error";
    if (value >= 40) return "warn";
    if (value >= 30) return "info";
    return "debug";
  }
  if (typeof value !== "string") return null;
  return WORDS[value.trim().toLowerCase()] ?? null;
}

function fromJson(text: string): LogLevel | null | undefined {
  if (!text.startsWith("{")) return undefined;
  try {
    const parsed: unknown = JSON.parse(text);
    if (typeof parsed !== "object" || parsed === null) return undefined;
    const record = parsed as Record<string, unknown>;
    return (
      fromWord(record.level) ??
      fromWord(record.severity) ??
      fromWord(record.levelname) ??
      fromWord(record.lvl) ??
      null
    );
  } catch {
    return undefined;
  }
}

// Lines that only appear when something threw: stack frames and crash headers.
const STACK_LINE =
  /^(\s+at\s.+[:(]|Traceback \(most recent call last\)|panic: |goroutine \d+ \[|Uncaught |Unhandled |(PHP )?Fatal error|[\w.$]*(Error|Exception)(: |\s*$)|\s+File ".+", line \d+)/;

// The level word at the start, e.g. "ERROR ...", "[warn] ...", "2026-11-23 12:00:01 WARN ...".
// Only timestamps and [tags] may come before it, so "Fixed the error" is no error.
const PREFIX =
  /^(?:(?:\[[^\]\s]*\]|[\d:.,TZ+/-]+)\s+){0,4}?\[?(fatal|panic|critical|crit|error|err|warning|warn|notice|info|debug|trace)\]?[\s:|]/i;
const LOGFMT = /\b(?:level|lvl|severity)=["']?(\w+)/i;

// Best guess from the text alone. Null when the line gives no hint. Never from the stream:
// many frameworks print ordinary lines to stderr.
export function detectLevel(raw: string): LogLevel | null {
  const text = raw.replace(ANSI, "").trim();
  if (text === "") return null;
  const json = fromJson(text);
  if (json !== undefined) return json;
  const logfmt = LOGFMT.exec(text);
  if (logfmt) {
    const level = fromWord(logfmt[1]);
    if (level) return level;
  }
  const prefix = PREFIX.exec(text);
  if (prefix) return fromWord(prefix[1]);
  if (STACK_LINE.test(raw.replace(ANSI, ""))) return "error";
  return null;
}

export function levelsFor(filter: "all" | "warn" | "error"): LogLevel[] | null {
  if (filter === "error") return ["error"];
  if (filter === "warn") return ["error", "warn"];
  return null;
}
