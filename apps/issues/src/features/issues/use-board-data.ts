import type { inferRouterOutputs } from "@trpc/server";
import type { AppRouter } from "~/platform/root-router";
import { useMemo } from "react";
import { useSuspenseQuery } from "@tanstack/react-query";
import { useTRPC } from "~/platform/trpc-client";

type Outputs = inferRouterOutputs<AppRouter>;
export type Overview = Outputs["workspaces"]["overview"];
export type Card = Outputs["issues"]["board"][number];
export type IssueDetail = Outputs["issues"]["get"];
export type Member = Overview["members"][number];
export type State = Overview["states"][number];
export type Label = Overview["labels"][number];
export type Team = Overview["teams"][number];

// Changes arrive live (useLiveBoard). The poll only catches what a broken live connection missed.
const POLL_MS = 60_000;

export function useBoardData() {
  const trpc = useTRPC();
  const { data: overview } = useSuspenseQuery({
    ...trpc.workspaces.overview.queryOptions(),
    refetchInterval: POLL_MS,
  });
  const { data: cards } = useSuspenseQuery({
    ...trpc.issues.board.queryOptions(),
    refetchInterval: POLL_MS,
  });
  const lookup = useMemo(() => lookupsOf(overview), [overview]);
  return { overview, cards, lookup };
}

export function lookupsOf(overview: Overview) {
  return {
    member: new Map(overview.members.map((m) => [m.id, m])),
    label: new Map(overview.labels.map((l) => [l.id, l])),
    state: new Map(overview.states.map((s) => [s.id, s])),
    team: new Map(overview.teams.map((t) => [t.id, t])),
  };
}

export type Lookups = ReturnType<typeof lookupsOf>;
