import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { afterAll, describe, expect, it } from "vitest";
import { socialRun } from "~/features/social/server/schema";
import {
  addItem,
  decideItem,
  decidedItems,
  finishRun,
  listRuns,
  logStep,
  startRun,
  waitingItems,
} from "~/features/social/server/service";
import { db, pool } from "~/platform/db";

const workspaceId = randomUUID();
const actor = { workspaceId, userId: randomUUID(), agentName: "Claude Code" };
const reply = {
  kind: "reply" as const,
  network: "reddit" as const,
  url: "https://www.reddit.com/r/hyprland/comments/abc/bar/?utm_source=share",
  title: "Which status bar?",
  why: "Asks for a bar.",
  draft: "I made one.",
};

afterAll(async () => {
  await db.delete(socialRun).where(eq(socialRun.workspaceId, workspaceId));
  await pool.end();
});

describe("social runs", () => {
  it("shows the steps of a run while it works, and takes none after it ends", async () => {
    const run = await startRun(db, actor);
    await logStep(db, workspaceId, run.id, "Searched Reddit.");
    await logStep(db, workspaceId, run.id, "Searched X.");
    const [live] = await listRuns(db, workspaceId);
    expect(live?.state).toBe("running");
    expect(live?.steps.map((step) => step.text)).toEqual([
      "Searched Reddit.",
      "Searched X.",
    ]);
    await finishRun(db, workspaceId, run.id, { summary: "Ok.", failed: false });
    await expect(logStep(db, workspaceId, run.id, "Late.")).rejects.toThrow(
      "No such open run",
    );
  });

  it("shows a run that went silent as stopped", async () => {
    const run = await startRun(db, actor);
    await db
      .update(socialRun)
      .set({ activeAt: new Date(Date.now() - 3_600_000) })
      .where(eq(socialRun.id, run.id));
    const runs = await listRuns(db, workspaceId);
    expect(runs.find((row) => row.id === run.id)?.state).toBe("stopped");
  });

  it("adds a thread once, also under another address and after it was skipped", async () => {
    const run = await startRun(db, actor);
    const added = await addItem(db, workspaceId, run.id, reply);
    if (!added) throw new Error("Not added.");
    await decideItem(db, actor, {
      itemId: added.id,
      status: "skipped",
      text: "",
    });
    const again = await addItem(db, workspaceId, run.id, {
      ...reply,
      url: "https://old.reddit.com/r/hyprland/comments/abc/bar",
    });
    expect(again).toBeNull();
    expect(await waitingItems(db, workspaceId)).toHaveLength(0);
  });

  it("refuses a draft for Hacker News", async () => {
    const run = await startRun(db, actor);
    const thread = {
      ...reply,
      network: "hackernews" as const,
      url: "https://news.ycombinator.com/item?id=1",
    };
    await expect(addItem(db, workspaceId, run.id, thread)).rejects.toThrow(
      "does not allow AI-written comments",
    );
    expect(
      await addItem(db, workspaceId, run.id, { ...thread, draft: "" }),
    ).not.toBeNull();
  });

  it("keeps what the person sent, decides once, and only in the own workspace", async () => {
    const run = await startRun(db, actor);
    const added = await addItem(db, workspaceId, run.id, {
      ...reply,
      url: "https://x.com/someone/status/42?s=20",
      network: "x",
    });
    if (!added) throw new Error("Not added.");
    const sent = { itemId: added.id, status: "sent" as const, text: "Mine." };
    await expect(
      decideItem(db, { ...actor, workspaceId: randomUUID() }, sent),
    ).rejects.toThrow("already sent or skipped");
    await decideItem(db, actor, sent);
    await expect(decideItem(db, actor, sent)).rejects.toThrow(
      "already sent or skipped",
    );
    expect((await decidedItems(db, workspaceId))[0]).toMatchObject({
      url: "https://x.com/someone/status/42",
      draft: "I made one.",
      sentText: "Mine.",
    });
  });
});
