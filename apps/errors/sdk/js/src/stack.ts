export type Frame = {
  file: string;
  function?: string;
  line?: number;
  column?: number;
  inApp: boolean;
  context?: { pre: string[]; line: string; post: string[] };
};

// V8 (Chrome, Node, Bun, Deno): "    at fn (file:1:2)" or "    at file:1:2".
const V8 = /^\s*at (?:(.+?) \()?(.+?):(\d+):(\d+)\)?\s*$/;
// Firefox and Safari: "fn@file:1:2".
const GECKO = /^\s*(.*?)@(.+?):(\d+):(\d+)\s*$/;

// Returns frames newest call first, as the Hibi protocol wants them.
export function parseStack(
  stack: string | undefined,
  isInApp: (file: string) => boolean,
): Frame[] {
  const frames: Frame[] = [];
  for (const raw of (stack ?? "").split("\n")) {
    const found = V8.exec(raw) ?? GECKO.exec(raw);
    if (!found) continue;
    const file = found[2] ?? "<unknown>";
    if (file === "native" || file.startsWith("<anonymous>")) continue;
    frames.push({
      file,
      function: found[1] || undefined,
      line: Number(found[3]),
      column: Number(found[4]),
      inApp: isInApp(file),
    });
  }
  return frames.slice(0, 50);
}

export function contextFromLines(
  lines: string[],
  line: number,
  size = 5,
): Frame["context"] {
  const index = line - 1;
  const current = lines[index];
  // A minified bundle has one huge line. It tells nothing, so it is left out.
  if (current === undefined || current.length > 500) return undefined;
  const clip = (text: string) => text.slice(0, 300);
  return {
    pre: lines.slice(Math.max(0, index - size), index).map(clip),
    line: clip(current),
    post: lines.slice(index + 1, index + 1 + size).map(clip),
  };
}
