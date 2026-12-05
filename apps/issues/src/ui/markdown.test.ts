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

  test("shows task list items as checkboxes", () => {
    const html = renderMarkdown("- [ ] Pick one\n- [x] Done one\n- plain");
    expect(html).toContain('<ul data-type="taskList">');
    expect(html).toContain(
      '<li data-type="taskItem" data-checked="false"><input type="checkbox" disabled>Pick one',
    );
    expect(html).toContain(
      'data-checked="true"><input type="checkbox" disabled checked>Done one',
    );
    expect(html).toContain("<li>plain</li>");
    expect(html).not.toContain("[ ]");
  });
});
