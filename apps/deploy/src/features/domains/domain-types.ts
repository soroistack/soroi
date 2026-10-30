import type { inferRouterOutputs } from "@trpc/server";
import type { AppRouter } from "~/platform/root-router";

type Outputs = inferRouterOutputs<AppRouter>;

export type SearchResult = Outputs["domains"]["search"][number];
export type RegistrationRow = Outputs["domains"]["registrations"][number];
export type ZoneRegistration = NonNullable<
  Outputs["domains"]["registrationForZone"]
>;
