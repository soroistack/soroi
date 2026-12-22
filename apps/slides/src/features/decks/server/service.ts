import { randomBytes } from "node:crypto";
import type { DeckOp, DeckState } from "~/features/decks/deck";
import type { DbOrTx } from "~/platform/db";
import { TRPCError } from "@trpc/server";
import { and, desc, eq, ilike, or, sql } from "drizzle-orm";
import {
  applyOp,
  blankSlide,
  DEFAULT_LOOK,
  deckText,
  MAX_DECK_BYTES,
  MAX_SLIDES,
} from "~/features/decks/deck";
import { deck, deckFile } from "~/features/decks/server/schema";

// One row of the deck list.
const summary = {
  id: deck.id,
  title: deck.title,
  slides: sql<number>`jsonb_array_length(${deck.slides})::int`,
  shared: sql<boolean>`${deck.shareId} is not null`,
  updatedAt: deck.updatedAt,
};

export type DeckSummary = Awaited<ReturnType<typeof listDecks>>[number];

const notFound = () =>
  new TRPCError({ code: "NOT_FOUND", message: "Deck not found." });

function checkSize(state: DeckState) {
  if (
    state.slides.length > MAX_SLIDES ||
    JSON.stringify(state.slides).length > MAX_DECK_BYTES
  ) {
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

/** A new deck. With no slides given it starts with a cover. */
export async function createDeck(
  db: DbOrTx,
  workspaceId: string,
  userId: string,
  input: { title: string; state?: DeckState },
) {
  const state = input.state ?? {
    slides: [
      { ...blankSlide("cover"), title: input.title || "Title of the talk" },
    ],
    look: DEFAULT_LOOK,
  };
  checkSize(state);
  const [created] = await db
    .insert(deck)
    .values({
      workspaceId,
      title: input.title,
      slides: state.slides,
      look: state.look,
      text: deckText(state.slides),
      createdBy: userId,
      updatedBy: userId,
    })
    .returning(summary);
  return created!;
}

/**
 * Applies changes in order, in one transaction. `base` is the revision the editor last saw.
 * When someone else saved since then, `behind` is true and the editor puts its own unsent
 * changes on top of the returned state.
 */
export async function applyOps(
  db: DbOrTx,
  workspaceId: string,
  userId: string,
  input: { deckId: string; base?: number; ops: DeckOp[] },
) {
  return db.transaction(async (tx) => {
    const [found] = await tx
      .select()
      .from(deck)
      .where(and(eq(deck.id, input.deckId), eq(deck.workspaceId, workspaceId)))
      .for("update");
    if (!found) throw notFound();
    const state = input.ops.reduce(applyOp, {
      slides: found.slides,
      look: found.look,
    });
    checkSize(state);
    const revision = found.revision + 1;
    const updatedAt = new Date();
    await tx
      .update(deck)
      .set({
        slides: state.slides,
        look: state.look,
        text: deckText(state.slides),
        revision,
        updatedBy: userId,
        updatedAt,
      })
      .where(eq(deck.id, found.id));
    const behind = input.base !== undefined && found.revision !== input.base;
    return { revision, updatedAt, state, behind };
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

/**
 * Stores an uploaded picture and returns the path slides use for it. The random id makes the
 * path the key: whoever sees the deck can load its pictures, nobody can guess them.
 */
export async function putImage(
  db: DbOrTx,
  deckId: string,
  file: { mimeType: string; dataUrl: string },
) {
  const id = randomBytes(16).toString("base64url");
  await db
    .insert(deckFile)
    .values({ deckId, id, mimeType: file.mimeType, dataUrl: file.dataUrl });
  return `/files/${deckId}/${id}`;
}

export async function getImage(db: DbOrTx, deckId: string, id: string) {
  const [found] = await db
    .select({ mimeType: deckFile.mimeType, dataUrl: deckFile.dataUrl })
    .from(deckFile)
    .where(and(eq(deckFile.deckId, deckId), eq(deckFile.id, id)));
  return found ?? null;
}
