import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { applyChanges } from "~/features/translations/server/apply-changes";
import { publishDrafts } from "~/features/translations/server/publish-drafts";
import {
  exportTexts,
  getKeyDetail,
  getSheet,
  listChangeSets,
} from "~/features/translations/server/queries";
import { db, pool } from "~/platform/db";
import { resetDatabase, seedProject } from "~/platform/test-database";

let projectId = "";
let userId = "";

beforeEach(async () => {
  await resetDatabase();
  ({ projectId, userId } = await seedProject());
});

afterAll(() => pool.end());

function actor(source: "web" | "mcp" = "web") {
  return { userId, source };
}

describe("applyChanges", () => {
  it("creates keys with texts as one numbered change set", async () => {
    const result = await applyChanges(
      db,
      {
        projectId,
        actor: actor("mcp"),
        message: "Added checkout texts, task ABC-42",
        edits: [
          { type: "set", key: "checkout.pay", locale: "et", value: "Maksa" },
          { type: "set", key: "checkout.pay", locale: "en", value: "Pay" },
          { type: "set", key: "checkout.back", locale: "en", value: "Back" },
        ],
      },
      { createMissingKeys: true },
    );
    expect(result).toMatchObject({
      ok: true,
      changeSet: { number: 1 },
      summary: { keysCreated: 2, valuesChanged: 3 },
    });

    const sets = await listChangeSets(db, projectId, { limit: 10 });
    expect(sets[0]).toMatchObject({
      number: 1,
      message: "Added checkout texts, task ABC-42",
      source: "mcp",
      kinds: { key_created: 2, value: 3 },
    });
  });

  it("refuses unknown keys without createMissingKeys", async () => {
    const result = await applyChanges(db, {
      projectId,
      actor: actor(),
      message: "Fix typo",
      edits: [{ type: "set", key: "nope", locale: "et", value: "x" }],
    });
    expect(result).toEqual({ ok: false, reason: "unknown_key", key: "nope" });
  });

  it("refuses a key that would be a text and a group at once", async () => {
    await applyChanges(db, {
      projectId,
      actor: actor(),
      message: "Add key",
      edits: [{ type: "createKey", key: "checkout" }],
    });
    const result = await applyChanges(db, {
      projectId,
      actor: actor(),
      message: "Add nested key",
      edits: [{ type: "createKey", key: "checkout.pay" }],
    });
    expect(result).toMatchObject({
      ok: false,
      reason: "nesting_conflict",
      other: "checkout",
    });
  });

  it("skips unchanged texts and makes no change set", async () => {
    const edits = [
      { type: "set" as const, key: "title", locale: "et", value: "Pood" },
    ];
    await applyChanges(
      db,
      { projectId, actor: actor(), message: "Add title", edits },
      { createMissingKeys: true },
    );
    const again = await applyChanges(db, {
      projectId,
      actor: actor(),
      message: "Same again",
      edits,
    });
    expect(again).toMatchObject({ ok: true, changeSet: null });
  });

  it("keeps the history of a cell with messages", async () => {
    await applyChanges(
      db,
      {
        projectId,
        actor: actor(),
        message: "Add title",
        edits: [{ type: "set", key: "title", locale: "et", value: "Pood" }],
      },
      { createMissingKeys: true },
    );
    await applyChanges(db, {
      projectId,
      actor: actor(),
      message: "Shorter title, task ABC-7",
      edits: [{ type: "set", key: "title", locale: "et", value: "E-pood" }],
    });
    const detail = await getKeyDetail(db, projectId, "title");
    expect(
      detail?.history.map((row) => [
        row.kind,
        row.before,
        row.after,
        row.message,
      ]),
    ).toEqual([
      ["value", "Pood", "E-pood", "Shorter title, task ABC-7"],
      ["value", null, "Pood", "Add title"],
      ["key_created", null, null, "Add title"],
    ]);
    expect(detail?.history[0]?.authorName).toBe("Mari Maasikas");
  });

  it("deletes and re-creates a key in one batch", async () => {
    await applyChanges(
      db,
      {
        projectId,
        actor: actor(),
        message: "Add",
        edits: [{ type: "set", key: "a", locale: "et", value: "Üks" }],
      },
      { createMissingKeys: true },
    );
    const result = await applyChanges(db, {
      projectId,
      actor: actor(),
      message: "Start over",
      edits: [
        { type: "deleteKey", key: "a" },
        { type: "createKey", key: "a" },
        { type: "set", key: "a", locale: "et", value: "Kaks" },
      ],
    });
    expect(result.ok).toBe(true);
    const sheet = await getSheet(db, projectId, { limit: 10 });
    expect(sheet.rows.map((row) => [row.key, row.cells.et?.value])).toEqual([
      ["a", "Kaks"],
    ]);
  });
});

