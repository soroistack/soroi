import type { DeploymentStatus } from "~/features/apps/apps";
import type { DemoDeploy } from "~/features/landing/demo-deploys";
import { say, switchLines } from "~/features/landing/demo-deploys";

export function heroLines({ commitSha, durationMs }: DemoDeploy) {
  return [
    say("build", `Fetching commit ${commitSha?.slice(0, 12)}`),
    say("build", "#9 added 214 packages in 7s"),
    say("build", "#11 ✓ built in 3.06s"),
    say("release", "Running the release command"),
    say("release", "1 migration applied"),
    ...switchLines,
    say("deploy", `Live in ${(durationMs ?? 0) / 1000} s`),
  ];
}

export interface HeroScene {
  // null before the push arrives.
  push: DeploymentStatus | null;
  lines: number;
  // The domain points at the new version.
  switched: boolean;
  cheese: boolean;
  pressed: boolean;
  next: DeploymentStatus | null;
}

function buildFrames() {
  let scene: HeroScene = {
    push: null,
    lines: 0,
    switched: false,
    cheese: false,
    pressed: false,
    next: null,
  };
  const frames: { ms: number; scene: HeroScene }[] = [];
  function show(change: Partial<HeroScene>, ms: number) {
    scene = { ...scene, ...change };
    frames.push({ ms, scene });
  }

  show({}, 1000);
  show({ push: "queued" }, 1300);
  show({ push: "building", lines: 1 }, 700);
  show({ lines: 2 }, 1000);
  show({ lines: 3 }, 700);
  show({ push: "releasing", lines: 4 }, 500);
  show({ lines: 5 }, 600);
  show({ lines: 6 }, 800);
  show({ lines: 7, switched: true }, 900);
  show({ push: "live", lines: 8, cheese: true }, 2400);
  show({ pressed: true }, 350);
  show({ pressed: false, next: "building" }, 1500);
  show({ next: "live" }, 1200);
  return frames;
}

export const heroFrames = buildFrames();
