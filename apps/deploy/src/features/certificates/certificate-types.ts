import type { inferRouterOutputs } from "@trpc/server";
import type { AppRouter } from "~/platform/root-router";

type Outputs = inferRouterOutputs<AppRouter>;

export type CertificateRow = Outputs["certificates"]["list"][number];
