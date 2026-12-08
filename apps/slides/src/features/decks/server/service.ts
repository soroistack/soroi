import type { DeckFile, SceneElement } from "~/features/decks/scene";
import type { DbOrTx } from "~/platform/db";
import { TRPCError } from "@trpc/server";
import { and, desc, eq, ilike, inArray, or, sql } from "drizzle-orm";
import { generateKeyBetween } from "fractional-indexing";
import {
  MAX_SCENE_BYTES,
  mergeElements,
  newFrame,
  sceneText,
  slideOrder,
} from "~/features/decks/scene";
import { deck, deckFile } from "~/features/decks/server/schema";

// One row of the deck list.
const summary = {
  id: deck.id,
  title: deck.title,
  slides: sql<number>`jsonb_array_length(${deck.slideOrder})::int`,
  shared: sql<boolean>`${deck.shareId} is not null`,
  updatedAt: deck.updatedAt,
};

export type DeckSummary = Awaited<ReturnType<typeof listDecks>>[number];

const notFound = () =>
  new TRPCError({ code: "NOT_FOUND", message: "Deck not found." });

function checkSize(elements: SceneElement[]) {
  if (JSON.stringify(elements).length > MAX_SCENE_BYTES) {
    throw new TRPCError({
      code: "PAYLOAD_TOO_LARGE",
      message: "The deck is too big. Split it into two decks.",
    });
  }
}

export async function findDeck(db: DbOrTx, workspaceId: string, id: string) {
  const [found] = await db
    .select()
    .from(deck)
    .where(and(eq(deck.id, id), eq(deck.workspaceId, workspaceId)));
  if (!found) throw notFound();
  return found;
}

export function listDecks(db: DbOrTx, workspaceId: string) {
  return db
    .select(summary)
    .from(deck)
    .where(eq(deck.workspaceId, workspaceId))
    .orderBy(desc(deck.updatedAt));
}

export async function searchDecks(
  db: DbOrTx,
  workspaceId: string,
  query: string,
) {
  const pattern = `%${query.replace(/[\\%_]/g, "\\$&")}%`;
  return db
    .select(summary)
    .from(deck)
    .where(
      and(
        eq(deck.workspaceId, workspaceId),
        or(ilike(deck.title, pattern), ilike(deck.text, pattern)),
      ),
    )
    .orderBy(desc(deck.updatedAt))
    .limit(20);
}

// A new deck starts with one empty slide.
export async function createDeck(
  db: DbOrTx,
  workspaceId: string,
  userId: string,
  input: { title: string },
) {
  const first = newFrame({
    x: 0,
    y: 0,
    name: "Slide 1",
    index: generateKeyBetween(null, null),
  });
  const [created] = await db
    .insert(deck)
    .values({
      workspaceId,
      title: input.title,
      elements: [first],
      slideOrder: [first.id],
      text: sceneText([first]),
      createdBy: userId,
      updatedBy: userId,
    })
    .returning(summary);
  return created!;
}

/**
 * Saves the elements an editor changed since its last save. `base` is the revision the editor
 * last saw. When someone else saved since then, the answer holds the merged scene, so the
 * editor can take in their changes.
 */
export async function saveScene(
  db: DbOrTx,
  workspaceId: string,
  userId: string,
  input: {
    deckId: string;
    base: number;
    elements: SceneElement[];
    slideOrder?: string[];
  },
) {
  return db.transaction(async (tx) => {
    const [found] = await tx
      .select()
      .from(deck)
      .where(and(eq(deck.id, input.deckId), eq(deck.workspaceId, workspaceId)))
      .for("update");
    if (!found) throw notFound();
    const elements = mergeElements(found.elements, input.elements);
    checkSize(elements);
    const order = slideOrder(elements, input.slideOrder ?? found.slideOrder);
    const revision = found.revision + 1;
    const updatedAt = new Date();
    await tx
      .update(deck)
      .set({
        elements,
        slideOrder: order,
        text: sceneText(elements),
        revision,
        updatedBy: userId,
        updatedAt,
      })
      .where(eq(deck.id, found.id));
    const behind = found.revision !== input.base;
    return {
      revision,
      updatedAt,
      slides: order.length,
      scene: behind ? { elements, slideOrder: order } : null,
    };
  });
}

/** Changes the scene on the server, for the MCP tools. `change` gets the stored scene. */
export async function changeScene(
  db: DbOrTx,
  workspaceId: string,
  userId: string,
  deckId: string,
  change: (scene: { elements: SceneElement[]; slideOrder: string[] }) => {
    elements: SceneElement[];
    slideOrder: string[];
  },
) {
  return db.transaction(async (tx) => {
    const [found] = await tx
      .select()
      .from(deck)
      .where(and(eq(deck.id, deckId), eq(deck.workspaceId, workspaceId)))
      .for("update");
    if (!found) throw notFound();
    const next = change({
      elements: found.elements,
      slideOrder: slideOrder(found.elements, found.slideOrder),
    });
    const elements = mergeElements([], next.elements);
    checkSize(elements);
    const order = slideOrder(elements, next.slideOrder);
    await tx
      .update(deck)
      .set({
        elements,
        slideOrder: order,
        text: sceneText(elements),
        revision: found.revision + 1,
        updatedBy: userId,
        updatedAt: new Date(),
      })
      .where(eq(deck.id, found.id));
    return { elements, slideOrder: order };
  });
}

export async function renameDeck(
  db: DbOrTx,
  workspaceId: string,
  userId: string,
  deckId: string,
  title: string,
) {
  await findDeck(db, workspaceId, deckId);
  const [saved] = await db
    .update(deck)
    .set({ title, updatedBy: userId, updatedAt: new Date() })
    .where(eq(deck.id, deckId))
    .returning(summary);
  return saved!;
}

export async function removeDeck(
  db: DbOrTx,
  workspaceId: string,
  deckId: string,
) {
  await findDeck(db, workspaceId, deckId);
  await db.delete(deck).where(eq(deck.id, deckId));
}

export async function putFiles(db: DbOrTx, deckId: string, files: DeckFile[]) {
  if (files.length === 0) return;
  await db
    .insert(deckFile)
    .values(
      files.map((file) => ({
        deckId,
        id: file.id,
        mimeType: file.mimeType,
        dataUrl: file.dataURL,
      })),
    )
    .onConflictDoNothing();
}

export async function getFiles(
  db: DbOrTx,
  deckId: string,
  ids?: string[],
): Promise<DeckFile[]> {
  if (ids?.length === 0) return [];
  const rows = await db
    .select({
      id: deckFile.id,
      mimeType: deckFile.mimeType,
      dataURL: deckFile.dataUrl,
    })
    .from(deckFile)
    .where(
      ids
        ? and(eq(deckFile.deckId, deckId), inArray(deckFile.id, ids))
        : eq(deckFile.deckId, deckId),
    );
  return rows;
}
