import { z } from "zod/v4";
import { sshHostKeySchema } from "~/features/apps/host-protocol";

// Dokkr-owned Storage Boxes that hold the shared Postgres backups of app servers. Each app server
// gets its own sub-account that sees only its own folder, because tenants have root on app servers.

// Hetzner allows 100 sub-accounts per Storage Box (storage_box_types[].subaccounts_limit).
export const MAX_SUBACCOUNTS_PER_BOX = 100;
// Storage Boxes serve SFTP with OpenSSH-format keys on port 23. Port 22 needs RFC4716 keys.
export const BACKUP_SSH_PORT = 23;
// Stop placing new servers on a box once its disk is this full.
export const MAX_BOX_FILL = 0.85;

// Daily at 03:30 UTC, a week kept: a second safety net if a repository is damaged.
export const BACKUP_BOX_SNAPSHOT_PLAN = {
  maxSnapshots: 7,
  minute: 30,
  hour: 3,
  dayOfWeek: null,
  dayOfMonth: null,
};

export const BACKUP_ACCOUNT_STATUSES = ["active", "deleted"] as const;

export function backupHomeDirectory(appServerId: string) {
  if (!/^[0-9a-f-]{36}$/.test(appServerId)) {
    throw new Error("Invalid app server ID.");
  }
  return `orbit-pg/${appServerId}`;
}

// Accepts `ssh-keyscan -p 23 <host>` output or bare key lines. Comments and blank lines are skipped.
// Returns the key lines without host names, deduplicated, or the first line that is not a key.
export function parseHostKeys(
  text: string,
): { ok: true; keys: string[] } | { ok: false; line: string } {
  const keys: string[] = [];
  for (const raw of text.split("\n")) {
    const trimmed = raw.trim();
    if (trimmed === "" || trimmed.startsWith("#")) continue;
    const parts = trimmed.split(/\s+/);
    const start = parts.findIndex((part) =>
      /^(ssh-ed25519|ecdsa-sha2-nistp(256|384|521)|ssh-rsa)$/.test(part),
    );
    const key = start === -1 ? "" : `${parts[start]} ${parts[start + 1] ?? ""}`;
    if (!sshHostKeySchema.safeParse(key).success) {
      return { ok: false, line: trimmed.slice(0, 80) };
    }
    if (!keys.includes(key)) keys.push(key);
  }
  return keys.length > 0 && keys.length <= 10
    ? { ok: true, keys }
    : { ok: false, line: "" };
}

const hostKeysText = z
  .string()
  .max(20_000)
  .refine((text) => parseHostKeys(text).ok, {
    message:
      "Paste 1 to 10 host keys, e.g. the output of ssh-keyscan -p 23 uXXXXX.your-storagebox.de.",
  });

export const registerBackupBoxInput = z.object({
  projectId: z.uuid(),
  hetznerId: z.int("Enter the numeric Storage Box ID.").min(1),
  hostKeys: hostKeysText,
});

export const createBackupBoxInput = z.object({
  projectId: z.uuid(),
  name: z
    .string()
    .trim()
    .regex(/^[a-z0-9][a-z0-9-]{0,62}$/, "Use lowercase letters, digits and -."),
  type: z.string().min(1).max(32),
  location: z.string().regex(/^[a-z0-9-]{2,16}$/),
});

export const updateBackupBoxInput = z.object({
  boxId: z.uuid(),
  hostKeys: hostKeysText,
  acceptsAccounts: z.boolean(),
});

export interface BoxCandidate {
  id: string;
  location: string;
  subaccountCount: number;
  subaccountLimit: number;
  usedBytes: number;
  capacityBytes: number;
  acceptsAccounts: boolean;
  hostKeyCount: number;
}

function fill(box: BoxCandidate) {
  return Math.max(
    box.subaccountCount / Math.max(1, box.subaccountLimit),
    box.usedBytes / Math.max(1, box.capacityBytes),
  );
}

export function canTakeAccount(box: BoxCandidate) {
  return (
    box.acceptsAccounts &&
    box.hostKeyCount > 0 &&
    box.subaccountCount <
      Math.min(box.subaccountLimit, MAX_SUBACCOUNTS_PER_BOX) &&
    box.usedBytes < box.capacityBytes * MAX_BOX_FILL
  );
}

// The least-full box with a free sub-account slot. Ties go to a box in the server's location.
export function pickBackupBox<T extends BoxCandidate>(
  boxes: readonly T[],
  location: string | null,
): T | null {
  const open = boxes.filter(canTakeAccount);
  open.sort(
    (a, b) =>
      fill(a) - fill(b) ||
      Number(b.location === location) - Number(a.location === location) ||
      a.id.localeCompare(b.id),
  );
  return open[0] ?? null;
}