describe("drafts", () => {
  async function seedLive() {
    await applyChanges(
      db,
      {
        projectId,
        actor: actor(),
        message: "Add",
        edits: [
          { type: "set", key: "cta", locale: "et", value: "Osta" },
          { type: "set", key: "cta", locale: "en", value: "Buy" },
        ],
      },
      { createMissingKeys: true },
    );
  }

  it("keeps drafts out of the live export until published", async () => {
    await seedLive();
    await applyChanges(db, {
      projectId,
      actor: actor(),
      message: "New CTA for spring",
      edits: [
        {
          type: "set",
          key: "cta",
          locale: "en",
          value: "Buy now",
          draft: true,
          draftGroup: "Spring",
        },
        {
          type: "set",
          key: "cta",
          locale: "et",
          value: "Osta kohe",
          draft: true,
          draftGroup: "Autumn",
        },
      ],
    });

    const live = await exportTexts(db, projectId, { drafts: false });
    expect(live.keys[0]?.values).toEqual({ et: "Osta", en: "Buy" });
    const preview = await exportTexts(db, projectId, {
      drafts: true,
      group: "Spring",
    });
    expect(preview.keys[0]?.values).toEqual({ et: "Osta", en: "Buy now" });

    const published = await publishDrafts(db, {
      projectId,
      actor: actor(),
      group: "Spring",
    });
    expect(published.published).toBe(1);
    const after = await exportTexts(db, projectId, { drafts: false });
    expect(after.keys[0]?.values).toEqual({ et: "Osta", en: "Buy now" });

    const sheet = await getSheet(db, projectId, { limit: 10, drafts: true });
    expect(sheet.rows[0]?.cells.et?.draftValue).toBe("Osta kohe");
    expect(sheet.rows[0]?.cells.en?.draftValue).toBeNull();

    const sets = await listChangeSets(db, projectId, { limit: 1 });
    expect(sets[0]).toMatchObject({
      message: 'Published 1 draft from "Spring"',
      kinds: { draft_published: 1 },
    });
  });

  it("drops a draft that equals the live text", async () => {
    await seedLive();
    await applyChanges(db, {
      projectId,
      actor: actor(),
      message: "Draft",
      edits: [
        {
          type: "set",
          key: "cta",
          locale: "en",
          value: "Buy now",
          draft: true,
        },
      ],
    });
    await applyChanges(db, {
      projectId,
      actor: actor(),
      message: "Back to live",
      edits: [
        { type: "set", key: "cta", locale: "en", value: "Buy", draft: true },
      ],
    });
    const sheet = await getSheet(db, projectId, { limit: 10 });
    expect(sheet.rows[0]?.cells.en).toMatchObject({
      value: "Buy",
      draftValue: null,
    });
  });
});

describe("stale texts", () => {
  async function save(
    edits: Parameters<typeof applyChanges>[1]["edits"],
    message = "Texts",
  ) {
    const result = await applyChanges(
      db,
      { projectId, actor: actor(), message, edits },
      { createMissingKeys: true },
    );
    if (!result.ok) throw new Error(JSON.stringify(result));
  }

  async function staleOf(key: string) {
    return (await getKeyDetail(db, projectId, key))?.stale;
  }

  it("flags the other languages when a text is replaced on its own", async () => {
    await save([
      { type: "set", key: "pay", locale: "et", value: "Maksa" },
      { type: "set", key: "pay", locale: "en", value: "Pay" },
    ]);
    expect(await staleOf("pay")).toEqual({});
    await save([{ type: "set", key: "pay", locale: "ru", value: "Оплатить" }]);
    expect(await staleOf("pay")).toEqual({});

    await save([{ type: "set", key: "pay", locale: "en", value: "Pay now" }]);
    expect(await staleOf("pay")).toEqual({ et: ["en"], ru: ["en"] });
    const sheet = await getSheet(db, projectId, { stale: true, limit: 10 });
    expect(sheet.rows.map((row) => row.key)).toEqual(["pay"]);
    expect(sheet.rows[0]?.stale).toEqual({ et: ["en"], ru: ["en"] });
  });

  it("keeps texts saved in one change set in sync", async () => {
    await save([
      { type: "set", key: "pay", locale: "et", value: "Maksa" },
      { type: "set", key: "pay", locale: "en", value: "Pay" },
    ]);
    await save([
      { type: "set", key: "pay", locale: "et", value: "Maksa kohe" },
      { type: "set", key: "pay", locale: "en", value: "Pay now" },
    ]);
    expect(await staleOf("pay")).toEqual({});
  });

  it("clears the flag when a person confirms or updates the text", async () => {
    await save([
      { type: "set", key: "pay", locale: "et", value: "Maksa" },
      { type: "set", key: "pay", locale: "en", value: "Pay" },
      { type: "set", key: "pay", locale: "ru", value: "Оплатить" },
    ]);
    await save([{ type: "set", key: "pay", locale: "en", value: "Pay now" }]);
    await save(
      [{ type: "confirm", key: "pay", locale: "et" }],
      "Checked et against en",
    );
    expect(await staleOf("pay")).toEqual({ ru: ["en"] });
    // Catching up the stale Russian text does not make the others stale.
    await save([
      { type: "set", key: "pay", locale: "ru", value: "Оплатить сейчас" },
    ]);
    expect(await staleOf("pay")).toEqual({});

    const detail = await getKeyDetail(db, projectId, "pay");
    expect(detail?.history.map((row) => row.kind)).toContain("confirmed");
    expect(
      await getSheet(db, projectId, { stale: true, limit: 10 }),
    ).toMatchObject({ matching: 0 });
  });
});
