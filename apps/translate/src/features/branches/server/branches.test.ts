import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { mergeItemId } from "~/features/branches/branches";
import { applyBranchChanges } from "~/features/branches/server/apply-branch-changes";
import {
  createBranch,
  deleteBranch,
  listBranches,
  loadBranchOverlay,
  mergeBranch,
  planMerge,
} from "~/features/branches/server/service";
import { upsertTexts } from "~/features/sync/server/upsert-texts";
import { applyChanges } from "~/features/translations/server/apply-changes";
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
  await applyChanges(
    db,
    {
      projectId,
      actor: actor(),
      message: "Main texts",
      edits: [
        { type: "set", key: "cta", locale: "et", value: "Osta" },
        { type: "set", key: "cta", locale: "en", value: "Buy" },
        { type: "set", key: "cart", locale: "en", value: "Cart" },
      ],
    },
    { createMissingKeys: true },
  );
  await createBranch(db, { projectId, name: "spring", userId });
});

afterAll(() => pool.end());

function actor() {
  return { userId, source: "web" as const };
}

async function onBranch(
  edits: Parameters<typeof applyBranchChanges>[1]["edits"],
  branch = "spring",
) {
  const result = await applyBranchChanges(db, {
    projectId,
    branch,
    actor: actor(),
    message: "Spring texts",
    edits,
  });
  if (!result.ok) throw new Error(JSON.stringify(result));
  return result;
}

async function exported(branch?: string) {
  const overlay = branch
    ? await loadBranchOverlay(db, projectId, branch)
    : null;
  const texts = await exportTexts(db, projectId, overlay);
  return Object.fromEntries(texts.keys.map((key) => [key.key, key.values]));
}

describe("branch writes", () => {
  it("keeps branch texts and keys off main", async () => {
    const result = await onBranch([
      { type: "set", key: "cta", locale: "en", value: "Buy now" },
      { type: "createKey", key: "gift", description: "Gift wrap box" },
      { type: "set", key: "gift", locale: "en", value: "Gift wrap" },
    ]);
    expect(result).toMatchObject({
      changeSet: { number: 2 },
      summary: { keysCreated: 1, valuesChanged: 2 },
    });

    expect(await exported()).toEqual({
      cart: { en: "Cart" },
      cta: { et: "Osta", en: "Buy" },
    });
    expect(await exported("spring")).toEqual({
      cart: { en: "Cart" },
      cta: { et: "Osta", en: "Buy now" },
      gift: { en: "Gift wrap" },
    });

    const overlay = await loadBranchOverlay(db, projectId, "spring");
    const sheet = await getSheet(
      db,
      projectId,
      { limit: 10, changed: true },
      overlay,
    );
    expect(sheet.rows.map((row) => [row.key, row.isNew])).toEqual([
      ["cta", false],
      ["gift", true],
    ]);
    expect(sheet.rows[0]?.cells.en).toEqual({
      value: "Buy now",
      changed: true,
      mainValue: "Buy",
    });

    const sets = await listChangeSets(db, projectId, {
      limit: 5,
      branch: "spring",
    });
    expect(sets.map((set) => set.branch)).toEqual(["spring"]);
    expect(
      await listChangeSets(db, projectId, { limit: 5, branch: null }),
    ).toHaveLength(1);
  });

  it("drops the branch's change when the text goes back to main's", async () => {
    await onBranch([
      { type: "set", key: "cta", locale: "en", value: "Buy now" },
    ]);
    await onBranch([{ type: "set", key: "cta", locale: "en", value: "Buy" }]);
    expect((await loadBranchOverlay(db, projectId, "spring"))?.texts.size).toBe(
      0,
    );

    await onBranch([
      { type: "set", key: "cta", locale: "et", value: "Osta kohe" },
    ]);
    await onBranch([{ type: "revert", key: "cta", locale: "et" }]);
    expect((await loadBranchOverlay(db, projectId, "spring"))?.texts.size).toBe(
      0,
    );
    const detail = await getKeyDetail(db, projectId, "cta");
    expect(detail?.history.map((row) => [row.kind, row.branch])).toContainEqual(
      ["reverted", "spring"],
    );
  });

  it("refuses main's keys for deletes and merged branches for writes", async () => {
    const deleted = await applyBranchChanges(db, {
      projectId,
      branch: "spring",
      actor: actor(),
      message: "Drop cta",
      edits: [{ type: "deleteKey", key: "cta" }],
    });
    expect(deleted).toMatchObject({ ok: false, reason: "invalid" });

    await mergeBranch(db, {
      projectId,
      source: "spring",
      target: null,
      actor: actor(),
    });
    const late = await applyBranchChanges(db, {
      projectId,
      branch: "spring",
      actor: actor(),
      message: "Late",
      edits: [{ type: "set", key: "cta", locale: "en", value: "Late" }],
    });
    expect(late).toMatchObject({ ok: false, reason: "merged" });
  });

  it("sends `translate push --branch` texts to the branch", async () => {
    const result = await upsertTexts(db, {
      projectId,
      actor: actor(),
      message: "Push from the feature branch",
      overwrite: false,
      branch: "spring",
      keys: [
        { key: "gift", values: { en: "Gift wrap" } },
        { key: "cta", values: { en: "Buy now" } },
      ],
    });
    expect(result).toMatchObject({
      ok: true,
      response: {
        keysCreated: 1,
        valuesChanged: 1,
        conflicts: [{ key: "cta" }],
      },
    });
    expect((await exported("spring")).gift).toEqual({ en: "Gift wrap" });
    expect((await exported()).gift).toBeUndefined();
  });
});

