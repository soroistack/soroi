import { describe, expect, it } from "vitest";
import { detectLocale } from "~/features/sync/import-files";

describe("detectLocale", () => {
  const locales = ["et", "en", "ru"];

  it("reads the language from the file name or folder", () => {
    expect(detectLocale("et.json", locales)).toBe("et");
    expect(detectLocale("en-US.json", locales)).toBe("en");
    expect(detectLocale("messages_ru.json", locales)).toBe("ru");
    expect(detectLocale("locales/et/common.json", locales)).toBe("et");
  });

  it("returns nothing for an unknown name", () => {
    expect(detectLocale("fi.json", locales)).toBe("");
    expect(detectLocale("strings.json", locales)).toBe("");
  });
});
