import { describe, expect, it } from "vitest";
import { renderMarkdown } from "~/features/markdown/render";

describe("renderMarkdown", () => {
  it("prints raw HTML as text", () => {
    expect(renderMarkdown("<script>alert(1)</script>")).not.toContain(
      "<script>",
    );
  });

  it("drops javascript links", () => {
    const html = renderMarkdown("[click](javascript:alert(1))");
    expect(html).not.toContain("href");
    expect(html).toContain("click");
  });

  it("keeps https links and headings", () => {
    const html = renderMarkdown("## Cause\n[log](https://example.com)");
    expect(html).toContain("<h2>Cause</h2>");
    expect(html).toContain('href="https://example.com"');
  });
});
