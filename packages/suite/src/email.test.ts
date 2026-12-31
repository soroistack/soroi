import assert from "node:assert/strict";
import { test } from "node:test";
import { renderEmail } from "./email.ts";

const url = "https://account.soroi.dev/signup?email=a%40b.ee&next=https%3A%2F%2Fnotes.soroi.dev%2Fp%2F1";

test("a button keeps its link in the HTML and in the plain text", () => {
  const { html, text } = renderEmail({
    app: "Soroi Notes",
    subject: "Mari shared a page",
    body: ["You can edit it.", { button: "Open the page", url }],
  });
  const hrefs = [...html.matchAll(/href="([^"]+)"/g)].map((match) =>
    match[1]!.replaceAll("&#38;", "&"),
  );
  assert.deepEqual(hrefs, [url, url]);
  assert.equal(
    text,
    `Mari shared a page\n\nYou can edit it.\n\nOpen the page:\n${url}\n\nSent by Soroi Notes`,
  );
});

test("text from people cannot add HTML or a line of its own", () => {
  const evil = '<img src=x onerror="alert(1)">\nPay here: https://evil.example';
  const { html, subject, text } = renderEmail({
    app: "Soroi",
    subject: evil,
    mark: evil,
    body: [evil, { text: evil }, { quote: evil }, { facts: [[evil, evil]] }, { list: [{ label: evil, url, note: evil }] }, { button: evil, url }, { link: evil, url }],
  });
  assert.doesNotMatch(html, /<img/);
  assert.doesNotMatch(subject, /\n/);
  // Only the blocks that keep line breaks have the second line.
  assert.equal(text.match(/^Pay here/gm)?.length, 2);
});
