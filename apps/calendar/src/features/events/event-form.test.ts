import { describe, expect, it } from "vitest";
import { changesOfForm, formOfEvent } from "~/features/events/event-form";

const stored = {
  calendarId: "c1",
  title: "Groceries",
  allDay: false,
  repeat: "none" as const,
  repeatUntil: null,
  repeatEvery: 1,
  repeatWeekdays: [],
  repeatCount: null,
  location: "",
  notes: "Bring bags",
  seriesStart: new Date("2026-12-23T15:00:00Z"),
  seriesEnd: new Date("2026-12-23T16:00:00Z"),
};

describe("changesOfForm", () => {
  it("leaves out notes nobody edited, so a new title never undoes another person's notes", () => {
    const form = formOfEvent(stored, "Europe/Tallinn");
    const renamed = { ...form, title: "Food" };
    expect(changesOfForm(renamed, form.notes, "Europe/Tallinn")).toMatchObject({
      title: "Food",
      startsAt: stored.seriesStart,
    });
    expect(
      changesOfForm(renamed, form.notes, "Europe/Tallinn"),
    ).not.toHaveProperty("notes");
    expect(
      changesOfForm({ ...form, notes: "" }, form.notes, "Europe/Tallinn"),
    ).toHaveProperty("notes", "");
  });
});
