import type { inferRouterOutputs } from "@trpc/server";
import type { AppRouter } from "~/platform/root-router";

type Outputs = inferRouterOutputs<AppRouter>;
export type PipelineView = Outputs["pipelines"]["get"]["pipeline"];
export type JobView = PipelineView["jobs"][number];
export type RunnersView = Outputs["runners"]["view"];
export type RunnerView = RunnersView["runners"][number];
export type ProjectRef = RunnersView["projects"][number];
export type Usage = RunnersView["usage"];

export type JobState = JobView["state"];
export type PipelineState = PipelineView["state"];

const liveStates: string[] = ["created", "pending", "running"];
export const isLive = (state: string) => liveStates.includes(state);

// How long something ran, like "1m 12s". A running item counts up to now.
export function duration(
  start: number | null,
  end: number | null,
  now: number,
) {
  if (!start) return "";
  const secs = Math.max(0, (end ?? Math.floor(now / 1000)) - start);
  if (secs < 60) return `${secs}s`;
  const m = Math.floor(secs / 60);
  if (m < 60) return `${m}m ${secs % 60}s`;
  return `${Math.floor(m / 60)}h ${m % 60}m`;
}

export function shortRef(ref: string) {
  return ref.replace(/^refs\/(heads|tags)\//, "");
}
