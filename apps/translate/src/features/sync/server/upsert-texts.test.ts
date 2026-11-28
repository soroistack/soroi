import type { UpsertKey } from "~/features/sync/sync-format";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { planUpsert, upsertTexts } from "~/features/sync/server/upsert-texts";
import { applyChanges } from "~/features/translations/server/apply-changes";
import { db, pool } from "~/platform/db";
import { resetDatabase, seedProject } from "~/platform/test-database";

let projectId = "";
let userId = "";

beforeEach(async () => {
  await resetDatabase();
  ({ projectId, userId } = await seedProject());
  await applyChanges(
    db,
    {
      projectId,
      actor: { userId, source: "web" },
      message: "First texts",
      edits: [
        { type: "set", key: "checkout.pay", locale: "et", value: "Maksa" },
        { type: "set", key: "checkout.pay", locale: "en", value: "Pay" },
      ],
    },
    { createMissingKeys: true },
  );
});

afterAll(() => pool.end());

const fileKeys: UpsertKey[] = [
  {
    key: "checkout.pay",
    values: { et: "Maksa", en: "Pay now", ru: "Оплатить" },
  },
  { key: "checkout.back", values: { et: "Tagasi", en: "" } },
];

describe("planUpsert", () => {
  it("counts new keys, filled texts and conflicts without writing", async () => {
    const plan = await planUpsert(db, {
      projectId,
      keys: fileKeys,
      overwrite: false,
    });
    expect(plan).toMatchObject({
      keysCreated: 1,
      textsFilled: 2,
      textsReplaced: 0,
      conflicts: [
        { key: "checkout.pay", locale: "en", local: "Pay now", remote: "Pay" },
      ],
    });
    const again = await planUpsert(db, {
      projectId,
      keys: fileKeys,
      overwrite: false,
    });
    expect(again.keysCreated).toBe(1);
  });

  it("replaces differing texts only with overwrite", async () => {
    const plan = await planUpsert(db, {
      projectId,
      keys: fileKeys,
      overwrite: true,
    });
    expect(plan).toMatchObject({
      textsFilled: 2,
      textsReplaced: 1,
      conflicts: [],
    });
  });
});

describe("upsertTexts", () => {
  it("writes the plan as one change set", async () => {
    const result = await upsertTexts(db, {
      projectId,
      actor: { userId, source: "web" },
      message: "Imported et.json, en.json",
      keys: fileKeys,
      overwrite: false,
    });
    expect(result).toMatchObject({
      ok: true,
      response: {
        changeNumber: 2,
        keysCreated: 1,
        valuesChanged: 2,
        conflicts: [{ key: "checkout.pay", locale: "en" }],
      },
    });
  });

  it("makes no change set when the files hold nothing new", async () => {
    const result = await upsertTexts(db, {
      projectId,
      actor: { userId, source: "web" },
      message: "Nothing new",
      keys: [{ key: "checkout.pay", values: { et: "Maksa" } }],
      overwrite: false,
    });
    expect(result).toMatchObject({
      ok: true,
      response: { changeNumber: null },
    });
  });
});
