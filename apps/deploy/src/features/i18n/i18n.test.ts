import { describe, expect, it } from "vitest";
import { createFormat } from "~/features/i18n/format";
import {
  localeFromAcceptLanguage,
  resolveLocale,
} from "~/features/i18n/locales";
import { translateMessage } from "~/features/i18n/message-catalog";
import { formatMessage } from "~/features/i18n/message-format";
import { registerMessages } from "~/features/i18n/messages";
import { createTranslator } from "~/features/i18n/translator";

describe("formatMessage", () => {
  it("fills placeholders", () => {
    expect(formatMessage("Hello {name}", "en", { name: "Mari" })).toBe(
      "Hello Mari",
    );
  });

  it("picks the plural form of the language", () => {
    const source =
      "{count, plural, one {# server} few {# servery} many {# serveru} other {# serverů}}";
    expect(formatMessage(source, "cs", { count: 1 })).toBe("1 server");
    expect(formatMessage(source, "cs", { count: 3 })).toBe("3 servery");
    expect(formatMessage(source, "cs", { count: 5 })).toBe("5 serverů");
  });

  it("prefers an exact number", () => {
    const source = "{count, plural, =0 {none} one {# app} other {# apps}}";
    expect(formatMessage(source, "en", { count: 0 })).toBe("none");
    expect(formatMessage(source, "en", { count: 2 })).toBe("2 apps");
  });

  it("picks a select branch", () => {
    const source = "{kind, select, app {an app} other {a server}}";
    expect(formatMessage(source, "en", { kind: "app" })).toBe("an app");
    expect(formatMessage(source, "en", { kind: "volume" })).toBe("a server");
  });
});

describe("resolveLocale", () => {
  it("takes the cookie first", () => {
    expect(
      resolveLocale({ cookie: "soroi-locale=et", acceptLanguage: "de-DE" }),
    ).toBe("et");
  });

  it("falls back to the browser language", () => {
    expect(localeFromAcceptLanguage("fr-CH, fr;q=0.9, en;q=0.8")).toBe("fr");
    expect(localeFromAcceptLanguage("no;q=0.9, en;q=0.5")).toBe("nb");
    expect(
      resolveLocale({ cookie: "soroi-locale=xx", acceptLanguage: "lt" }),
    ).toBe("lt");
  });

  it("uses English for languages Soroi Deploy does not have", () => {
    expect(resolveLocale({ cookie: null, acceptLanguage: "ja, zh" })).toBe(
      "en",
    );
  });
});

describe("translateMessage", () => {
  it("translates a known server message with its values", () => {
    registerMessages("et", {
      errors: {
        apps: { deploymentIsAlreadyLive: "Deploy #{number} on juba töös." },
        common: {
          somethingWentWrongTryAgain: "Midagi läks valesti. Proovi uuesti.",
        },
      },
    });
    expect(translateMessage("et", "Something went wrong. Try again.")).toBe(
      "Midagi läks valesti. Proovi uuesti.",
    );
    expect(translateMessage("et", "Deployment #12 is already live.")).toBe(
      "Deploy #12 on juba töös.",
    );
  });

  it("leaves English and unknown messages as they are", () => {
    expect(translateMessage("en", "Anything at all.")).toBe("Anything at all.");
    expect(translateMessage("et", "A message nobody knows.")).toBe(
      "A message nobody knows.",
    );
  });
});

describe("createTranslator", () => {
  it("falls back to English for a missing key", () => {
    const t = createTranslator("et");
    expect(t.source("common.confirm")).toBeTruthy();
  });
});

describe("createFormat", () => {
  it("formats money, dates and numbers for the language", () => {
    expect(createFormat("en").money(123456)).toBe("€1,234.56");
    expect(createFormat("de").money(123456).replace(/\s/g, " ")).toBe(
      "1.234,56 €",
    );
    expect(createFormat("en").date(new Date("2026-11-20T23:30:00Z"))).toBe(
      "20 Nov 2026",
    );
    expect(createFormat("et").number(1234.5)).toBe("1234,5");
  });
});
