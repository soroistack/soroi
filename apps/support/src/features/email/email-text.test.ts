import { describe, expect, it } from "vitest";
import {
  htmlToText,
  inboxAddressParts,
  parseAddress,
  stripQuotedReply,
  subjectFrom,
} from "~/features/email/email-text";

describe("e-mail text", () => {
  it("reads names and addresses", () => {
    expect(parseAddress('"Mari Tamm" <Mari@Example.com>')).toEqual({
      name: "Mari Tamm",
      email: "mari@example.com",
    });
    expect(parseAddress("jaan@example.com")).toEqual({
      name: null,
      email: "jaan@example.com",
    });
  });

  it("splits inbox addresses into name and reply key", () => {
    const domain = "support.soroi.dev";
    expect(inboxAddressParts("acme@support.soroi.dev", domain)).toEqual({
      emailName: "acme",
      replyKey: null,
    });
    expect(
      inboxAddressParts("Acme <acme+ab12@Support.Soroi.dev>", domain),
    ).toEqual({ emailName: "acme", replyKey: "ab12" });
    expect(inboxAddressParts("acme@example.com", domain)).toBeNull();
  });

  it("keeps only the new part of a reply", () => {
    expect(
      stripQuotedReply(
        "Thanks, that works.\n\nOn Tue, 8 Dec 2026 at 10:00, Acme <a@b.c> wrote:\n> Try again.",
      ),
    ).toBe("Thanks, that works.");
    expect(
      stripQuotedReply(
        "Sobib!\n\nT, 8. dets 2026 kell 10:00 Acme <a@b.c> kirjutas:\n> Proovi uuesti.",
      ),
    ).toBe("Sobib!");
    expect(
      stripQuotedReply(
        "Yes.\n\nOn Tue, 8 Dec 2026 at 10:00, Some Long Name\n<someone@example.com> wrote:\n> Hi",
      ),
    ).toBe("Yes.");
    expect(stripQuotedReply("> only a quote")).toBe("> only a quote");
  });

  it("turns HTML into text without quoted mail", () => {
    expect(
      htmlToText(
        "<div>Hi &amp; hello<br>Line two</div><blockquote>old mail</blockquote><style>p{}</style>",
      ),
    ).toBe("Hi & hello\nLine two");
  });

  it("makes a subject from the first line", () => {
    expect(subjectFrom("  How do I export?\nMore text")).toBe(
      "How do I export?",
    );
    expect(subjectFrom("x".repeat(100))).toHaveLength(81);
    expect(subjectFrom(`${"word ".repeat(30)}end`)).toMatch(/word\.\.\.$/);
  });
});
