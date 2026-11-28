import type { inferRouterOutputs } from "@trpc/server";
import type { AppRouter } from "~/platform/root-router";

type SnapshotsOutput = inferRouterOutputs<AppRouter>["snapshots"];

export type SnapshotRow = SnapshotsOutput["list"]["snapshots"][number];
export type SnapshotServer = SnapshotsOutput["servers"][number];
