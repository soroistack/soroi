import { randomUUID } from "node:crypto";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { normalizeCopy } from "~/features/copies/copy";
import { contrast } from "~/features/designs/contrast";
import { sampleRound } from "~/features/designs/samples";
import { applyLanguage, NEW_LANGUAGE } from "~/features/languages/language";
import {
  createLanguage,
  deleteLanguage,
  getLanguage,
  listLanguages,
} from "~/features/languages/server/service";
import { createPost, getPost } from "~/features/posts/server/service";
import { db, pool } from "~/platform/db";
import { language, post } from "~/platform/schema";

const workspaceId = randomUUID();
const otherWorkspace = randomUUID();
const house = {
  ...NEW_LANGUAGE,
  name: "House",
  colors: {
    background: "#f0eae1",
    surface: "#fbfaf8",
    ink: "#1a1816",
    muted: "#5b544d",
    accent: "#ff6e00",
    accentInk: "#1a1816",
  },
  headlineFont: "sofia-condensed" as const,
};

beforeEach(async () => {
  await db.delete(post);
  await db.delete(language);
});

afterAll(async () => {
  await db.delete(post);
  await db.delete(language);
  await pool.end();
});

describe("applyLanguage", () => {
  const { designs } = sampleRound({ title: "Sale", brand: "", brief: "" });
  const lang = { ...house, id: randomUUID() };

  it("takes the language font and only language colors", () => {
    for (const spec of designs) {
      const applied = applyLanguage(spec, lang);
      const palette = Object.values(lang.colors);
      expect(applied.font).toBe("sofia-condensed");
      expect(applied.background2).toBeNull();
      expect(palette).toContain(applied.background);
      expect(palette).toContain(applied.accent);
      expect(contrast(applied.ink, applied.background)).toBeGreaterThanOrEqual(
        3,
      );
      expect(applied.layout).toBe(spec.layout);
    }
  });

  it("keeps a design as it is without a language", () => {
    expect(applyLanguage(designs[0]!, null)).toEqual(designs[0]);
  });
});

describe("languages", () => {
  it("stay in their workspace", async () => {
    const created = await createLanguage(db, workspaceId, house);
    expect(await getLanguage(db, otherWorkspace, created.id)).toBeNull();
    expect(await listLanguages(db, otherWorkspace)).toHaveLength(0);
    expect((await listLanguages(db, workspaceId))[0]?.name).toBe("House");
  });

  it("free their posts when deleted", async () => {
    const created = await createLanguage(db, workspaceId, house);
    const row = await createPost(db, {
      title: "Snow",
      brand: "",
      brief: "",
      link: "",
      languageId: created.id,
      workspaceId,
      userId: randomUUID(),
    });
    expect((await getPost(db, workspaceId, row.id))?.language?.id).toBe(
      created.id,
    );
    await deleteLanguage(db, workspaceId, created.id);
    const after = await getPost(db, workspaceId, row.id);
    expect(after?.post.languageId).toBeNull();
    expect(after?.language).toBeNull();
  });
});

describe("copy", () => {
  it("keeps one headline line break and at most 3 points", () => {
    const copy = normalizeCopy({
      headline: "Lumi tuli.\nJärjekord ka.\nJa veel",
      body: "",
      cta: "Jäta järjekord vahele. Tuleme ise.",
      points: [1, 2, 3, 4].map((n) => ({ title: `Point ${n}`, text: "" })),
    });
    expect(copy.headline).toBe("Lumi tuli.\nJärjekord ka. Ja veel");
    expect(copy.cta).toBe("Jäta järjekord vahele. Tuleme ise.");
    expect(copy.points).toHaveLength(3);
    expect(copy.kicker).toBe("");
  });
});
