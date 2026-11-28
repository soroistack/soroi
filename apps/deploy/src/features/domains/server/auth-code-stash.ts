// Holds a transfer auth code in memory for the one request that confirms and runs the transfer
// plan (domains.confirmTransfer). Dokkr never stores the code: it is not in the operation input,
// the plan, the result, the audit log or a table. The key is the plan ID.
const codes = new Map<string, string>();

export function stashAuthCode(planId: string, authCode: string) {
  codes.set(planId, authCode);
}

// Returns the code once and forgets it.
export function takeAuthCode(planId: string) {
  const code = codes.get(planId) ?? null;
  codes.delete(planId);
  return code;
}

export function dropAuthCode(planId: string) {
  codes.delete(planId);
}
