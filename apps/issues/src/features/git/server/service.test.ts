import { createHmac, randomUUID } from "node:crypto";
import { afterAll, describe, expect, it } from "vitest";
import { GIT_ACTOR_ID } from "~/features/git/git";
import {
  handleGitWebhook,
  newWebhookSecret,
  webhookSettings,
} from "~/features/git/server/service";
import { createIssue, issueByRef } from "~/features/issues/server/service";
import {
  ensureWorkspaceSetup,
  workspaceOverview,
} from "~/features/workspaces/server/service";
import { pool } from "~/platform/db";

afterAll(async () => {
  await pool.end();
});

function delivery(secret: string, action: string, state: string) {
  const body = JSON.stringify({
    event: "merge_request",
    action,
    merge_request: {
      number: 7,
      title: "Fix the cart total",
      state,
      source_branch: "kaarel/web-1-fix-cart-total",
      url: "https://git.soroi.dev/acme/shop/merge_requests/7",
    },
    repository: { full_name: "acme/shop" },
  });
  const signature = `sha256=${createHmac("sha256", secret).update(body).digest("hex")}`;
  return new Request("http://issues.test/api/git/x", {
    method: "POST",
    headers: {
      "x-plaingit-event": "merge_request",
      "x-hub-signature-256": signature,
    },
    body,
  });
}

describe("Soroi Git webhook", () => {
  it("links a merge request and moves its issue to review, then done", async () => {
    const workspace = randomUUID();
    await ensureWorkspaceSetup(workspace, "Web");
    const { teams } = await workspaceOverview(workspace);
    await createIssue(workspace, randomUUID(), {
      teamId: teams[0]?.id ?? "",
      title: "Cart total is wrong",
      description: "",
      priority: 0,
      assigneeId: null,
      labelIds: [],
    });
    await newWebhookSecret(workspace);
    const { secret } = await webhookSettings(workspace);

    const forged = await handleGitWebhook(
      delivery("wrong", "opened", "open"),
      workspace,
    );
    expect(forged.status).toBe(401);

    await handleGitWebhook(delivery(secret ?? "", "opened", "open"), workspace);
    const opened = await issueByRef(workspace, "WEB-1");
    expect(opened.mergeRequests.map((m) => m.state)).toEqual(["open"]);
    const { states } = await workspaceOverview(workspace);
    const nameOf = (id: string) => states.find((s) => s.id === id)?.name;
    expect(nameOf(opened.stateId)).toBe("In Review");
    expect(opened.events.at(-1)?.actorId).toBe(GIT_ACTOR_ID);

    await handleGitWebhook(
      delivery(secret ?? "", "merged", "merged"),
      workspace,
    );
    const merged = await issueByRef(workspace, "WEB-1");
    expect(merged.mergeRequests.map((m) => m.state)).toEqual(["merged"]);
    expect(nameOf(merged.stateId)).toBe("Done");
  });
});
