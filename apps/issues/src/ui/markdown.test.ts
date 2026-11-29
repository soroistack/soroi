import { describe, expect, test } from "vitest";
import { renderMarkdown } from "~/ui/markdown";

describe("renderMarkdown", () => {
  test("escapes raw HTML", () => {
    const html = renderMarkdown('<img src=x onerror="alert(1)">');
    expect(html).not.toContain("<img");
    expect(html).toContain("&lt;img");
  });

  test("opens links in a new tab", () => {
    expect(renderMarkdown("https://kaarel.dev")).toContain('target="_blank"');
  });

  test("refuses javascript links", () => {
    expect(renderMarkdown("[x](javascript:alert(1))")).not.toContain(
      'href="javascript',
    );
  });
});
