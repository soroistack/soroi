import { expect, it } from "vitest";
import {
  changeTexts,
  mailFor,
  prepareMail,
} from "~/features/newsletters/server/mail-html";

const mail = (body: string) =>
  `<!doctype html><html><head><style>td{color:#123}</style></head><body><table><tr>${body}</tr><tr><td>Kask<br>{{postal_address}}<br><a href="{{unsubscribe_url}}">Unsubscribe</a></td></tr></table></body></html>`;

it("changes words and nothing else", () => {
  const html = prepareMail(
    mail(
      `<td style="padding:20px"><h1>New beans</h1>Loose words<p>A bag is <b>11.90&nbsp;€</b>.</p><a href="https://kask.test" style="color:red">Order</a></td>`,
    ),
  );
  const marks = [...html.matchAll(/<(\w+)[^>]*data-text="(\d+)"/g)].map(
    ([, name, mark]) => [name, mark],
  );
  expect(marks).toEqual([
    ["h1", "0"],
    ["span", "1"],
    ["p", "2"],
    ["a", "3"],
    ["td", "4"],
  ]);
  const changed = changeTexts(html, {
    2: "A bag is <b>12.50&nbsp;€</b> &amp; worth it.",
    3: "Order now",
  });
  expect(changed).toBe(
    html
      .replace(".</p>", " &amp; worth it.</p>")
      .replace("11.90", "12.50")
      .replace(">Order<", ">Order now<"),
  );
  expect(() =>
    changeTexts(html, { 0: "<img src=x onerror=alert(1)>" }),
  ).toThrow("Only the words");
  expect(() => changeTexts(html, { 4: "Kask {{postal_address}}" })).toThrow(
    "unsubscribe link",
  );
});

it("tells the agent everything that is wrong with a mail", () => {
  const problems = () =>
    prepareMail(
      `<body onload="go()"><script>go()</script><a href="java&#115;cript:go()">Hi {{first_name}}</a></body>`,
    );
  expect(problems).toThrow(/whole document/);
  expect(problems).toThrow(/Remove onload/);
  expect(problems).toThrow(/Remove <script>/);
  expect(problems).toThrow(/must start with https/);
  expect(problems).toThrow(/no \{\{first_name\}\}/);
  expect(problems).toThrow(/unsubscribe link/);
  expect(problems).toThrow(/postal_address/);
});

it("fills in the address, the link and the preview line", () => {
  const html = mailFor(prepareMail(mail("<td>Hello</td>")), {
    previewText: "Peach & jasmine",
    postalAddress: "Telliskivi 60a <Tallinn>",
    unsubscribeUrl: "https://newsletters.soroi.dev/u/1",
  });
  expect(html).toContain("Peach &amp; jasmine</div><table>");
  expect(html).toContain("Telliskivi 60a &lt;Tallinn&gt;");
  expect(html).toContain('href="https://newsletters.soroi.dev/u/1"');
  expect(html).not.toContain("data-text");
});
