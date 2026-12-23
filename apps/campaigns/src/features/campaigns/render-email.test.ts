import { expect, test } from "vitest";
import { renderEmail } from "~/features/campaigns/render-email";

const sender = {
  fromName: "Kask & Tamm Coffee",
  postalAddress: "Telliskivi 60a, Tallinn",
  accent: "#1f6f54",
};

test("nothing a person types becomes HTML, and bad links are left out", () => {
  const { html, text } = renderEmail(
    {
      subject: "Hi",
      previewText: "",
      parts: [
        {
          id: "a",
          kind: "text",
          text: '<script>x</script> **new** [shop](https://example.com/?a=1&b="2") [bad](javascript:alert(1))',
        },
        { id: "b", kind: "button", label: "Go", url: "javascript:alert(1)" },
      ],
    },
    sender,
    "https://campaigns.example.com/u/1",
  );
  expect(html).not.toContain("<script>");
  expect(html).not.toContain("javascript:");
  expect(html).toContain("<strong>new</strong>");
  expect(html).toContain("Kask &amp; Tamm Coffee");
  expect(html).toContain('href="https://campaigns.example.com/u/1"');
  expect(text).toContain("Unsubscribe: https://campaigns.example.com/u/1");
});
