// SPEC.md "Local copy and unlock": daily unlock uses biometrics; the master password is needed
// after a restart and every 14 days.

export const PASSWORD_EVERY_MS = 14 * 24 * 60 * 60 * 1000;
/** Boot times read at different moments differ by clock drift. More than this means a restart. */
const BOOT_SLACK_MS = 60_000;

export type UnlockRecord = {
  /** When the master password last opened the vault on this phone. */
  passwordAt: number;
  /** The phone's boot time then. 0 when unknown. */
  bootTime: number;
};

export type PasswordReason = "first" | "restart" | "expired" | "biometrics-off";

/** Why the master password is needed now, or null when Face ID or a fingerprint may open the vault. */
export function passwordReason(
  record: UnlockRecord | null,
  now: { time: number; bootTime: number },
  biometricsOn: boolean,
): PasswordReason | null {
  if (!record) return "first";
  if (!biometricsOn) return "biometrics-off";
  if (
    now.time - record.passwordAt > PASSWORD_EVERY_MS ||
    now.time < record.passwordAt
  ) {
    return "expired";
  }
  if (!record.bootTime || !now.bootTime) return "restart";
  if (Math.abs(now.bootTime - record.bootTime) > BOOT_SLACK_MS)
    return "restart";
  return null;
}

export const PASSWORD_REASONS: Record<PasswordReason, string> = {
  first: "Enter your master password once on this phone.",
  restart: "Your phone restarted. Enter your master password.",
  expired: "It has been 14 days. Enter your master password.",
  "biometrics-off": "Enter your master password.",
};
