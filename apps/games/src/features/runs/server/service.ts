import { and, asc, count, eq, lt, sql } from "drizzle-orm";
import { judge } from "~/features/runs/server/referee";
import { player, run } from "~/features/runs/server/schema";
import { RULES, type Board } from "~/features/runs/tracks";
import { db } from "~/platform/db";

const GAME = "tenths";
const TOP = 20;
const MOST_BYTES = 400_000;

const on = (track: string) =>
  and(eq(run.game, GAME), eq(run.track, track), eq(run.rules, RULES));

async function yours(track: string, userId: string) {
  const [row] = await db
    .select({ timeMs: run.timeMs })
    .from(run)
    .where(and(on(track), eq(run.userId, userId)));
  if (!row) return null;
  const [faster] = await db
    .select({ n: count() })
    .from(run)
    .where(and(on(track), lt(run.timeMs, row.timeMs)));
  return { place: faster!.n + 1, timeMs: row.timeMs };
}

export async function board(track: string, userId?: string): Promise<Board> {
  const [rows, totals, you] = await Promise.all([
    db
      .select({ userId: run.userId, name: player.name, timeMs: run.timeMs })
      .from(run)
      .innerJoin(player, eq(player.userId, run.userId))
      .where(on(track))
      .orderBy(asc(run.timeMs), asc(run.createdAt))
      .limit(TOP),
    db.select({ n: count() }).from(run).where(on(track)),
    userId ? yours(track, userId) : null,
  ]);
  return {
    total: totals[0]!.n,
    top: rows.map((row) => ({
      // Equal times share a place.
      place: rows.findIndex((other) => other.timeMs === row.timeMs) + 1,
      name: row.name,
      timeMs: row.timeMs,
      you: row.userId === userId,
    })),
    you,
  };
}

export type Refused = "broken" | "old" | "not-driven" | "no-player";

/** Keeps a run when it is the person's best on its track and driving it again gives the same time. */
export async function submit(
  userId: string,
  text: string,
): Promise<{ ok: true; track: string } | { ok: false; error: Refused }> {
  const [head, track, claimed] = text.split("\n", 3);
  const timeMs = Number(claimed);
  if (
    text.length > MOST_BYTES ||
    !track ||
    !Number.isInteger(timeMs) ||
    timeMs <= 0
  )
    return { ok: false, error: "broken" };
  if (head !== `tenths ${RULES}`) return { ok: false, error: "old" };
  const [known] = await db
    .select({ userId: player.userId })
    .from(player)
    .where(eq(player.userId, userId));
  if (!known) return { ok: false, error: "no-player" };
  const before = await yours(track, userId);
  if (before && before.timeMs <= timeMs) return { ok: true, track };
  if ((await judge(text)) !== timeMs) return { ok: false, error: "not-driven" };
  await db
    .insert(run)
    .values({ userId, game: GAME, track, rules: RULES, timeMs, inputs: text })
    .onConflictDoUpdate({
      target: [run.userId, run.game, run.track, run.rules],
      set: { timeMs, inputs: text, createdAt: sql`now()` },
      setWhere: sql`${run.timeMs} > ${timeMs}`,
    });
  return { ok: true, track };
}

export async function playerName(userId: string) {
  const [row] = await db
    .select({ name: player.name })
    .from(player)
    .where(eq(player.userId, userId));
  return row?.name ?? null;
}

export async function namePlayer(userId: string, name: string) {
  await db
    .insert(player)
    .values({ userId, name })
    .onConflictDoUpdate({ target: player.userId, set: { name } });
}
