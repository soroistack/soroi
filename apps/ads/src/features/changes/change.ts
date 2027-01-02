import type { CampaignStatus } from "~/features/platforms/platform";

export const CHANGE_STATUSES = [
  "proposed",
  "applied",
  "rejected",
  "failed",
] as const;
export type ChangeStatus = (typeof CHANGE_STATUSES)[number];

export type AdDraft = {
  headline: string;
  body: string;
  cta: string;
  link: string;
  postId: string | null;
  postTitle: string | null;
};

export type BoostDraft = {
  postId: string;
  text: string;
  dailyBudget: number;
  days: number;
};

export const CHANGE_KINDS = ["budget", "status", "ad", "boost"] as const;

export type ChangeValue =
  | { kind: "budget"; dailyBudget: number }
  | { kind: "status"; status: CampaignStatus }
  | ({ kind: "ad" } & AdDraft)
  | ({ kind: "boost" } & BoostDraft);

export type ChangeKind = ChangeValue["kind"];
