import { describe, expect, it } from "vitest";

import {
  formatDistance,
  formatDuration,
  maneuverText,
  spokenText,
} from "./text";

describe("texts", () => {
  it("writes maneuvers without inflecting street names", () => {
    const m = {
      type: "right" as const,
      street: "Pärnu mnt",
      at: 0,
      distance: 0,
      duration: 0,
    };
    expect(maneuverText(m, "et")).toBe("Pööra paremale · Pärnu mnt");
    expect(spokenText(m, 320, "et")).toBe(
      "300 meetri pärast pööra paremale, Pärnu mnt",
    );
    expect(spokenText(m, 1480, "en")).toBe(
      "In 1.5 kilometres, turn right, Pärnu mnt",
    );
  });

  it("names the roundabout exit", () => {
    const m = {
      type: "roundabout" as const,
      street: "",
      exit: 2,
      at: 0,
      distance: 0,
      duration: 0,
    };
    expect(maneuverText(m, "et")).toBe("Ringristmikul võta 2. väljasõit");
  });

  it("formats distances and times", () => {
    expect(formatDistance(47, "et")).toBe("50 m");
    expect(formatDistance(1234, "et")).toBe("1,2 km");
    expect(formatDistance(1234, "en")).toBe("1.2 km");
    expect(formatDuration(3720, "et")).toBe("1 t 2 min");
  });
});
