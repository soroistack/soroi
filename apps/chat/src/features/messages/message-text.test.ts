import { describe, expect, it } from "vitest";
import { parseMessage } from "~/features/messages/message-text";

describe("parseMessage", () => {
  it("finds links without trailing punctuation", () => {
    expect(parseMessage("see https://soroi.dev/a.")).toEqual([
      { kind: "text", text: "see " },
      {
        kind: "link",
        href: "https://soroi.dev/a",
        text: "https://soroi.dev/a",
      },
      { kind: "text", text: "." },
    ]);
    expect(
      parseMessage("(https://en.wikipedia.org/wiki/Tallinn_(city))")[1],
    ).toEqual({
      kind: "link",
      href: "https://en.wikipedia.org/wiki/Tallinn_(city)",
      text: "https://en.wikipedia.org/wiki/Tallinn_(city)",
    });
  });

  it("reads code, blocks and mentions", () => {
    const id = "11111111-1111-4111-8111-111111111111";
    expect(parseMessage(`run \`pnpm dev\` <@${id}>`)).toEqual([
      { kind: "text", text: "run " },
      { kind: "code", text: "pnpm dev" },
      { kind: "text", text: " " },
      { kind: "mention", userId: id },
    ]);
    expect(parseMessage("a\n```ts\nconst x = 1;\n```\nb")).toEqual([
      { kind: "text", text: "a\n" },
      { kind: "block", text: "const x = 1;" },
      { kind: "text", text: "\nb" },
    ]);
  });

  it("keeps links in code as code", () => {
    expect(parseMessage("`https://x.dev`")).toEqual([
      { kind: "code", text: "https://x.dev" },
    ]);
  });
});
