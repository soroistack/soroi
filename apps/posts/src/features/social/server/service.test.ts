import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import { socialBrand, socialRun } from "~/features/social/server/schema";
import {
  addAccount,
  addBrand,
  addItem,
  approveItem,
  brandOf,
  decidedItems,
  finishPosting,
  finishRun,
  listRuns,
  logStep,
  outgoingItems,
  removeAccount,
  reopenItem,
  returnItem,
  skipItem,
  startPosting,
  startRun,
  waitingItems,
} from "~/features/social/server/service";
import { db, pool } from "~/platform/db";

const workspaceId = randomUUID();
const actor = { workspaceId, userId: randomUUID(), agentName: "Claude Code" };
const reply = {
  network: "reddit" as const,
  url: "https://www.reddit.com/r/hyprland/comments/abc/bar/?utm_source=share",
  title: "Which status bar?",
  why: "Asks for a bar.",
  draft: "I made one.",
};

let brandId: string;

beforeAll(async () => {
  brandId = (await addBrand(db, actor, "Skyline")).id;
  await addAccount(db, actor, { brandId, network: "x", handle: "skyline" });
  await addAccount(db, actor, {
    brandId,
    network: "reddit",
    handle: "skyline_bar",
  });
});

// Only one run works at a time in a workspace.
afterEach(async () => {
  await db
    .update(socialRun)
    .set({ finishedAt: new Date() })
    .where(eq(socialRun.workspaceId, workspaceId));
});

afterAll(async () => {
  await db.delete(socialBrand).where(eq(socialBrand.workspaceId, workspaceId));
  await pool.end();
});

describe("social runs", () => {
  it("shows the steps of a run while it works, and takes none after it ends", async () => {
    const run = await startRun(db, actor, brandId);
    await logStep(db, workspaceId, run.id, "Searched Reddit.");
    await logStep(db, workspaceId, run.id, "Searched X.");
    const [live] = await listRuns(db, workspaceId);
    expect(live?.state).toBe("running");
    expect(live?.steps.map((step) => step.text)).toEqual([
      "Searched Reddit.",
      "Searched X.",
    ]);
    await expect(startRun(db, actor, brandId)).rejects.toThrow(
      "Another run is going",
    );
    await finishRun(db, workspaceId, run.id, { summary: "Ok.", failed: false });
    await expect(logStep(db, workspaceId, run.id, "Late.")).rejects.toThrow(
      "No such open run",
    );
  });

  it("shows a run that went silent as stopped", async () => {
    const run = await startRun(db, actor, brandId);
    await db
      .update(socialRun)
      .set({ activeAt: new Date(Date.now() - 3_600_000) })
      .where(eq(socialRun.id, run.id));
    const runs = await listRuns(db, workspaceId);
    expect(runs.find((row) => row.id === run.id)?.state).toBe("stopped");
  });

  it("adds a thread once, also under another address and after it was skipped", async () => {
    const run = await startRun(db, actor, brandId);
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
    const run = await startRun(db, actor, brandId);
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
    const run = await startRun(db, actor, brandId);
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

describe("brands", () => {
  it("answers only from the account of the thread's own brand", async () => {
    const other = await addBrand(db, actor, "Kodu Küte");
    await addAccount(db, actor, {
      brandId: other.id,
      network: "reddit",
      handle: "kodukyte",
    });
    await expect(
      addAccount(db, actor, {
        brandId: other.id,
        network: "x",
        handle: "skyline",
      }),
    ).rejects.toThrow("another brand uses this one");

    const run = await startRun(db, actor, other.id);
    await expect(
      addItem(db, workspaceId, run.id, { ...reply, network: "x" }),
    ).rejects.toThrow("no account on X");
    const added = await addItem(db, workspaceId, run.id, {
      ...reply,
      url: "https://www.reddit.com/r/eesti/comments/heat",
    });
    const itemId = added!.id;
    const [waiting] = await waitingItems(db, workspaceId);
    expect(waiting).toMatchObject({
      brand: "Kodu Küte",
      space: "kodu-kute",
      handle: "kodukyte",
    });

    const { accounts } = await brandOf(db, workspaceId, other.id);
    await approveItem(db, actor, { itemId, text: "Mine." });
    const outgoing = await outgoingItems(db, workspaceId);
    expect(outgoing.find((item) => item.id === itemId)?.handle).toBe(
      "kodukyte",
    );
    await returnItem(db, workspaceId, itemId, "Not signed in.");
    await removeAccount(db, workspaceId, accounts[0]!.id);
    await expect(
      approveItem(db, actor, { itemId, text: "Mine." }),
    ).rejects.toThrow("no account on this network");

    const stranger = { ...actor, workspaceId: randomUUID() };
    await expect(startRun(db, stranger, other.id)).rejects.toThrow(
      "No such brand",
    );
  });
});
