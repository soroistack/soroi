import { describe, expect, it } from "vitest";

import { staleAfterSave } from "./sync-state";

const values = { et: "Maksa", en: "Pay", ru: "Оплатить" };

describe("staleAfterSave", () => {
  it("marks the other languages when one text is replaced", () => {
    expect(staleAfterSave({ values }, { en: "Pay now" })).toEqual({
      et: ["en"],
      ru: ["en"],
    });
  });

  it("keeps languages saved together in sync", () => {
    expect(
      staleAfterSave(
        { values, stale: { et: ["ru"] } },
        { en: "Pay now", et: "Maksa kohe" },
      ),
    ).toEqual({ ru: ["en"] });
  });

  it("does not mark others when a stale text catches up", () => {
    expect(
      staleAfterSave(
        { values, stale: { et: ["en"], ru: ["en"] } },
        { et: "Maksa kohe", ru: "Оплатить сейчас" },
      ),
    ).toEqual({});
  });

  it("does not mark others when an empty text is filled", () => {
    expect(staleAfterSave({ values: { et: "Maksa" } }, { en: "Pay" })).toEqual(
      {},
    );
  });
});
