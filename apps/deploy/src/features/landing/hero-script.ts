import type { DeploymentStatus } from "~/features/apps/apps";
import { say, switchLines } from "~/features/landing/demo-deploys";

export const heroLines = [
  say("build", "Fetching commit 4e1b7c9a20d3"),
  say("build", "#9 [build 3/5] RUN npm ci"),
  say("build", "#9 added 214 packages in 7s"),
  say("build", "#11 [build 5/5] RUN npm run build"),
  say("build", "#11 ✓ built in 3.06s"),
  say("release", "Running the release command"),
  say("release", "1 migration applied"),
  ...switchLines,
  say("deploy", "Live in 48 s"),
];

export interface HeroScene {
  // null before the push arrives.
  status: DeploymentStatus | null;
  // How many lines the log shows.
  lines: number;
  // The new version. It exists once it starts.
  version: "checking" | "healthy" | null;
  // The domain points at the new version.
  switched: boolean;
  old: "serving" | "stopping" | "kept";
  // What the visitor sees and does in the shop meanwhile.
  cheese: boolean;
  basket: number;
  pressed: number | null;
}

function buildFrames() {
  let scene: HeroScene = {
    status: null,
    lines: 0,
    version: null,
    switched: false,
    old: "serving",
    cheese: false,
    basket: 1,
    pressed: null,
  };
  const frames: { ms: number; scene: HeroScene }[] = [];
  function show(change: Partial<HeroScene>, ms: number) {
    scene = { ...scene, ...change };
    frames.push({ ms, scene });
  }

  show({}, 1100);
  show({ status: "queued" }, 1100);
  show({ status: "building", lines: 1 }, 650);
  show({ lines: 2, pressed: 1, basket: 2 }, 450);
  show({ pressed: null }, 350);
  show({ lines: 3 }, 550);
  show({ lines: 4 }, 850);
  show({ lines: 5 }, 550);
  show({ status: "releasing", lines: 6 }, 500);
  show({ lines: 7 }, 600);
  show({ lines: 8, version: "checking" }, 900);
  show({ pressed: 0, basket: 3 }, 450);
  show({ pressed: null }, 650);
  show({ version: "healthy" }, 800);
  show({ lines: 9, switched: true, old: "stopping" }, 1300);
  show({ cheese: true }, 1000);
  show({ pressed: 3, basket: 4 }, 450);
  show({ pressed: null }, 1000);
  show({ lines: 10, status: "live", old: "kept" }, 0);
  return frames;
}

export const heroFrames = buildFrames();
