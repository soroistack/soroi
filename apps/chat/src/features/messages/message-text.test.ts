import { describe, expect, it } from "vitest";
import {
  messagePlainText,
  parseMessage,
} from "~/features/messages/message-text";

const line = (body: string) => {
  const [block, ...rest] = parseMessage(body);
  expect(rest).toEqual([]);
  expect(block?.kind).toBe("line");
  return block?.kind === "line" ? block.children : [];
};
const text = (value: string) => ({ kind: "text", text: value });
const link = (href: string, label = href) => ({
  kind: "link",
  href,
  children: [text(label)],
});

describe("parseMessage", () => {
  it("finds links without trailing punctuation", () => {
    expect(line("see https://soroi.dev/a.")).toEqual([
      text("see "),
      link("https://soroi.dev/a"),
      text("."),
    ]);
    expect(line("(https://en.wikipedia.org/wiki/Tallinn_(city))")[1]).toEqual(
      link("https://en.wikipedia.org/wiki/Tallinn_(city)"),
    );
    expect(line("**https://soroi.dev**")).toEqual([
      { kind: "bold", children: [link("https://soroi.dev")] },
    ]);
  });

  it("reads code, blocks and mentions", () => {
    const id = "11111111-1111-4111-8111-111111111111";
    expect(line(`run \`pnpm dev\` <@${id}>`)).toEqual([
      text("run "),
      { kind: "code", text: "pnpm dev" },
      text(" "),
      { kind: "mention", userId: id },
    ]);
    expect(parseMessage("a\n```ts\nconst x = 1;\n```\nb")).toEqual([
      { kind: "line", children: [text("a")] },
      { kind: "block", text: "const x = 1;", language: "ts" },
      { kind: "line", children: [text("b")] },
    ]);
    expect(line("`https://x.dev **a**`")).toEqual([
      { kind: "code", text: "https://x.dev **a**" },
    ]);
  });

  it("nests marks around links, mentions and emojis", () => {
    expect(line("**go _:party:_ [here](https://soroi.dev)**")).toEqual([
      {
        kind: "bold",
        children: [
          text("go "),
          { kind: "italic", children: [{ kind: "emoji", name: "party" }] },
          text(" "),
          link("https://soroi.dev", "here"),
        ],
      },
    ]);
  });

  it.each([
    "5 * 3 * 2 and *note*",
    "user_id, _id and __init__",
    "x**2 + y**2, **kwargs",
    "** not bold ** ~~~ **open",
    "[x](javascript:alert(1)) [y](data:text/html,1) [z](/etc)",
    '<img src=x onerror="alert(1)">',
    ">_< -5 2026. aasta",
  ])("keeps %j as plain text", (body) => {
    expect(line(body)).toEqual([text(body)]);
  });

  it("reads quotes and lists and keeps typed numbers", () => {
    expect(parseMessage("> a\n> b\n- c\n1. d\n2. e\n5. f")).toEqual([
      { kind: "quote", lines: [[text("a")], [text("b")]] },
      { kind: "list", start: null, items: [[text("c")]] },
      { kind: "list", start: 1, items: [[text("d")], [text("e")]] },
      { kind: "list", start: 5, items: [[text("f")]] },
    ]);
  });

  it("stays flat and quick on hostile input", () => {
    const started = performance.now();
    for (const part of ["_(**(~~(", "[", "`", "[a](https://(", "*", "- > "])
      parseMessage(part.repeat(8000 / part.length));
    expect(performance.now() - started).toBeLessThan(1000);
  });
});

describe("messagePlainText", () => {
  it("drops the markup", () => {
    expect(
      messagePlainText(
        "**Hi** <@11111111-1111-4111-8111-111111111111>\n- [plan](https://soroi.dev)\n> ~~old~~",
        () => "Mari",
      ),
    ).toBe("Hi @Mari\n- plan\nold");
  });
});
