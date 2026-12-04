import type { inferRouterOutputs } from "@trpc/server";
import type { AppRouter } from "~/platform/root-router";

type Outputs = inferRouterOutputs<AppRouter>;

export type VisibleCalendarRow =
  Outputs["calendars"]["list"]["calendars"][number];
export type AgendaData = Outputs["events"]["agenda"];
export type OccurrenceRow = AgendaData["occurrences"][number];
