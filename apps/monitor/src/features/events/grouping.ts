import type {
  NormalizedEvent,
  StackFrame,
} from "~/features/events/event-types";

const UUID =
  /\b[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b/gi;
const HEX = /\b(?:0x)?[0-9a-f]{12,}\b/gi;
const NUMBER = /\b\d+(?:\.\d+)?\b/g;

// Ids, counts and addresses change between events of the same bug, so they leave the fingerprint.
export function normalizeMessage(message: string) {
  return message
    .replace(UUID, "<uuid>")
    .replace(HEX, "<hex>")
    .replace(NUMBER, "<n>")
    .trim();
}

function basename(file: string) {
  return file.split(/[\\/]/).pop() ?? file;
}

// Browsers name the same function differently: "HTMLButtonElement.onClick [as click]" in Chrome, "onClick" in Firefox.
export function normalizeFunction(name: string | null) {
  if (!name) return "?";
  return name
    .replace(/^async /, "")
    .replace(/ \[as [^\]]+\]$/, "")
    .replace(
      /^(?:HTML\w*(?:Element|Document)|Object|Window|Document|EventTarget)\./,
      "",
    );
}

function groupingFrames(frames: StackFrame[]) {
  const inApp = frames.filter((frame) => frame.inApp);
  return (inApp.length > 0 ? inApp : frames).slice(0, 5);
}

// Stripped Rust release builds name no functions. Only the panic line tells two panics in one file apart.
function frameName(event: NormalizedEvent, frame: StackFrame) {
  if (!frame.function && event.platform === "rust" && frame.line !== null) {
    return `line ${frame.line}`;
  }
  return normalizeFunction(frame.function);
}

// Line numbers are left out, so the issue survives code moving up or down in the file.
export function fingerprintParts(event: NormalizedEvent): string[] {
  if (event.exception) {
    const frames = groupingFrames(event.exception.frames);
    if (frames.length > 0) {
      return [
        event.exception.type,
        ...frames.map(
          (frame) => `${basename(frame.file)}:${frameName(event, frame)}`,
        ),
      ];
    }
    return [event.exception.type, normalizeMessage(event.exception.message)];
  }
  return ["message", normalizeMessage(event.message ?? "")];
}

function shortPath(file: string) {
  const clean = file.replace(/^https?:\/\/[^/]+/, "").replace(/^\//, "");
  return clean.split(/[\\/]/).slice(-2).join("/");
}

export function describeEvent(event: NormalizedEvent) {
  if (event.exception) {
    const top = groupingFrames(event.exception.frames)[0];
    return {
      title: event.exception.type,
      subtitle: event.exception.message,
      culprit: top
        ? `${top.function ? normalizeFunction(top.function) : "<anonymous>"} (${shortPath(top.file)})`
        : null,
    };
  }
  const message = (event.message ?? "Unknown error").split("\n")[0] ?? "";
  return { title: message.slice(0, 160), subtitle: "", culprit: null };
}
