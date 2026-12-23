import { describe, expect, it } from "vitest";
import {
  dueLabel,
  inBacklog,
  openTasks,
  parseQuickTask,
  recentlyDone,
  taskGroup,
  todayIn,
} from "~/features/tasks/tasks";

// 2026-12-07 is a Monday.
const today = "2026-12-07";

const when = (date: string, time: string | null = null) => ({
  date,
  time,
  endDate: null,
  endTime: null,
  remind: null,
});

const row = (
  id: string,
  plan: { when: ReturnType<typeof when> | null; done: boolean | null } | null,
  createdAt = "2026-12-01T10:00:00Z",
  updatedAt = createdAt,
) => ({
  id,
  title: id,
  plan,
  createdAt: new Date(createdAt),
  updatedAt: new Date(updatedAt),
});

describe("parseQuickTask", () => {
  it("keeps a plain title without a date", () => {
    expect(parseQuickTask("  Pay   invoice ", today)).toEqual({
      title: "Pay invoice",
      date: null,
    });
  });

  it("reads today and tomorrow from the end", () => {
    expect(parseQuickTask("Pay invoice tomorrow", today)).toEqual({
      title: "Pay invoice",
      date: "2026-12-08",
    });
    expect(parseQuickTask("Call Mari today.", today).date).toBe(today);
    expect(parseQuickTask("Osta piima homme", today)).toEqual({
      title: "Osta piima",
      date: "2026-12-08",
    });
  });

  it("reads a weekday as the next one, today included", () => {
    expect(parseQuickTask("Call Mari on friday", today)).toEqual({
      title: "Call Mari",
      date: "2026-12-11",
    });
    expect(parseQuickTask("Standup mon", today).date).toBe(today);
    expect(parseQuickTask("Gym sun", today).date).toBe("2026-12-13");
  });

  it("reads in N days", () => {
    expect(parseQuickTask("Renew passport in 10 days", today)).toEqual({
      title: "Renew passport",
      date: "2026-12-17",
    });
  });

  it("leaves a lone date word as the title", () => {
    expect(parseQuickTask("Tomorrow", today)).toEqual({
      title: "Tomorrow",
      date: null,
    });
  });
});

describe("openTasks", () => {
  it("puts the soonest due first and undated tasks last, newest first", () => {
    const rows = [
      row("page", null),
      row("done", { when: when("2026-12-01"), done: true }),
      row("undated-old", { when: null, done: false }, "2026-12-01T10:00:00Z"),
      row("undated-new", { when: null, done: false }, "2026-12-05T10:00:00Z"),
      row("later", { when: when("2026-12-20"), done: false }),
      row("today-9", { when: when(today, "09:00"), done: false }),
      row("today-all-day", { when: when(today), done: false }),
      row("late", { when: when("2026-12-02"), done: false }),
    ];
    expect(openTasks(rows).map((item) => item.id)).toEqual([
      "late",
      "today-all-day",
      "today-9",
      "later",
      "undated-new",
      "undated-old",
    ]);
  });
});

describe("recentlyDone", () => {
  it("lists done tasks, last checked first", () => {
    const rows = [
      row("a", { when: null, done: true }, "2026-12-01T10:00:00Z"),
      row(
        "b",
        { when: null, done: true },
        "2026-12-01T10:00:00Z",
        "2026-12-06T10:00:00Z",
      ),
      row("open", { when: null, done: false }),
    ];
    expect(recentlyDone(rows).map((item) => item.id)).toEqual(["b", "a"]);
  });
});

describe("taskGroup and dueLabel", () => {
  it("groups by the due date", () => {
    expect(taskGroup({ when: when("2026-12-06"), done: false }, today)).toBe(
      "late",
    );
    expect(taskGroup({ when: when(today), done: false }, today)).toBe("today");
    expect(taskGroup({ when: when("2026-12-09"), done: false }, today)).toBe(
      "upcoming",
    );
    expect(taskGroup({ when: null, done: false }, today)).toBe("none");
  });

  it("names near days", () => {
    expect(dueLabel(today, today)).toBe("Today");
    expect(dueLabel("2026-12-08", today)).toBe("Tomorrow");
    expect(dueLabel("2026-12-06", today)).toBe("Yesterday");
    expect(dueLabel("2026-12-11", today)).toBe("Fri 11 Dec");
  });

  it("reads today in the person's time zone", () => {
    const lateEvening = new Date("2026-12-07T22:30:00Z");
    expect(todayIn("UTC", lateEvening)).toBe("2026-12-07");
    expect(todayIn("Europe/Tallinn", lateEvening)).toBe("2026-12-08");
  });
});

describe("inBacklog", () => {
  const zone = "Europe/Tallinn";
  const open = (date: string | null) => ({
    when: date ? when(date) : null,
    done: false,
  });
  const edited = (iso: string) => new Date(iso);

  it("moves a task untouched for the set days", () => {
    const row = { plan: open(null), updatedAt: edited("2026-11-07T10:00:00Z") };
    expect(inBacklog(row, today, zone, 30)).toBe(true);
    expect(inBacklog(row, today, zone, 60)).toBe(false);
  });

  it("keeps a task edited inside the window", () => {
    const row = { plan: open(null), updatedAt: edited("2026-11-08T10:00:00Z") };
    expect(inBacklog(row, today, zone, 30)).toBe(false);
  });

  it("keeps a task whose due date is recent or ahead", () => {
    const old = edited("2026-01-01T10:00:00Z");
    expect(
      inBacklog({ plan: open("2026-12-20"), updatedAt: old }, today, zone, 7),
    ).toBe(false);
    expect(
      inBacklog({ plan: open("2026-12-01"), updatedAt: old }, today, zone, 7),
    ).toBe(false);
    expect(
      inBacklog({ plan: open("2026-11-30"), updatedAt: old }, today, zone, 7),
    ).toBe(true);
  });

  it("never moves done tasks, plain pages, or with 0 days", () => {
    const old = edited("2026-01-01T10:00:00Z");
    expect(
      inBacklog(
        { plan: { when: null, done: true }, updatedAt: old },
        today,
        zone,
        7,
      ),
    ).toBe(false);
    expect(inBacklog({ plan: null, updatedAt: old }, today, zone, 7)).toBe(
      false,
    );
    expect(
      inBacklog({ plan: open(null), updatedAt: old }, today, zone, 0),
    ).toBe(false);
  });
});
