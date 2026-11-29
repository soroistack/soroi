import type { DbOrTx } from "~/platform/db";
import {
  findIdentityWorkspacesByName,
  findUserByEmail,
  getIdentityWorkspace,
  isSoroiId,
  membershipsOf,
} from "~/features/accounts/server/service";
import { setQuotaOverride } from "~/features/billing/server/service";
import { enableWorkspace } from "~/features/workspaces/server/service";

// The owner pays Hetzner directly. These limits only stop a runaway loop; Hetzner's project limits apply too.
export const OWNER_QUOTA = {
  servers: 25,
  dedicatedCpu: true,
  volumeGb: 5000,
  managedDatabases: 5,
  primaryIpv4: 25,
  loadBalancers: 5,
};

const SCRIPT_ACTOR = {
  type: "system" as const,
  id: null,
  label: "workspace:enable",
};

interface Choice {
  id: string;
  name: string;
}

export type EnableTarget =
  | { ok: true; workspace: Choice }
  | { ok: false; reason: "not_found"; message: string }
  | { ok: false; reason: "ambiguous"; message: string; choices: Choice[] };

// Finds the Soroi workspace from an owner's e-mail, a workspace id or an exact workspace name.
export async function findEnableTarget(target: string): Promise<EnableTarget> {
  const value = target.trim();
  if (value.includes("@")) {
    const user = await findUserByEmail(value);
    if (!user) {
      return {
        ok: false,
        reason: "not_found",
        message: `No Soroi user ${value}.`,
      };
    }
    const owned = (await membershipsOf(user.id)).filter(
      (membership) => membership.role === "owner",
    );
    const choices = owned.map((membership) => ({
      id: membership.workspaceId,
      name: membership.workspaceName,
    }));
    const [only] = choices;
    if (!only) {
      return {
        ok: false,
        reason: "not_found",
        message: `${value} owns no Soroi workspace.`,
      };
    }
    if (choices.length > 1) {
      return {
        ok: false,
        reason: "ambiguous",
        message: `${value} owns ${choices.length} workspaces. Name one.`,
        choices,
      };
    }
    return { ok: true, workspace: only };
  }
  if (isSoroiId(value)) {
    const workspace = await getIdentityWorkspace(value);
    return workspace
      ? { ok: true, workspace }
      : {
          ok: false,
          reason: "not_found",
          message: `No Soroi workspace ${value}.`,
        };
  }
  const named = await findIdentityWorkspacesByName(value);
  const [only] = named;
  if (!only) {
    return {
      ok: false,
      reason: "not_found",
      message: `No Soroi workspace "${value}".`,
    };
  }
  if (named.length > 1) {
    return {
      ok: false,
      reason: "ambiguous",
      message: `${named.length} workspaces are called "${value}". Use an id.`,
      choices: named,
    };
  }
  return { ok: true, workspace: only };
}

// Turns Deploy on for one Soroi workspace and gives it the owner quota. Safe to run again.
// Without this, a Soroi sign-up sees "Deploy is not enabled" and cannot spend the owner's Hetzner token.
export async function enableDeploy(db: DbOrTx, target: string) {
  const found = await findEnableTarget(target);
  if (!found.ok) return found;
  const result = await enableWorkspace(db, found.workspace);
  await setQuotaOverride(db, {
    workspace: { id: result.workspace.id, name: result.workspace.name },
    override: OWNER_QUOTA,
    actor: SCRIPT_ACTOR,
  });
  return { ok: true as const, ...result };
}
