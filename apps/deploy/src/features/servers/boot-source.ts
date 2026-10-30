import type { BootSnapshot } from "~/features/servers/server-outputs";

export type BootSource =
  | { kind: "image"; image: string | null }
  | { kind: "snapshot"; snapshotId: string | null };

// Why a snapshot cannot boot the chosen server type. Null when it can.
export function snapshotMismatch(
  snapshot: BootSnapshot,
  architecture: "x86" | "arm",
  diskGb: number | null,
) {
  if (snapshot.architecture !== architecture) {
    return `Made on ${snapshot.architecture === "arm" ? "Arm" : "x86"}. Pick a ${snapshot.architecture === "arm" ? "Arm" : "x86"} server type.`;
  }
  if (diskGb !== null && snapshot.diskSizeGb > diskGb) {
    return `Needs a ${snapshot.diskSizeGb} GB disk. Pick a larger server type.`;
  }
  return null;
}