describe("merge", () => {
  it("writes the branch into main as one change set", async () => {
    await onBranch([
      { type: "set", key: "cta", locale: "en", value: "Buy now" },
      { type: "createKey", key: "gift", description: "Gift wrap box" },
      { type: "set", key: "gift", locale: "en", value: "Gift wrap" },
    ]);
    const result = await mergeBranch(db, {
      projectId,
      source: "spring",
      target: null,
      actor: actor(),
    });
    expect(result).toEqual({
      ok: true,
      changeNumber: 3,
      texts: 2,
      keys: 1,
      closed: true,
    });
    expect(await exported()).toEqual({
      cart: { en: "Cart" },
      cta: { et: "Osta", en: "Buy now" },
      gift: { en: "Gift wrap" },
    });
    const [merge] = await listChangeSets(db, projectId, { limit: 1 });
    expect(merge).toMatchObject({
      message: "Merged spring into main",
      mergedBranch: "spring",
      branch: null,
    });
    const [summary] = await listBranches(db, projectId);
    expect(summary).toMatchObject({ name: "spring", mergeChangeNumber: 3 });
  });

  it("stops on a conflict until each one has a side", async () => {
    await onBranch([
      { type: "set", key: "cta", locale: "en", value: "Buy now" },
      { type: "set", key: "cart", locale: "en", value: "Your bag" },
    ]);
    await applyChanges(db, {
      projectId,
      actor: actor(),
      message: "Main moved on",
      edits: [{ type: "set", key: "cart", locale: "en", value: "Basket" }],
    });

    const plan = await planMerge(db, projectId, "spring", null);
    if (!plan.ok) throw new Error(plan.message);
    expect(plan.items.map((item) => [item.key, item.status])).toEqual([
      ["cart", "conflict"],
      ["cta", "clean"],
    ]);
    expect((await listBranches(db, projectId))[0]?.conflicts).toBe(1);

    const stopped = await mergeBranch(db, {
      projectId,
      source: "spring",
      target: null,
      actor: actor(),
    });
    expect(stopped).toMatchObject({ ok: false, conflicts: [{ key: "cart" }] });
    expect((await exported()).cta).toEqual({ et: "Osta", en: "Buy" });

    const merged = await mergeBranch(db, {
      projectId,
      source: "spring",
      target: null,
      actor: actor(),
      message: "Spring release",
      choices: { [mergeItemId("cart", "en")]: "target" },
    });
    expect(merged).toMatchObject({ ok: true, texts: 1 });
    expect(await exported()).toMatchObject({
      cart: { en: "Basket" },
      cta: { en: "Buy now" },
    });
  });

  it("marks texts of a key deleted on main", async () => {
    await onBranch([
      { type: "set", key: "cart", locale: "en", value: "Your bag" },
    ]);
    await applyChanges(db, {
      projectId,
      actor: actor(),
      message: "Cart is gone",
      edits: [{ type: "deleteKey", key: "cart" }],
    });
    const plan = await planMerge(db, projectId, "spring", null);
    if (!plan.ok) throw new Error(plan.message);
    expect(plan.items[0]).toMatchObject({ key: "cart", status: "deleted" });

    await mergeBranch(db, {
      projectId,
      source: "spring",
      target: null,
      actor: actor(),
      choices: { [mergeItemId("cart", "en")]: "source" },
    });
    expect((await exported()).cart).toEqual({ en: "Your bag" });
  });

  it("deletes a branch without touching main", async () => {
    await onBranch([
      { type: "set", key: "cta", locale: "en", value: "Buy now" },
    ]);
    expect(await deleteBranch(db, projectId, "spring")).toBe(true);
    expect((await exported()).cta).toEqual({ et: "Osta", en: "Buy" });
    expect(await loadBranchOverlay(db, projectId, "spring")).toBeNull();
    // The branch's change set stays in the history.
    expect(await listChangeSets(db, projectId, { limit: 5 })).toHaveLength(2);
  });
});

