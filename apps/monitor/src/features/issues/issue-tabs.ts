export const ISSUE_TABS = ["inbox", "resolved", "ignored"] as const;
export type IssueTab = (typeof ISSUE_TABS)[number];
