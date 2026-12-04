import { describe, expect, it } from "vitest";
import { bodyProblem } from "~/features/documents/body-check";
import { markdownToDoc } from "~/features/documents/markdown";

describe("bodyProblem", () => {
  it("accepts what the Markdown converter makes", () => {
    const body = markdownToDoc(
      "# Offer\n\n| A | B |\n| - | - |\n| 1 |  |\n\n\\pagebreak\n\n![x](/files/a)",
    );
    expect(bodyProblem(body)).toBeNull();
    expect(bodyProblem({ type: "doc", content: [] })).toBeNull();
  });

  it("rejects empty text and unknown nodes", () => {
    const empty = {
      type: "doc",
      content: [{ type: "paragraph", content: [{ type: "text", text: "" }] }],
    };
    expect(bodyProblem(empty)).toMatch(/Empty text/);
    expect(
      bodyProblem({ type: "doc", content: [{ type: "pageLink" }] }),
    ).toMatch(/pageLink/);
  });
});
