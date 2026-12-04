import { describe, expect, it } from "vitest";
import { tidyPlan, whenLabel } from "~/features/pages/plan";

const when = (more: object) => ({
  date: "2026-12-04",
  time: null,
  endDate: null,
  endTime: null,
  remind: null,
  ...more,
});

describe("tidyPlan", () => {
  it("drops an empty plan", () => {
    expect(tidyPlan({ when: null, done: null })).toBeNull();
  });

  it("keeps a task without a date", () => {
    expect(tidyPlan({ when: null, done: false })).toEqual({
      when: null,
      done: false,
    });
  });

  it("drops an end before the start and an end time without a start time", () => {
    expect(
      tidyPlan({ when: when({ endDate: "2026-12-01" }), done: null })?.when,
    ).toEqual(when({}));
    expect(
      tidyPlan({ when: when({ endTime: "10:00" }), done: null })?.when,
    ).toEqual(when({}));
    expect(
      tidyPlan({ when: when({ time: "10:00", endTime: "09:00" }), done: null })
        ?.when,
    ).toEqual(when({ time: "10:00" }));
  });

  it("puts the start day on a same-day end time, like the desktop app", () => {
    expect(
      tidyPlan({ when: when({ time: "10:00", endTime: "11:00" }), done: null })
        ?.when,
    ).toEqual(when({ time: "10:00", endDate: "2026-12-04", endTime: "11:00" }));
  });
});

describe("whenLabel", () => {
  it("names the day and the times", () => {
    expect(
      whenLabel(
        when({ time: "10:00", endDate: "2026-12-04", endTime: "11:00" }),
      ),
    ).toBe("Fri 4 Dec, 10:00–11:00");
    expect(whenLabel(when({ endDate: "2026-12-06" }))).toBe(
      "Fri 4 Dec – Sun 6 Dec",
    );
  });
});
