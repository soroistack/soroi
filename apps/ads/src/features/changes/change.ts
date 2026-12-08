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

export type ChangeValue =
  | { kind: "budget"; dailyBudget: number }
  | { kind: "status"; status: CampaignStatus }
  | ({ kind: "ad" } & AdDraft);

export type ChangeKind = ChangeValue["kind"];
