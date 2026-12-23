import assert from "node:assert/strict";
import { test } from "node:test";
import type { AccessLevel, AgentTarget } from "@soroi/mcp";
import type { WorkspaceAccess } from "~/features/mcp/server/access";
import { AGENT_TARGETS } from "@soroi/mcp";
import {
  connectionAccess,
  pickWorkspace,
  prefixTool,
  widestAccess,
} from "~/features/mcp/server/routing";

function workspace(
  id: string,
  name: string,
  levels: Partial<Record<AgentTarget, AccessLevel>>,
): WorkspaceAccess {
  const apps = Object.fromEntries(
    AGENT_TARGETS.map((app) => [app, levels[app] ?? "off"]),
  ) as Record<AgentTarget, AccessLevel>;
  return { workspaceId: id, workspaceName: name, apps };
}

const acme = workspace("w-acme", "Acme", { deploy: "write", design: "read" });
const home = workspace("w-home", "Home", { deploy: "read" });

test("the only open workspace is picked without an argument", () => {
  assert.deepEqual(pickWorkspace([acme, home], "design", undefined), {
    ok: true,
    workspaceId: "w-acme",
    level: "read",
  });
});

test("several open workspaces need the argument", () => {
  const pick = pickWorkspace([acme, home], "deploy", undefined);
  assert.equal(pick.ok, false);
  assert.match(pick.ok ? "" : pick.message, /"Acme", "Home"/);
});

test("the argument matches a name in any case or an id", () => {
  assert.deepEqual(pickWorkspace([acme, home], "deploy", "home"), {
    ok: true,
    workspaceId: "w-home",
    level: "read",
  });
  assert.equal(pickWorkspace([acme, home], "deploy", "w-acme").ok, true);
});

test("an app that is off in the named workspace is refused", () => {
  const pick = pickWorkspace([acme, home], "design", "Home");
  assert.equal(pick.ok, false);
  assert.match(pick.ok ? "" : pick.message, /turned off/);
});

test("an unknown workspace is refused", () => {
  assert.equal(pickWorkspace([acme], "deploy", "Other").ok, false);
});

test("widest access lists write tools when one workspace allows changes", () => {
  assert.deepEqual(widestAccess([home, acme], "deploy"), {
    level: "write",
    workspaceId: "w-acme",
  });
  assert.equal(widestAccess([home, acme], "git"), null);
});

const listApps = {
  name: "list_apps",
  description: "Lists apps.",
  inputSchema: {
    type: "object" as const,
    properties: { q: { type: "string" } },
    required: ["q"],
  },
};

test("prefixed tools keep their schema and get a workspace argument", () => {
  const tool = prefixTool("deploy", listApps, true);
  assert.equal(tool.name, "deploy_list_apps");
  assert.equal(tool.description, "Soroi Deploy: Lists apps.");
  assert.deepEqual(tool.inputSchema.required, ["q"]);
  assert.ok(tool.inputSchema.properties?.workspace);
  assert.ok(tool.inputSchema.properties?.q);
});

test("tools of a one-workspace agent have no workspace argument", () => {
  const tool = prefixTool("deploy", listApps, false);
  assert.equal(tool.name, "deploy_list_apps");
  assert.deepEqual(tool.inputSchema, listApps.inputSchema);
});

test("an agent with a picked workspace reaches only that one", () => {
  assert.deepEqual(connectionAccess([acme, home], "w-home"), [home]);
  assert.deepEqual(connectionAccess([acme, home], "w-gone"), []);
  assert.deepEqual(connectionAccess([acme, home], null), [acme, home]);
  const pick = pickWorkspace(
    connectionAccess([acme, home], "w-home"),
    "deploy",
    undefined,
  );
  assert.deepEqual(pick, { ok: true, workspaceId: "w-home", level: "read" });
});
