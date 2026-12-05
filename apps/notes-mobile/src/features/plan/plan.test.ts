import { describe, expect, it } from "vitest";
import {
  readPlan,
  reminderAt,
  tidyPlan,
  whenLabel,
} from "~/features/plan/plan";

const when = (over: object = {}) => ({
  date: "2026-12-05",
  time: null,
  endDate: null,
  endTime: null,
  remind: null,
  ...over,
});

describe("plan", () => {
  it("drops an empty plan and bad ends", () => {
    expect(tidyPlan({ when: null, done: null })).toBeNull();
    expect(
      tidyPlan({
        when: when({ time: "10:00", endDate: "2026-12-04", endTime: "09:00" }),
        done: null,
      })?.when,
    ).toEqual(when({ time: "10:00" }));
    expect(
      tidyPlan({ when: when({ endTime: "11:00" }), done: false })?.when,
    ).toEqual(when());
  });

  it("reads the server JSON and refuses junk", () => {
    expect(readPlan(null)).toBeNull();
    expect(readPlan("x")).toBeNull();
    expect(readPlan({ when: when({ time: "09:30" }), done: true })).toEqual({
      when: when({ time: "09:30" }),
      done: true,
    });
  });

  it("puts a whole-day reminder at 09:00", () => {
    expect(reminderAt(when())).toBeNull();
    expect(reminderAt(when({ remind: 60 }))).toEqual(
      new Date(2026, 11, 5, 8, 0),
    );
    expect(reminderAt(when({ time: "18:30", remind: 0 }))).toEqual(
      new Date(2026, 11, 5, 18, 30),
    );
  });

  it("labels days near today by name", () => {
    const now = new Date(2026, 11, 5, 12);
    expect(whenLabel(when({ time: "09:30" }), now)).toBe("Today, 09:30");
    expect(
      whenLabel(
        when({
          date: "2026-12-06",
          time: "09:00",
          endDate: "2026-12-06",
          endTime: "10:00",
        }),
        now,
      ),
    ).toBe("Tomorrow, 09:00-10:00");
  });
});
