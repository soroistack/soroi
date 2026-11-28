import type { inferRouterOutputs } from "@trpc/server";
import type { AppRouter } from "~/platform/root-router";

type Outputs = inferRouterOutputs<AppRouter>;

export type BucketRowView = Outputs["buckets"]["list"]["buckets"][number];
export type AppBucketView = Outputs["buckets"]["forApp"];
