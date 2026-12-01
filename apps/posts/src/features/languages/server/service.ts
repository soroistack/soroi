import type { Language, LanguageInput } from "~/features/languages/language";
import type { DbOrTx } from "~/platform/db";
import { and, asc, eq } from "drizzle-orm";
import { language } from "~/features/languages/server/schema";
import { postType } from "~/features/post-types/server/schema";
import { post } from "~/features/posts/server/schema";

function toLanguage(row: typeof language.$inferSelect): Language {
  return {
    id: row.id,
    name: row.name,
    colors: row.colors,
    headlineFont: row.headlineFont,
    bodyFont: row.bodyFont,
    radius: row.radius,
    footer: row.footer,
    voice: row.voice,
    rules: row.rules,
  };
}

export async function listLanguages(db: DbOrTx, workspaceId: string) {
  const rows = await db
    .select()
    .from(language)
    .where(eq(language.workspaceId, workspaceId))
    .orderBy(asc(language.name));
  return rows.map(toLanguage);
}

export async function getLanguage(
  db: DbOrTx,
  workspaceId: string,
  languageId: string,
) {
  const [row] = await db
    .select()
    .from(language)
    .where(
      and(eq(language.id, languageId), eq(language.workspaceId, workspaceId)),
    );
  return row ? toLanguage(row) : null;
}

export async function createLanguage(
  db: DbOrTx,
  workspaceId: string,
  input: LanguageInput,
) {
  const [row] = await db
    .insert(language)
    .values({ ...input, workspaceId })
    .returning();
  if (!row) throw new Error("Language insert returned nothing");
  return toLanguage(row);
}

export async function updateLanguage(
  db: DbOrTx,
  workspaceId: string,
  languageId: string,
  input: LanguageInput,
) {
  const [row] = await db
    .update(language)
    .set({ ...input, updatedAt: new Date() })
    .where(
      and(eq(language.id, languageId), eq(language.workspaceId, workspaceId)),
    )
    .returning({ id: language.id });
  return row ?? null;
}

// Its posts keep their designs; their language colors fall back to the defaults.
// Its post types stay, shared with every post.
export async function deleteLanguage(
  db: DbOrTx,
  workspaceId: string,
  languageId: string,
) {
  await db
    .update(post)
    .set({ languageId: null })
    .where(
      and(eq(post.languageId, languageId), eq(post.workspaceId, workspaceId)),
    );
  await db
    .update(postType)
    .set({ languageId: null })
    .where(
      and(
        eq(postType.languageId, languageId),
        eq(postType.workspaceId, workspaceId),
      ),
    );
  await db
    .delete(language)
    .where(
      and(eq(language.id, languageId), eq(language.workspaceId, workspaceId)),
    );
}
