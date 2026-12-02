import { isDeepStrictEqual } from "node:util";
import type { CopyInput } from "~/features/copies/copy";
import type { DesignSpec } from "~/features/designs/spec";
import type { DbOrTx } from "~/platform/db";
import { and, desc, eq, notInArray, sql } from "drizzle-orm";
import { copy, design, designStep } from "~/features/posts/server/schema";
import { touch } from "~/features/posts/server/service";

// Undo steps a design keeps. Older ones are dropped.
export const MAX_STEPS = 50;

export interface HistoryState {
  canUndo: boolean;
  canRedo: boolean;
}

export interface Restored extends HistoryState {
  spec: DesignSpec;
  // The copy text the step brought back, if the step changed it.
  copy: { id: string; value: CopyInput } | null;
}

type Stack = "undo" | "redo";

// Postgres reorders jsonb keys, so a plain string compare sees every save as a change.
function same(a: unknown, b: unknown) {
  return isDeepStrictEqual(
    JSON.parse(JSON.stringify(a)),
    JSON.parse(JSON.stringify(b)),
  );
}

async function lockDesign(db: DbOrTx, postId: string, designId: string) {
  const [row] = await db
    .select({ spec: design.spec })
    .from(design)
    .where(and(eq(design.id, designId), eq(design.postId, postId)))
    .for("update");
  return row ?? null;
}

async function readCopy(
  db: DbOrTx,
  postId: string,
  copyId: string,
): Promise<CopyInput | null> {
  const [row] = await db
    .select({
      headline: copy.headline,
      body: copy.body,
      cta: copy.cta,
      kicker: copy.kicker,
      points: copy.points,
    })
    .from(copy)
    .where(and(eq(copy.id, copyId), eq(copy.postId, postId)));
  return row ?? null;
}

async function dropOldSteps(db: DbOrTx, designId: string) {
  const keep = db
    .select({ id: designStep.id })
    .from(designStep)
    .where(and(eq(designStep.designId, designId), eq(designStep.stack, "undo")))
    .orderBy(desc(designStep.seq))
    .limit(MAX_STEPS);
  await db
    .delete(designStep)
    .where(
      and(
        eq(designStep.designId, designId),
        eq(designStep.stack, "undo"),
        notInArray(designStep.id, keep),
      ),
    );
}

export async function historyState(
  db: DbOrTx,
  designId: string,
): Promise<HistoryState> {
  const rows = await db
    .select({ stack: designStep.stack, count: sql<number>`count(*)::int` })
    .from(designStep)
    .where(eq(designStep.designId, designId))
    .groupBy(designStep.stack);
  const count = (stack: Stack) =>
    rows.find((row) => row.stack === stack)?.count ?? 0;
  return { canUndo: count("undo") > 0, canRedo: count("redo") > 0 };
}

// Saves a change to a design and to the copy it shows, as one undo step. A new step clears redo.
// Returns null when the design or the copy is not on this post.
export async function editDesign(
  db: DbOrTx,
  postId: string,
  designId: string,
  change: { spec?: DesignSpec; copy?: { id: string; value: CopyInput } },
): Promise<HistoryState | null> {
  return db.transaction(async (tx) => {
    const current = await lockDesign(tx, postId, designId);
    if (!current) return null;
    const copyBefore = change.copy
      ? await readCopy(tx, postId, change.copy.id)
      : null;
    if (change.copy && !copyBefore) return null;
    const newSpec =
      change.spec && !same(change.spec, current.spec) ? change.spec : null;
    const newCopy =
      change.copy && !same(change.copy.value, copyBefore) ? change.copy : null;
    if (!newSpec && !newCopy) return historyState(tx, designId);

    await tx.insert(designStep).values({
      designId,
      stack: "undo",
      spec: current.spec,
      copyId: newCopy?.id ?? null,
      copy: newCopy ? copyBefore : null,
    });
    await tx
      .delete(designStep)
      .where(
        and(eq(designStep.designId, designId), eq(designStep.stack, "redo")),
      );
    await dropOldSteps(tx, designId);
    if (newSpec)
      await tx
        .update(design)
        .set({ spec: newSpec })
        .where(eq(design.id, designId));
    if (newCopy)
      await tx.update(copy).set(newCopy.value).where(eq(copy.id, newCopy.id));
    await touch(tx, postId);
    return { canUndo: true, canRedo: false };
  });
}

// Undo takes the newest undo step and saves the present state as a redo step. Redo does the reverse.
// A step whose copy was deleted since restores only the design.
export async function stepDesign(
  db: DbOrTx,
  postId: string,
  designId: string,
  from: Stack,
): Promise<Restored | null> {
  const to: Stack = from === "undo" ? "redo" : "undo";
  return db.transaction(async (tx) => {
    const current = await lockDesign(tx, postId, designId);
    if (!current) return null;
    const [step] = await tx
      .select()
      .from(designStep)
      .where(and(eq(designStep.designId, designId), eq(designStep.stack, from)))
      .orderBy(desc(designStep.seq))
      .limit(1);
    if (!step) {
      return {
        spec: current.spec,
        copy: null,
        ...(await historyState(tx, designId)),
      };
    }
    const copyNow = step.copyId
      ? await readCopy(tx, postId, step.copyId)
      : null;
    const restored =
      step.copyId && step.copy && copyNow
        ? { id: step.copyId, value: step.copy }
        : null;
    await tx.insert(designStep).values({
      designId,
      stack: to,
      spec: current.spec,
      copyId: restored ? restored.id : null,
      copy: restored ? copyNow : null,
    });
    await tx.delete(designStep).where(eq(designStep.id, step.id));
    if (to === "undo") await dropOldSteps(tx, designId);
    await tx
      .update(design)
      .set({ spec: step.spec })
      .where(eq(design.id, designId));
    if (restored)
      await tx.update(copy).set(restored.value).where(eq(copy.id, restored.id));
    await touch(tx, postId);
    return {
      spec: step.spec,
      copy: restored,
      ...(await historyState(tx, designId)),
    };
  });
}