describe("branches of branches", () => {
  async function merge(
    source: string | null,
    target: string | null,
    choices?: Record<string, "source" | "target">,
  ) {
    return mergeBranch(db, {
      projectId,
      source,
      target,
      actor: actor(),
      choices,
    });
  }

  async function plan(source: string | null, target: string | null) {
    const result = await planMerge(db, projectId, source, target);
    if (!result.ok) throw new Error(result.message);
    return result.items.map((item) => [item.key, item.locale, item.status]);
  }

  it("starts a branch with its parent's changes", async () => {
    await onBranch([
      { type: "set", key: "cta", locale: "en", value: "Buy now" },
      { type: "createKey", key: "gift", description: "Gift wrap box" },
      { type: "set", key: "gift", locale: "en", value: "Gift wrap" },
    ]);
    const created = await createBranch(db, {
      projectId,
      name: "spring/banner",
      userId,
      from: "spring",
    });
    expect(created.ok).toBe(true);
    expect(await exported("spring/banner")).toEqual(await exported("spring"));
    // Nothing to merge back yet: the child has only what the parent has.
    expect(await plan("spring/banner", "spring")).toEqual([
      ["cta", "en", "same"],
      ["gift", "en", "same"],
    ]);
    const [child] = (await listBranches(db, projectId)).filter(
      (row) => row.name === "spring/banner",
    );
    expect(child).toMatchObject({ parentName: "spring", conflicts: 0 });
  });

  it("merges a child into its parent from the fork point, and keeps it open", async () => {
    await onBranch([
      { type: "set", key: "cta", locale: "en", value: "Buy now" },
    ]);
    await createBranch(db, {
      projectId,
      name: "banner",
      userId,
      from: "spring",
    });
    await onBranch(
      [{ type: "set", key: "cta", locale: "en", value: "Buy today" }],
      "banner",
    );
    await onBranch(
      [{ type: "set", key: "cart", locale: "en", value: "Bag" }],
      "banner",
    );

    // Into the parent the base is "Buy now", so the child's change is clean.
    expect(await plan("banner", "spring")).toEqual([
      ["cart", "en", "clean"],
      ["cta", "en", "clean"],
    ]);
    const result = await merge("banner", "spring");
    expect(result).toMatchObject({ ok: true, texts: 2, closed: false });
    expect(await exported("spring")).toMatchObject({
      cta: { en: "Buy today" },
      cart: { en: "Bag" },
    });
    expect(await exported()).toMatchObject({ cta: { en: "Buy" } });
    const [set] = await listChangeSets(db, projectId, { limit: 1 });
    expect(set).toMatchObject({ branch: "spring", mergedBranch: "banner" });
    // The child stays open for more work.
    await onBranch(
      [{ type: "set", key: "cart", locale: "en", value: "Bag!" }],
      "banner",
    );
  });

  it("stops when the parent changed the same text after the fork", async () => {
    await onBranch([
      { type: "set", key: "cta", locale: "en", value: "Buy now" },
    ]);
    await createBranch(db, {
      projectId,
      name: "banner",
      userId,
      from: "spring",
    });
    await onBranch(
      [{ type: "set", key: "cta", locale: "en", value: "Buy today" }],
      "banner",
    );
    await onBranch([
      { type: "set", key: "cta", locale: "en", value: "Shop now" },
    ]);

    expect(await plan("banner", "spring")).toEqual([["cta", "en", "conflict"]]);
    expect(await merge("banner", "spring")).toMatchObject({ ok: false });
    expect(
      await merge("banner", "spring", { [mergeItemId("cta", "en")]: "target" }),
    ).toMatchObject({ ok: true, texts: 0 });
    expect((await exported("spring")).cta).toEqual({
      et: "Osta",
      en: "Shop now",
    });
  });

  it("merges a child straight into main with its parent's changes", async () => {
    await onBranch([
      { type: "set", key: "cta", locale: "en", value: "Buy now" },
    ]);
    await createBranch(db, {
      projectId,
      name: "banner",
      userId,
      from: "spring",
    });
    await onBranch(
      [{ type: "set", key: "cart", locale: "en", value: "Bag" }],
      "banner",
    );

    expect(await plan("banner", null)).toEqual([
      ["cart", "en", "clean"],
      ["cta", "en", "clean"],
    ]);
    expect(await merge("banner", null)).toMatchObject({
      ok: true,
      texts: 2,
      closed: true,
    });
    expect(await exported()).toMatchObject({
      cta: { en: "Buy now" },
      cart: { en: "Bag" },
    });
  });

  it("brings a branch up to date by merging main into it", async () => {
    await onBranch([
      { type: "set", key: "cta", locale: "en", value: "Buy now" },
      { type: "set", key: "cart", locale: "en", value: "Your bag" },
    ]);
    await applyChanges(db, {
      projectId,
      actor: actor(),
      message: "Main moved on",
      edits: [
        { type: "set", key: "cart", locale: "en", value: "Basket" },
        { type: "set", key: "cta", locale: "en", value: "Buy now" },
      ],
    });
    expect(await plan(null, "spring")).toEqual([
      ["cart", "en", "conflict"],
      ["cta", "en", "same"],
    ]);
    // Keep the branch's "Your bag" on top of main's "Basket".
    const result = await merge(null, "spring", {
      [mergeItemId("cart", "en")]: "target",
    });
    expect(result).toMatchObject({ ok: true, closed: false });
    expect(await exported("spring")).toMatchObject({
      cart: { en: "Your bag" },
      cta: { en: "Buy now" },
    });
    // Main's change is now the base, so merging into main is clean.
    expect(await plan("spring", null)).toEqual([["cart", "en", "clean"]]);
    const [set] = await listChangeSets(db, projectId, { limit: 1 });
    expect(set).toMatchObject({ branch: "spring", mergedBranch: "main" });
  });

  it("merges one branch into a sibling", async () => {
    await createBranch(db, { projectId, name: "autumn", userId });
    await onBranch([
      { type: "set", key: "cta", locale: "en", value: "Buy now" },
      { type: "createKey", key: "gift", description: "" },
      { type: "set", key: "gift", locale: "en", value: "Gift wrap" },
    ]);
    await onBranch(
      [{ type: "set", key: "cta", locale: "en", value: "Grab it" }],
      "autumn",
    );

    expect(await plan("spring", "autumn")).toEqual([
      ["cta", "en", "conflict"],
      ["gift", "en", "clean"],
    ]);
    const result = await merge("spring", "autumn", {
      [mergeItemId("cta", "en")]: "source",
    });
    expect(result).toMatchObject({ ok: true, keys: 1, texts: 2 });
    expect(await exported("autumn")).toMatchObject({
      cta: { en: "Buy now" },
      gift: { en: "Gift wrap" },
    });
    expect((await exported()).gift).toBeUndefined();
  });

  it("refuses to merge a branch into itself or into a closed one", async () => {
    expect(await merge("spring", "spring")).toMatchObject({ ok: false });
    await createBranch(db, { projectId, name: "autumn", userId });
    await merge("autumn", null);
    expect(await merge("spring", "autumn")).toMatchObject({ ok: false });
  });
});
