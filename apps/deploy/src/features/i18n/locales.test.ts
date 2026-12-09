import fs from "node:fs";
import path from "node:path";
import { UI_TEXT } from "@soroi/ui";
import { describe, expect, it } from "vitest";
import { LOCALES, SOURCE_LOCALE } from "~/features/i18n/locales";
import { messageShape } from "~/features/i18n/message-format";
import { flattenMessages } from "~/features/i18n/messages";

const LOCALES_DIR = path.join(__dirname, "../../locales");

function read(code: string) {
  const file = path.join(LOCALES_DIR, `${code}.json`);
  if (!fs.existsSync(file)) return null;
  return flattenMessages(
    JSON.parse(fs.readFileSync(file, "utf8")) as Parameters<
      typeof flattenMessages
    >[0],
  );
}

const english = read(SOURCE_LOCALE);
if (!english) throw new Error("src/locales/en.json is missing");
const englishKeys = [...english.keys()].sort();

const sorted = (values: Iterable<string>) => [...values].sort();

// A plural that names categories ("one", "few") must cover every category of the language.
// One that only names exact numbers ("=1") needs just "other".
function missingPluralForms(code: string, source: string, translated: string) {
  const categories = new Intl.PluralRules(code).resolvedOptions()
    .pluralCategories;
  const englishPlurals = messageShape(source).plurals;
  const problems: string[] = [];
  for (const plural of messageShape(translated).plurals) {
    const options = new Set(plural.options);
    if (!options.has("other")) problems.push(`${plural.name}: other`);
    const origin = englishPlurals.find((entry) => entry.name === plural.name);
    const usesCategories = origin?.options.some(
      (option) => !option.startsWith("=") && option !== "other",
    );
    if (!usesCategories) continue;
    for (const category of categories) {
      if (!options.has(category)) problems.push(`${plural.name}: ${category}`);
    }
  }
  return problems;
}

describe.each(LOCALES.filter((locale) => locale.code !== SOURCE_LOCALE))(
  "locale $code",
  ({ code }) => {
    const messages = read(code);

    it("has a file", () => {
      expect(messages, `src/locales/${code}.json`).not.toBeNull();
    });

    it("has exactly the English keys", () => {
      const keys = sorted(messages?.keys() ?? []);
      const missing = englishKeys.filter((key) => !messages?.has(key));
      const extra = keys.filter((key) => !english.has(key));
      expect({ missing, extra }).toEqual({ missing: [], extra: [] });
    });

    it("keeps every placeholder, tag and plural form", () => {
      const problems: string[] = [];
      for (const [key, source] of english) {
        const translated = messages?.get(key);
        if (translated === undefined) continue;
        let shape;
        try {
          shape = messageShape(translated);
        } catch (error) {
          problems.push(`${key}: ${String(error)}`);
          continue;
        }
        const origin = messageShape(source);
        if (sorted(shape.args).join() !== sorted(origin.args).join())
          problems.push(
            `${key}: placeholders ${sorted(shape.args).join()} ≠ ${sorted(origin.args).join()}`,
          );
        if (sorted(shape.tags).join() !== sorted(origin.tags).join())
          problems.push(`${key}: tags ${sorted(shape.tags).join()}`);
        for (const missing of missingPluralForms(code, source, translated))
          problems.push(`${key}: plural ${missing}`);
      }
      expect(problems).toEqual([]);
    });
  },
);

describe("source", () => {
  it("has no key with its English text still in the code", () => {
    const leftovers: string[] = [];
    const walk = (dir: string) => {
      for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        const file = path.join(dir, entry.name);
        if (entry.isDirectory()) walk(file);
        else if (/\.tsx?$/.test(entry.name) && !entry.name.endsWith(".test.ts"))
          for (const match of fs
            .readFileSync(file, "utf8")
            .matchAll(/"([a-z][A-Za-z0-9]*(?:\.[A-Za-z0-9_]+)+)\|/g))
            leftovers.push(`${path.relative(LOCALES_DIR, file)}: ${match[1]}`);
      }
    };
    walk(path.join(LOCALES_DIR, ".."));
    expect(leftovers).toEqual([]);
  });

  it("has the shared shell words from @soroi/ui", () => {
    const suite = Object.fromEntries(
      [...english]
        .filter(([key]) => key.startsWith("suite."))
        .map(([key, value]) => [key.slice("suite.".length), value]),
    );
    expect(suite).toEqual(UI_TEXT);
  });

  it("parses every English message", () => {
    const broken = englishKeys.filter((key) => {
      try {
        messageShape(english.get(key) ?? "");
        return false;
      } catch {
        return true;
      }
    });
    expect(broken).toEqual([]);
  });
});
