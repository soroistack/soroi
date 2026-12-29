import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { afterAll, afterEach, describe, expect, it } from "vitest";
import { createPost } from "~/features/posts/server/service";
import {
  socialItem,
  socialPicture,
  socialProfile,
  socialRun,
} from "~/features/social/server/schema";
import {
  addItem,
  addProfile,
  approveItem,
  decidedItems,
  finishPosting,
  finishRun,
  listProfiles,
  listRuns,
  logStep,
  pictureOf,
  queuePost,
  reopenItem,
  returnItem,
  skipItem,
  startPosting,
  startRun,
  waitingItems,
} from "~/features/social/server/service";
import { db, pool } from "~/platform/db";
import { post } from "~/platform/schema";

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

// Only one run works at a time in a workspace.
afterEach(async () => {
  await db
    .update(socialRun)
    .set({ finishedAt: new Date() })
    .where(eq(socialRun.workspaceId, workspaceId));
});

afterAll(async () => {
  for (const table of [
    socialItem,
    socialPicture,
    socialProfile,
    socialRun,
    post,
  ]) {
    await db.delete(table).where(eq(table.workspaceId, workspaceId));
  }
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
    await expect(startRun(db, actor)).rejects.toThrow("Another run is going");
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
    await skipItem(db, actor, added.id);
    const again = await addItem(db, workspaceId, run.id, {
      ...reply,
      url: "https://old.reddit.com/r/hyprland/comments/abc/bar",
    });
    expect(again).toBeNull();
    expect(await waitingItems(db, workspaceId)).toHaveLength(0);
  });

  it("gives the agent only an approved text, and only once", async () => {
    const run = await startRun(db, actor);
    const added = await addItem(db, workspaceId, run.id, {
      ...reply,
      url: "https://x.com/someone/status/42?s=20",
      network: "x",
    });
    if (!added) throw new Error("Not added.");
    const itemId = added.id;
    await expect(startPosting(db, workspaceId, itemId)).rejects.toThrow();
    const stranger = { ...actor, workspaceId: randomUUID() };
    await expect(
      approveItem(db, stranger, { itemId, text: "Mine." }),
    ).rejects.toThrow();
    await approveItem(db, actor, { itemId, text: "Mine." });
    const taken = await Promise.allSettled([
      startPosting(db, workspaceId, itemId),
      startPosting(db, workspaceId, itemId),
    ]);
    const given = taken.filter((row) => row.status === "fulfilled");
    expect(given).toHaveLength(1);
    expect(given[0]?.value.sentText).toBe("Mine.");
    await finishPosting(db, workspaceId, itemId, {
      url: "https://x.com/me/status/43",
    });
    expect((await decidedItems(db, workspaceId))[0]).toMatchObject({
      status: "sent",
      url: "https://x.com/someone/status/42",
      sentUrl: "https://x.com/me/status/43",
      draft: "I made one.",
    });
  });

  it("does not hand out a failed post again until a person approves it again", async () => {
    const run = await startRun(db, actor);
    const added = await addItem(db, workspaceId, run.id, {
      ...reply,
      url: "https://www.reddit.com/r/hyprland/comments/failed",
    });
    if (!added) throw new Error("Not added.");
    const itemId = added.id;
    await approveItem(db, actor, { itemId, text: "Mine." });
    await returnItem(db, workspaceId, itemId, "Not signed in.");
    await expect(startPosting(db, workspaceId, itemId)).rejects.toThrow();
    await approveItem(db, actor, { itemId, text: "Mine." });
    await startPosting(db, workspaceId, itemId);
    await finishPosting(db, workspaceId, itemId, { error: "Not signed in." });
    await expect(startPosting(db, workspaceId, itemId)).rejects.toThrow();
    await reopenItem(db, actor, itemId);
    await approveItem(db, actor, { itemId, text: "Mine again." });
    expect((await startPosting(db, workspaceId, itemId)).sentText).toBe(
      "Mine again.",
    );
  });
});

describe("posts on own accounts", () => {
  it("queues one post per account with its picture, only for the own workspace", async () => {
    await addProfile(db, actor, { network: "instagram", handle: "our.shop" });
    await addProfile(db, actor, { network: "hackernews", handle: "ourshop" });
    const profiles = await listProfiles(db, workspaceId);
    const idOf = (network: string) =>
      profiles.find((row) => row.network === network)!.id;
    const own = await createPost(db, {
      workspaceId,
      userId: actor.userId,
      title: "Winter tyres",
      brand: "",
      brief: "",
      link: "",
      languageId: null,
    });
    const png = Buffer.from("89504e470d0a1a0a00", "hex").toString("base64");
    const input = {
      postId: own.id,
      pictures: [png],
      items: [{ profileId: idOf("instagram"), text: "Book now.", picture: 0 }],
    };
    await queuePost(db, actor, input);
    const [item] = await waitingItems(db, workspaceId);
    expect(item).toMatchObject({
      kind: "post",
      network: "instagram",
      handle: "our.shop",
      title: "Winter tyres",
      draft: "Book now.",
      runId: null,
    });
    const picture = await pictureOf(db, workspaceId, item!.pictureId!);
    expect(picture?.toString("base64")).toBe(png);
    expect(await pictureOf(db, randomUUID(), item!.pictureId!)).toBeNull();

    const stranger = { workspaceId: randomUUID(), userId: randomUUID() };
    await expect(queuePost(db, stranger, input)).rejects.toThrow(
      "No such post.",
    );
    await expect(
      queuePost(db, actor, { ...input, pictures: ["aGVsbG8gd29ybGQ="] }),
    ).rejects.toThrow("Not a PNG");
    await expect(
      queuePost(db, actor, {
        ...input,
        items: [{ profileId: idOf("hackernews"), text: "Hi", picture: 0 }],
      }),
    ).rejects.toThrow("cannot get posts");
  });
});
