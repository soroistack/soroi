import type { LaunchRequest } from "~/features/landing/launch-prompt";
import { findLocation } from "~/features/locations/locations";
import {
  DEFAULT_LOCATION,
  nearestLocation,
} from "~/features/projects/projects";

// Example selling prices in Falkenstein and Helsinki, excluding VAT. The landing has no backend,
// so they are fixed here. demo-plan.test.ts checks them against billing's quote functions.
export const EXAMPLE_PRICES = {
  // CX23: 2 vCPU, 4 GB memory, with backups, IPv4 and IPv6.
  smallServerCents: 707,
  // The "small" database preset: its own CX23 with IPv4 and IPv6, plus a 20 GB volume.
  smallDatabaseCents: 737,
  // A 20 GB volume.
  extraDisk20GbCents: 138,
} as const;

// Example prices exist for these locations only. Visitors elsewhere see Falkenstein.
const EXAMPLE_LOCATIONS = new Set<string>(["fsn1", "nbg1", "hel1"]);

// A documentation address (RFC 5737). The demo shows it when the prompt has no domain.
export const EXAMPLE_SERVER_IP = "203.0.113.24";

export function demoLocation(timeZone: string | null | undefined) {
  const code = nearestLocation(timeZone);
  return EXAMPLE_LOCATIONS.has(code) ? code : DEFAULT_LOCATION;
}

export interface DemoStep {
  id: "server" | "database" | "domain" | "deploy";
  title: string;
  detail: string;
  monthlyCents: number;
}

const GIT_LABELS = { github: "GitHub", gitlab: "GitLab" } as const;

export function buildDemoPlan(request: LaunchRequest, locationCode: string) {
  const location = findLocation(locationCode) ?? findLocation(DEFAULT_LOCATION);
  const where = location ? `${location.city}, ${location.country}` : "";
  const steps: DemoStep[] = [
    {
      id: "server",
      title: `Small server in ${where}`,
      detail: "2 vCPU, 4 GB memory, daily backups, firewall and your SSH key.",
      monthlyCents: EXAMPLE_PRICES.smallServerCents,
    },
  ];
  const notes: string[] = [];

  if (request.database === "postgres") {
    steps.push({
      id: "database",
      title: "Postgres database",
      detail:
        "Its own small server with 20 GB, continuous backups and point-in-time restore.",
      monthlyCents: EXAMPLE_PRICES.smallDatabaseCents,
    });
  } else if (request.database === "mysql") {
    notes.push(
      "You asked for MySQL. Soroi Deploy manages Postgres today, so this plan leaves the database out.",
    );
  }

  if (request.domain) {
    steps.push({
      id: "domain",
      title: `Domain ${request.domain}`,
      detail:
        "Soroi Deploy buys it if it is free, or uses the one you own. It hosts the DNS and points it and www at the server. HTTPS certificate included.",
      monthlyCents: 0,
    });
  } else {
    notes.push(
      "No domain in the request. The app answers on the server's IP address until you add one.",
    );
  }

  const git = request.gitProvider ? GIT_LABELS[request.gitProvider] : "Git";
  steps.push({
    id: "deploy",
    title: `Deploy from ${git} on every push`,
    detail: `${request.repo ? `${request.repo}, branch main. ` : ""}Builds from your Dockerfile, or detects Node, PHP, Python, Go or static files.`,
    monthlyCents: 0,
  });

  return {
    appName: request.appName,
    steps,
    notes,
    monthlyCents: steps.reduce((sum, step) => sum + step.monthlyCents, 0),
    liveUrl: request.domain
      ? `https://${request.domain}`
      : `http://${EXAMPLE_SERVER_IP}`,
  };
}

export type DemoPlan = ReturnType<typeof buildDemoPlan>;

// The scripted sequence in milliseconds. "plan" runs after submit, "launch" after the launch button.
export const DEMO_TIMING = {
  planning: 1100,
  stepGap: 320,
  priceDelay: 200,
  buttonDelay: 900,
  launchStep: 700,
  launchStepDone: 520,
} as const;

export type DemoEvent =
  | { at: number; type: "step"; index: number }
  | { at: number; type: "price" }
  | { at: number; type: "ready" }
  | { at: number; type: "running"; index: number }
  | { at: number; type: "done"; index: number }
  | { at: number; type: "live" };

export function planTimeline(stepCount: number): DemoEvent[] {
  const events: DemoEvent[] = [];
  for (let index = 0; index < stepCount; index += 1) {
    events.push({
      at: DEMO_TIMING.planning + index * DEMO_TIMING.stepGap,
      type: "step",
      index,
    });
  }
  const price =
    DEMO_TIMING.planning +
    Math.max(0, stepCount - 1) * DEMO_TIMING.stepGap +
    DEMO_TIMING.priceDelay;
  events.push({ at: price, type: "price" });
  events.push({ at: price + DEMO_TIMING.buttonDelay, type: "ready" });
  return events;
}

export function launchTimeline(stepCount: number): DemoEvent[] {
  const events: DemoEvent[] = [];
  for (let index = 0; index < stepCount; index += 1) {
    const at = index * DEMO_TIMING.launchStep;
    events.push({ at, type: "running", index });
    events.push({ at: at + DEMO_TIMING.launchStepDone, type: "done", index });
  }
  events.push({ at: stepCount * DEMO_TIMING.launchStep, type: "live" });
  return events;
}
