import assert from "node:assert/strict";
import { test } from "node:test";
import { liveApps } from "@soroi/suite/apps";

import { starterApps } from "./uses";

test("starter apps of several answers have no doubles and no app that is not live", () => {
  const apps = starterApps(["team", "personal"]);
  assert.deepEqual(apps.slice(0, 5), [
    "docs",
    "sheets",
    "chat",
    "calendar",
    "time",
  ]);
  assert.equal(new Set(apps).size, apps.length);
  assert.ok(apps.every((id) => liveApps.has(id)));
});

test("no answer pins nothing", () => {
  assert.deepEqual(starterApps([]), []);
});
