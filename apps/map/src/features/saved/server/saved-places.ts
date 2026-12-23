import type { Saved, SavedKind } from "~/features/saved/saved";
import { and, eq } from "drizzle-orm";
import { savedPlace } from "~/features/saved/server/schema";
import { db } from "~/platform/db";

export async function listSaved(userId: string): Promise<Saved[]> {
  const rows = await db
    .select()
    .from(savedPlace)
    .where(eq(savedPlace.userId, userId));
  return rows.map((row) => ({
    kind: row.kind,
    ref: row.ref,
    name: row.name,
    position: [row.lng, row.lat],
  }));
}

export async function save(userId: string, place: Saved) {
  const values = {
    ref: place.ref,
    name: place.name,
    lng: place.position[0],
    lat: place.position[1],
    updatedAt: new Date(),
  };
  await db
    .insert(savedPlace)
    .values({ userId, kind: place.kind, ...values })
    .onConflictDoUpdate({
      target: [savedPlace.userId, savedPlace.kind],
      set: values,
    });
}

export async function forget(userId: string, kind: SavedKind) {
  await db
    .delete(savedPlace)
    .where(and(eq(savedPlace.userId, userId), eq(savedPlace.kind, kind)));
}
