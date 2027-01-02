import type { IssueListItem } from "~/features/issues/issue-types";
import { issue, PROJECT } from "~/features/landing/demo-bakery";

const HOUR = 3_600_000;

export const NOW = new Date("2026-06-27T11:02:00Z");

const hoursAgo = (hours: number) => new Date(NOW.getTime() - hours * HOUR);

const quiet = {
  culprit: null,
  level: "error" as const,
  status: "new" as const,
  environments: ["production"],
  request: null,
  firstRelease: null,
};

export const orderIssue = (events: number, fixed: boolean): IssueListItem => ({
  ...quiet,
  ...issue,
  id: 41,
  projectId: PROJECT,
  projectName: PROJECT,
  status: fixed ? "resolved" : "new",
  request: "GET /tellimus",
  firstSeen: NOW,
  lastSeen: NOW,
  eventCount: events,
  userCount: Math.ceil(events * 0.6),
  hourly: Array.from({ length: 24 }, (_, hour) => (hour === 23 ? events : 0)),
});

export const olderIssues: IssueListItem[] = [
  {
    ...quiet,
    id: 40,
    projectId: "stock-count",
    projectName: "stock-count",
    title: "KeyError",
    subtitle: "'rye_flour'",
    firstSeen: hoursAgo(5),
    lastSeen: hoursAgo(2),
    eventCount: 6,
    userCount: 1,
    hourly: Array.from({ length: 24 }, (_, hour) =>
      hour === 18 ? 4 : hour === 21 ? 2 : 0,
    ),
  },
  {
    ...quiet,
    id: 38,
    projectId: "till",
    projectName: "till",
    title: "PrinterError",
    subtitle: "Out of paper",
    firstSeen: hoursAgo(50),
    lastSeen: hoursAgo(9),
    eventCount: 12,
    userCount: 3,
    hourly: Array.from({ length: 24 }, (_, hour) =>
      hour > 11 && hour < 15 ? hour - 11 : 0,
    ),
  },
];
