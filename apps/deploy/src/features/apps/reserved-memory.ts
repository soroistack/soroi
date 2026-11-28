import type { AppResourceMode } from "~/features/apps/apps";
import { SYSTEM_RESERVE_MB } from "~/features/app-databases/app-databases";

export interface ReservedMemoryInput {
  serverMemoryMb: number;
  apps: readonly { resourceMode: AppResourceMode; memoryMb: number }[];
  postgresMb: number;
}

// Only reserved apps hold memory back. Auto apps share what is left, so they never count.
export function reservedMemory(input: ReservedMemoryInput) {
  const appsMb = input.apps.reduce(
    (sum, app) => sum + (app.resourceMode === "reserved" ? app.memoryMb : 0),
    0,
  );
  const freeMb =
    input.serverMemoryMb - SYSTEM_RESERVE_MB - input.postgresMb - appsMb;
  return {
    totalMb: input.serverMemoryMb,
    systemMb: SYSTEM_RESERVE_MB,
    postgresMb: input.postgresMb,
    appsMb,
    freeMb,
    fits: freeMb >= 0,
  };
}
