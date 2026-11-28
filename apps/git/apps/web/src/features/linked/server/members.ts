import type { Viewer } from "~/features/accounts/accounts";
import type { MemberInput } from "~/features/linked/server/provider";
import type { Role } from "~/features/repos/repos";
import type { Failure, Repo } from "~/features/repos/server/service";
import { memberRoles } from "~/features/linked/linked";
import { actingAccount, goneMessage } from "~/features/linked/server/accounts";
import { providerOps } from "~/features/linked/server/ops";
import { roleAtLeast } from "~/features/repos/repos";

// Collaborators on GitHub and members on GitLab are accounts on the provider. PlainGit's repo admins
// manage them here, and the provider checks that the acting account may.

const fail = (status: Failure["status"], message: string): Failure => ({
  ok: false,
  status,
  message,
});

async function ops(repo: Repo, role: Role, viewer: Viewer) {
  if (!repo.linkProvider) return fail(400, "This repository is not linked");
  if (!roleAtLeast(role, "admin")) return fail(403, "You do not have access");
  const acting = await actingAccount(repo, viewer);
  if (!acting) return fail(400, goneMessage(repo));
  return {
    ok: true as const,
    acting,
    ops: providerOps(acting.account, {
      path: repo.linkPath,
      projectId: repo.linkProjectId,
    }),
  };
}

export async function listMembers(repo: Repo, role: Role, viewer: Viewer) {
  const a = await ops(repo, role, viewer);
  if (!a.ok) return a;
  const res = await a.ops.members();
  if (!res.ok) return res;
  return {
    ok: true as const,
    members: res.data,
    actingAs: a.acting.account.login,
  };
}

export async function setMember(
  repo: Repo,
  role: Role,
  viewer: Viewer,
  input: MemberInput,
) {
  const a = await ops(repo, role, viewer);
  if (!a.ok) return a;
  const roles = memberRoles[a.acting.account.provider];
  if (!roles.some((r) => r.value === input.role))
    return fail(400, `Pick a role: ${roles.map((r) => r.label).join(", ")}`);
  return a.ops.setMember(input);
}

export async function removeMember(
  repo: Repo,
  role: Role,
  viewer: Viewer,
  input: { id: string; invitationId: number },
) {
  const a = await ops(repo, role, viewer);
  if (!a.ok) return a;
  return a.ops.removeMember(input);
}
