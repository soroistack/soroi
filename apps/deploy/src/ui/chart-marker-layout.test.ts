import type { ChartMarker } from "~/ui/chart-marker-layout";
import { describe, expect, it } from "vitest";
import { layoutChartMarkers, visibleFrame } from "~/ui/chart-marker-layout";

// 100 viewBox units for 100 seconds, so a marker's x is its second.
const FRAME = { x0: 0, x1: 100, t0: 0, t1: 100_000 };

function marker(
  id: string,
  second: number,
  tone: ChartMarker["tone"] = "neutral",
): ChartMarker {
  return { id, t: second * 1000, label: `web #${id}`, tone };
}

function summary(markers: ChartMarker[]) {
  return layoutChartMarkers(markers, FRAME).map((group) => ({
    x: group.x,
    side: group.side,
    room: group.room,
    text: group.text,
    tone: group.tone,
    count: group.markers.length,
  }));
}

describe("chart marker layout", () => {
  it("merges markers closer than the merge gap into one group with a count", () => {
    expect(
      summary([
        marker("3", 12, "danger"),
        marker("1", 10),
        marker("2", 11),
        marker("4", 50),
      ]),
    ).toEqual([
      {
        x: 10,
        side: "right",
        room: 40,
        text: "3 deploys",
        tone: "danger",
        count: 3,
      },
      {
        x: 50,
        side: "right",
        room: 50,
        text: "web #4",
        tone: "neutral",
        count: 1,
      },
    ]);
  });

  it("gives each text only the room up to the next line, so texts never overlap", () => {
    const groups = layoutChartMarkers(
      [marker("a", 10), marker("b", 17), marker("c", 18), marker("d", 30)],
      FRAME,
    );
    for (const [index, group] of groups.entries()) {
      const next = groups[index + 1];
      if (group.side === "right" && next) {
        expect(group.x + group.room).toBeLessThanOrEqual(next.x);
      }
    }
    // 7 units is too narrow for "2 deploys" but fits the count.
    expect(groups.map((group) => group.text)).toEqual([
      "web #a",
      "2",
      "web #d",
    ]);
  });

  it("puts the newest text left of its line near the chart's end", () => {
    expect(summary([marker("1", 20), marker("2", 96)])).toEqual([
      {
        x: 20,
        side: "right",
        room: 38,
        text: "web #1",
        tone: "neutral",
        count: 1,
      },
      {
        x: 96,
        side: "left",
        room: 38,
        text: "web #2",
        tone: "neutral",
        count: 1,
      },
    ]);
  });

  it("drops text where not even a count fits and keeps markers outside the window out", () => {
    expect(
      summary([marker("1", 99), marker("old", -5), marker("new", 120)]),
    ).toEqual([
      {
        x: 99,
        side: "left",
        room: 99,
        text: "web #1",
        tone: "neutral",
        count: 1,
      },
    ]);
    expect(summary([marker("1", 90), marker("2", 97)])).toEqual([
      {
        x: 90,
        side: "right",
        room: 3.5,
        text: null,
        tone: "neutral",
        count: 1,
      },
      { x: 97, side: "left", room: 3.5, text: null, tone: "neutral", count: 1 },
    ]);
    expect(layoutChartMarkers([marker("1", 5)], { ...FRAME, t1: 0 })).toEqual(
      [],
    );
  });

  it("leaves out markers in the step the slide moves out of view", () => {
    const frame = { x0: 0, x1: 10, t0: 0, t1: 100_000 };
    expect(visibleFrame(frame, 1)).toEqual({
      x0: 1,
      x1: 10,
      t0: 10_000,
      t1: 100_000,
    });
    // A chart whose first point is already in view keeps its frame.
    expect(visibleFrame({ ...frame, x0: 3 }, 1)).toEqual({ ...frame, x0: 3 });
    const groups = layoutChartMarkers(
      [marker("hidden", 5), marker("shown", 50)],
      visibleFrame(frame, 1),
    );
    expect(groups.map((group) => [group.markers[0]?.id, group.x])).toEqual([
      ["shown", 5],
    ]);
  });
});
