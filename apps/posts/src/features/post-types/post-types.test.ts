import { randomUUID } from "node:crypto";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import {
  cardDesign,
  LANGUAGE_FONTS,
  LANGUAGE_PALETTE,
} from "~/features/designs/samples";
import { NEW_LANGUAGE } from "~/features/languages/language";
import {
  createLanguage,
  deleteLanguage,
} from "~/features/languages/server/service";
import {
  createPostType,
  deletePostType,
  getPostType,
  listPostTypes,
} from "~/features/post-types/server/service";
import { db, pool } from "~/platform/db";
import { language, postType } from "~/platform/schema";

const workspaceId = randomUUID();
const spec = cardDesign("Card", LANGUAGE_PALETTE, LANGUAGE_FONTS);

beforeEach(async () => {
  await db.delete(postType);
  await db.delete(language);
});

afterAll(async () => {
  await db.delete(postType);
  await db.delete(language);
  await pool.end();
});

describe("post types", () => {
  it("offers a language's own types and the shared ones", async () => {
    const house = await createLanguage(db, workspaceId, {
      ...NEW_LANGUAGE,
      name: "House",
    });
    const other = await createLanguage(db, workspaceId, {
      ...NEW_LANGUAGE,
      name: "Other",
    });
    await createPostType(db, {
      workspaceId,
      languageId: house.id,
      name: "Quote",
      spec,
    });
    await createPostType(db, {
      workspaceId,
      languageId: other.id,
      name: "Sale",
      spec,
    });
    await createPostType(db, {
      workspaceId,
      languageId: null,
      name: "Shared",
      spec,
    });
    const names = async (languageId?: string | null) =>
      (await listPostTypes(db, workspaceId, languageId)).map((row) => row.name);
    expect(await names(house.id)).toEqual(["Quote", "Shared"]);
    expect(await names(null)).toEqual(["Shared"]);
    expect(await names()).toEqual(["Quote", "Sale", "Shared"]);
  });

  it("keeps the types of a deleted language as shared ones", async () => {
    const house = await createLanguage(db, workspaceId, {
      ...NEW_LANGUAGE,
      name: "House",
    });
    const type = await createPostType(db, {
      workspaceId,
      languageId: house.id,
      name: "Quote",
      spec,
    });
    await deleteLanguage(db, workspaceId, house.id);
    expect(
      (await getPostType(db, workspaceId, type.id))?.languageId,
    ).toBeNull();
  });

  it("stays inside its workspace", async () => {
    const type = await createPostType(db, {
      workspaceId,
      languageId: null,
      name: "Quote",
      spec,
    });
    const stranger = randomUUID();
    expect(await getPostType(db, stranger, type.id)).toBeNull();
    await deletePostType(db, stranger, type.id);
    expect(await getPostType(db, workspaceId, type.id)).not.toBeNull();
  });
});
