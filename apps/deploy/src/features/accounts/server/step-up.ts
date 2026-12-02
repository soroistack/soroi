import { RECENT_MS } from "@soroi/auth";
import { TRPCError } from "@trpc/server";

// A stolen session cookie, or a bug in another Soroi app that shares it, must not be enough to
// approve a plan or read a secret. These procedures need a sign-in or re-authentication at
// Soroi Account in the last 15 minutes. A test checks that new ones like them are listed.
const SENSITIVE_PATHS = new Set([
  "operations.approve",
  "domains.confirmTransfer",
  "domains.revealAuthCode",
  "databases.revealCredentials",
  "appDatabases.reveal",
  "storageBoxes.revealPassword",
  "apps.createDeployToken",
  "apps.createCiToken",
  "apps.setCiTokenApps",
  "operations.approveMany",
]);

export function needsStepUp(path: string) {
  // `<feature>.confirm` approves and runs the person's own pending plan (createPlanProcedures).
  return path.endsWith(".confirm") || SENSITIVE_PATHS.has(path);
}

const STEP_UP = "StepUpRequired";

export function isStepUpRequired(error: TRPCError) {
  return error.cause?.name === STEP_UP;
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
  throw new TRPCError({
    code: "PRECONDITION_FAILED",
    message: "Confirm it is you in Soroi Account, then try again.",
    cause: Object.assign(new Error(STEP_UP), { name: STEP_UP }),
  });
}
