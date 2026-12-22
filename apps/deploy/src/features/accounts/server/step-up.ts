import type { ApprovalLevel } from "~/features/workspaces/workspaces";
import { RECENT_MS } from "@soroi/auth";
import { TRPCError } from "@trpc/server";

// A stolen session cookie, or a bug in another Soroi app that shares it, must not be enough to
// read a secret, make a token or loosen approvals. These procedures need a sign-in or
// re-authentication at Soroi Account in the last 15 minutes. A test checks that new ones like
// them are listed.
const SENSITIVE_PATHS = new Set([
  "domains.revealAuthCode",
  "databases.revealCredentials",
  "appDatabases.reveal",
  "storageBoxes.revealPassword",
  "apps.createDeployToken",
  "apps.createCiToken",
  "apps.setCiTokenApps",
  "workspaces.setApprovalLevel",
]);

// Procedures that approve a plan. The workspace's approval level decides their check
// (assertApprovalStepUp).
const APPROVAL_PATHS = new Set([
  "operations.approve",
  "operations.approveMany",
  "domains.confirmTransfer",
]);

export function needsStepUp(path: string) {
  return SENSITIVE_PATHS.has(path);
}

export function isApprovalPath(path: string) {
  // `<feature>.confirm` approves and runs the person's own pending plan (createPlanProcedures).
  return path.endsWith(".confirm") || APPROVAL_PATHS.has(path);
}

const STEP_UP = "StepUpRequired";

export function isStepUpRequired(error: TRPCError) {
  return error.cause?.name === STEP_UP;
}

function stepUpRequired() {
  return new TRPCError({
    code: "PRECONDITION_FAILED",
    message: "Confirm it is you in Soroi Account, then try again.",
    cause: Object.assign(new Error(STEP_UP), { name: STEP_UP }),
  });
}

export function assertRecentSignIn(
  session: { reauthAt: Date | null },
  now = new Date(),
) {
  if (
    session.reauthAt &&
    now.getTime() - session.reauthAt.getTime() < RECENT_MS
  ) {
    return;
  }
  throw stepUpRequired();
}

// "all_2fa" wants a fresh Account check for each approval: one of the last 15 minutes that no
// approval in this session used yet. The other levels need only the session.
export function assertApprovalStepUp(
  level: ApprovalLevel,
  session: { reauthAt: Date | null },
  usedReauthAt: Date | null,
  now = new Date(),
) {
  if (level !== "all_2fa") return;
  assertRecentSignIn(session, now);
  if (
    usedReauthAt &&
    session.reauthAt &&
    session.reauthAt.getTime() <= usedReauthAt.getTime()
  ) {
    throw stepUpRequired();
  }
}
