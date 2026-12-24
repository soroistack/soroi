import { describe, expect, it } from "vitest";
import { occurrenceStarts } from "~/features/events/repeat";
import { eventNotes } from "~/features/import/event-notes";
import { planEvents } from "~/features/import/plan-events";
import { readIcs } from "~/features/import/read-ics";

const now = new Date("2026-12-22T12:00:00Z");
const zone = "Europe/Tallinn";

const calendar = (...events: string[]) =>
  `BEGIN:VCALENDAR\nVERSION:2.0\n${events.map((lines) => `BEGIN:VEVENT\n${lines}\nEND:VEVENT`).join("\n")}\nEND:VCALENDAR`;

const read = (...events: string[]) => readIcs(calendar(...events), zone, now);

const startsOf = (file: ReturnType<typeof readIcs>, until: string) =>
  file.events
    .flatMap(({ fields }) =>
      occurrenceStarts(fields, new Date("2020-01-01"), new Date(until), zone),
    )
    .map((start) => start.toISOString().slice(0, 16))
    .sort();

describe("readIcs", () => {
  it("skips a rule that never gives a day and takes out NUL characters", () => {
    const file = read(
      "UID:never\nSUMMARY:Never\nDTSTART:20260131T100000Z\nRRULE:FREQ=DAILY;BYMONTH=2;BYMONTHDAY=30",
      "UID:nul\nSUMMARY:Kohv\0\nDTSTART:20260131T100000Z",
    );
    expect(file.events.map(({ fields }) => fields.title)).toEqual(["Kohv"]);
    expect(file.skipped).toEqual([
      { name: "Never", reason: "its date could not be read" },
    ]);
  });

  it("gives a whole-day event whole days, also when its end has a time", () => {
    const file = read(
      "UID:mess\nSUMMARY:Mess\nDTSTART;VALUE=DATE:20260105\nDTEND:20260106T100000Z",
    );
    expect(file.events[0]!.fields).toMatchObject({
      allDay: true,
      startsAt: new Date("2026-01-05T00:00:00Z"),
      endsAt: new Date("2026-01-07T00:00:00Z"),
    });
  });

  it("keeps a weekly series on its wall-clock time", () => {
    const file = read(
      "UID:trenn\nSUMMARY:Trenn\nDTSTART;TZID=Europe/Tallinn:20261020T180000\nDTEND;TZID=Europe/Tallinn:20261020T193000\nRRULE:FREQ=WEEKLY;BYDAY=TU,TH",
    );
    expect(file.events).toHaveLength(1);
    expect(file.events[0]!.fields).toMatchObject({
      importId: "trenn",
      repeat: "weekly",
      repeatWeekdays: [2, 4],
      repeatUntil: null,
    });
    expect(startsOf(file, "2026-10-30")).toEqual([
      "2026-10-20T15:00",
      "2026-10-22T15:00",
      "2026-10-27T16:00",
      "2026-10-29T16:00",
    ]);
  });

  it("makes single events up to the last skipped or moved day and a series after it", () => {
    const file = read(
      "UID:s\nSUMMARY:Koosolek\nDTSTART;TZID=Europe/Tallinn:20261201T100000\nDTEND;TZID=Europe/Tallinn:20261201T110000\nRRULE:FREQ=WEEKLY\nEXDATE;TZID=Europe/Tallinn:20261208T100000",
      "UID:s\nRECURRENCE-ID;TZID=Europe/Tallinn:20261215T100000\nSUMMARY:Koosolek hiljem\nDTSTART:20261216T100000Z\nDTEND:20261216T110000Z",
    );
    expect(startsOf(file, "2027-01-06")).toEqual([
      "2026-12-01T08:00",
      "2026-12-16T10:00",
      "2026-12-22T08:00",
      "2026-12-29T08:00",
      "2027-01-05T08:00",
    ]);
    expect(file.events.map(({ fields }) => fields.importId).sort()).toEqual([
      "s",
      "s/2026-12-01T08:00:00.000Z",
      "s/2026-12-15T08:00:00.000Z",
    ]);
    expect(file.notes[0]).toContain("1 repeating event has skipped");
  });

  it("makes single events of a rule Calendar does not have", () => {
    // The last day of a month: a monthly repeat here would come back on the 30th of April.
    const file = read(
      "UID:m\nSUMMARY:Arved\nDTSTART;VALUE=DATE:20270131\nRRULE:FREQ=MONTHLY;BYMONTHDAY=31;COUNT=3",
    );
    expect(startsOf(file, "2028-01-01")).toEqual([
      "2027-01-31T00:00",
      "2027-03-31T00:00",
      "2027-05-31T00:00",
    ]);
    expect(file.events.every(({ fields }) => fields.allDay)).toBe(true);
  });

  it("keeps the times of a series that follows the clock of another country", () => {
    const file = read(
      "UID:ny\nSUMMARY:New York\nDTSTART;TZID=America/New_York:20270309T090000\nRRULE:FREQ=WEEKLY;COUNT=4",
    );
    expect(startsOf(file, "2028-01-01")).toEqual([
      "2027-03-09T14:00",
      "2027-03-16T13:00",
      "2027-03-23T13:00",
      "2027-03-30T13:00",
    ]);
  });

  it("ends a series on its last day or after its count", () => {
    const [until, count] = read(
      "UID:a\nSUMMARY:A\nDTSTART;TZID=Europe/Tallinn:20261201T090000\nRRULE:FREQ=DAILY;UNTIL=20261205T215959Z",
      "UID:b\nSUMMARY:B\nDTSTART:20261101T090000Z\nRRULE:FREQ=DAILY;COUNT=5",
    ).events.map(({ fields }) => fields);
    expect(until).toMatchObject({
      repeatUntil: "2026-12-05",
      repeatCount: null,
    });
    expect(count).toMatchObject({ repeatUntil: null, repeatCount: 5 });
  });

  it("reads a time without a zone in the person's zone and says what stays out", () => {
    const file = read(
      "UID:x\nSUMMARY:Hambaarst\nDTSTART:20270110T100000\nATTENDEE:mailto:mari@example.test",
      "UID:y\nSUMMARY:Ära jäetud\nSTATUS:CANCELLED\nDTSTART:20270111T100000",
    );
    expect(file.events[0]!.fields).toMatchObject({
      startsAt: new Date("2027-01-10T08:00:00Z"),
      endsAt: new Date("2027-01-10T08:30:00Z"),
    });
    expect(file.skipped).toEqual([
      { name: "Ära jäetud", reason: "it is cancelled" },
    ]);
    expect(file.notes).toContain(
      "Guests, reminders and attached files stay out.",
    );
  });

  it("refuses other files", () => {
    expect(() => readIcs("<html></html>", zone, now)).toThrow("calendar file");
    expect(() => readIcs("", zone, now)).toThrow("no calendar");
  });
});

describe("eventNotes", () => {
  it("turns HTML into text and keeps links", () => {
    expect(
      eventNotes(
        '<p>Tule <b>vara</b></p><a href="https://meet.example.test/a?b=1&amp;c=2">Liitu</a><script>alert(1)</script>',
      ),
    ).toBe("Tule vara\n[Liitu](https://meet.example.test/a?b=1&c=2)");
    expect(eventNotes("a < b, <nimi>")).toBe("a < b, <nimi>");
  });
});

describe("planEvents", () => {
  it("keeps a series changed here whole", () => {
    const file = read(
      "UID:s\nSUMMARY:Koosolek\nDTSTART:20261201T080000Z\nRRULE:FREQ=WEEKLY\nEXDATE:20261208T080000Z",
      "UID:t\nSUMMARY:Lõuna\nDTSTART:20261201T100000Z",
    );
    const plan = planEvents(file, [
      { importId: "s", edited: true },
      { importId: "t", edited: false },
    ]);
    expect(plan.events.map((event) => event.importId)).toEqual(["t"]);
    expect(plan).toMatchObject({ created: 0, updated: 1 });
    expect(plan.skipped).toHaveLength(1);
  });
});
