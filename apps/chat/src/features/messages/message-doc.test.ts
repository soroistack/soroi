import { getSchema } from "@tiptap/core";
import { describe, expect, it } from "vitest";
import {
  bodyToDoc,
  docToBody,
  linkHref,
} from "~/features/messages/message-doc";
import { messageExtensions } from "~/features/messages/message-extensions";

const schema = getSchema(messageExtensions);

describe("message documents", () => {
  it.each([
    "**bold** _italic_ ~~gone~~ `code`",
    "**a _b_** _c_ un**believ**able",
    "**run `pnpm dev` now** <@11111111-1111-4111-8111-111111111111> :party_parrot:",
    "see **[the _new_ plan](https://soroi.dev/a_(b)?c=1)**, or https://soroi.dev.",
    "Plan:\n- one\n- **two**\n\n3. three\n4. four\n7. seven",
    "> quoted _text_\n>\n> more\nanswer",
    "before\n```ts\nconst x = 1;\n\n  y **z**\n```\nafter",
    "5 * 3 * 2, *note*, user_id and x**2 + y**2",
  ])("keeps %j as it is", (body) => {
    const doc = bodyToDoc(body);
    schema.nodeFromJSON(doc).check();
    expect(docToBody(doc)).toBe(body);
  });

  it("moves spaces out of marks and leaves out marks that have no markup", () => {
    const text = (value: string, ...marks: string[]) => ({
      type: "text",
      text: value,
      marks: marks.map((type) => ({ type })),
    });
    const line = (...content: object[]) =>
      docToBody({
        type: "doc",
        content: [{ type: "paragraph", content }],
      } as never);
    expect(line(text("a"), text(" b ", "bold"), text("c"))).toBe("a **b** c");
    expect(line(text("un"), text("do", "italic"))).toBe("undo");
    expect(line(text("a ", "bold"), text("b", "bold", "italic"))).toBe(
      "**a _b_**",
    );
  });

  it("drops links that are not web or mail addresses", () => {
    const link = (href: string) =>
      docToBody({
        type: "doc",
        content: [
          {
            type: "paragraph",
            content: [
              {
                type: "text",
                text: "x",
                marks: [{ type: "link", attrs: { href } }],
              },
            ],
          },
        ],
      });
    expect(link("javascript:alert(1)")).toBe("x");
    expect(link("https://soroi.dev/a)b")).toBe("[x](https://soroi.dev/a%29b)");
  });

  it("reads typed addresses and refuses other schemes", () => {
    expect(linkHref("soroi.dev")).toBe("https://soroi.dev/");
    expect(linkHref("mari@soroi.dev")).toBe("mailto:mari@soroi.dev");
    expect(linkHref("localhost:3205/a")).toBe("https://localhost:3205/a");
    expect(linkHref("javascript:alert(1)")).toBeNull();
    expect(linkHref("  ")).toBeNull();
  });

  it("gives no text for an empty list", () => {
    const paragraph = { type: "paragraph" };
    expect(
      docToBody({
        type: "doc",
        content: [
          {
            type: "bulletList",
            content: [{ type: "listItem", content: [paragraph] }],
          },
          paragraph,
        ],
      }),
    ).toBe("");
  });
});
