import { createHmac, randomUUID } from "node:crypto";
import { afterAll, describe, expect, it } from "vitest";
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

const commit = {
  id: "9f2c4e1a7b3d5f6e8a0c2b4d6f8e0a1c3b5d7f9e",
  message: "fix: round the cart total (WEB-1)\n\nUses cents everywhere.",
  url: "https://github.com/kaarel/shop/commit/9f2c4e1",
  author: { name: "Kaarel", email: "k@example.com" },
};
const other = { ...commit, id: "1b", message: "chore: bump deps" };

// GitHub's push event shape.
function push(secret: string, ref: string, deleted = false) {
  const body = JSON.stringify({
    ref,
    deleted,
    commits: deleted ? [] : [commit, other],
    repository: { full_name: "kaarel/shop" },
  });
  return new Request("http://issues.test/api/git/x", {
    method: "POST",
    headers: {
      "x-github-event": "push",
      "x-hub-signature-256": `sha256=${createHmac("sha256", secret).update(body).digest("hex")}`,
    },
    body,
  });
}

describe("git webhook", () => {
  it("lists commits that name an issue with their branches", async () => {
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
    const secret = (await webhookSettings(workspace)).secret ?? "";

    expect(
      (await handleGitWebhook(push("wrong", "refs/heads/main"), workspace))
        .status,
    ).toBe(401);

    await handleGitWebhook(push(secret, "refs/heads/web-1-cart"), workspace);
    await handleGitWebhook(push(secret, "refs/heads/main"), workspace);
    await handleGitWebhook(
      push(secret, "refs/heads/web-1-cart", true),
      workspace,
    );

    const found = await issueByRef(workspace, "WEB-1");
    expect(
      found.commits.map((c) => ({ subject: c.subject, branches: c.branches })),
    ).toEqual([
      { subject: "fix: round the cart total (WEB-1)", branches: ["main"] },
    ]);
  });
});
