// What a workspace member may change. Owners and admins may change everything, and everyone in the
// workspace sees everything. A change that is not listed here needs an owner or admin.

export const MANAGERS_ONLY =
  "Only owners and admins of this workspace can do this.";

const MEMBER_OPERATIONS = new Set([
  "app.deploy",
  "app.restart",
  "app.rollback",
]);

// Only the person who planned a transfer can run it, because they enter the domain's auth code.
// So nobody could approve it for a member.
const NEVER_ASKED = new Set(["domain.transfer_in"]);

// The operations engine applies memberAccess to `<feature>.plan` and `operations.*`.
// The refresh and export procedures are mutations, but they only read.
const MEMBER_MUTATIONS = new Set([
  "operations.approve",
  "operations.execute",
  "operations.reject",
  "certificates.refresh",
  "dns.exportZonefile",
  "dns.refresh",
  "servers.refresh",
  "storageBoxes.refresh",
]);

export function memberMayCall(mutationPath: string) {
  return mutationPath.endsWith(".plan") || MEMBER_MUTATIONS.has(mutationPath);
}

// run: like an owner or admin. ask: the plan waits for one of them. refuse: no plan is made.
export type MemberAccess = "run" | "ask" | "refuse";

// A sensitive deploy names its own commit. GitHub also serves the commits of forks, so it could
// run code from outside the app's branch with the app's secrets.
export function memberAccess(
  operation: string,
  plan: { paid: boolean; destructive: boolean; sensitive?: string | boolean },
): MemberAccess {
  if (plan.paid || plan.destructive) {
    return NEVER_ASKED.has(operation) ? "refuse" : "ask";
  }
  if (!MEMBER_OPERATIONS.has(operation)) return "refuse";
  return plan.sensitive ? "ask" : "run";
}
