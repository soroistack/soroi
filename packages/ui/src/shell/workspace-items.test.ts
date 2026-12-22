import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  busiestOtherWorkspace,
  workspaceItemLabel,
  workspaceWithItems,
} from "./workspace-items.ts";

const issues = { one: "open issue", other: "open issues" };

describe("workspaceItemLabel", () => {
  it("names zero, one and many", () => {
    assert.equal(workspaceItemLabel(0, issues), "No open issues");
    assert.equal(workspaceItemLabel(1, issues), "1 open issue");
    assert.equal(workspaceItemLabel(11, issues), "11 open issues");
  });
});

describe("workspaceWithItems", () => {
  const workspaces = [
    { id: "personal", name: "Personal", itemCount: 0 },
    { id: "side", name: "Side", itemCount: 2 },
    { id: "acme", name: "Acme", itemCount: 11 },
  ];

  it("points from an empty workspace to the fullest other one", () => {
    assert.equal(workspaceWithItems(workspaces, "personal")?.id, "acme");
  });

  it("stays quiet when the current workspace has items", () => {
    assert.equal(workspaceWithItems(workspaces, "side"), null);
  });

  it("stays quiet when the app sends no counts", () => {
    const plain = workspaces.map(({ id, name }) => ({ id, name }));
    assert.equal(workspaceWithItems(plain, "personal"), null);
  });

  it("stays quiet when every workspace is empty", () => {
    const empty = workspaces.map((w) => ({ ...w, itemCount: 0 }));
    assert.equal(workspaceWithItems(empty, "personal"), null);
  });

  it("points at unread elsewhere even when the current workspace has some", () => {
    assert.equal(busiestOtherWorkspace(workspaces, "side")?.id, "acme");
    assert.equal(busiestOtherWorkspace(workspaces, "acme")?.id, "side");
  });
});
