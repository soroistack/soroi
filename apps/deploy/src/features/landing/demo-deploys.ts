import type { AppDeploymentPage } from "~/features/apps/components/app-detail-types";
import type { LogLine } from "~/features/apps/components/deploy-log";

export type DemoDeploy = AppDeploymentPage["items"][number];
export type DemoLine = Omit<LogLine, "id">;

export const DEMO_DOMAIN = "pood.tammevosu.ee";
export const DEMO_SERVER = "vosu-1";

// Friday 18 December 2026, 16:52 in Estonia.
export const DEMO_NOW = new Date("2026-12-18T14:52:00Z");

const HOUR = 3_600_000;
const APP = "pood";

export function demoDeploy(
  input: Pick<DemoDeploy, "number" | "status"> &
    Partial<DemoDeploy> & { hoursAgo?: number; seconds?: number },
): DemoDeploy {
  const { hoursAgo = 0, seconds, ...fields } = input;
  const createdAt = new Date(DEMO_NOW.getTime() - hoursAgo * HOUR);
  return {
    id: String(input.number),
    appId: APP,
    trigger: "push",
    branch: "main",
    commitSha: null,
    commitMessage: null,
    commitAuthor: null,
    image: null,
    sourceImage: null,
    rollbackOfId: null,
    rollbackOfNumber: null,
    error: null,
    logTruncated: false,
    createdAt,
    startedAt: createdAt,
    finishedAt: null,
    durationMs: seconds === undefined ? null : seconds * 1000,
    ...fields,
  };
}

// The commit that travels down the page.
export const cheese = demoDeploy({
  number: 42,
  status: "live",
  commitSha: "4e1b7c9a20d3f86b5e0c71d94a2f3b8e6c5d1a07",
  commitMessage: "Add smoked cheese to the shop",
  commitAuthor: "Liis Tamm",
  image: APP,
  seconds: 48,
});

export const saturdays = demoDeploy({
  number: 41,
  status: "superseded",
  commitSha: "b70d2e58c1f94a36e7d80b2c5f1a9e34d6c8b012",
  commitMessage: "Show the Saturday opening hours",
  commitAuthor: "Jaan Tamm",
  image: APP,
  hoursAgo: 52,
  seconds: 44,
});

// Its image is gone: the server keeps the live version and one before it.
export const potatoes = demoDeploy({
  number: 40,
  status: "superseded",
  commitSha: "19ac6f03e8b25d7f4c90a1e6b3d8572f0e4c9ab6",
  commitMessage: "Sell potatoes in 10 kg bags",
  commitAuthor: "Liis Tamm",
  hoursAgo: 121,
  seconds: 51,
});

export const sauna = demoDeploy({
  number: 1,
  status: "live",
  commitSha: "c3f8a15e7b9d204f6a1e8c5b0d72943ef61b8a4c",
  commitMessage: "Book the smoke sauna online",
  commitAuthor: "Jaan Tamm",
  seconds: 61,
});

export const say = (
  stream: DemoLine["stream"],
  text: string,
  tone: DemoLine["tone"] = null,
): DemoLine => ({ stream, text, tone });

export const switchLines = [
  say("deploy", "Checking / on port 3000"),
  say("deploy", "Traffic moved to the new version."),
];
