import { describe, expect, it } from "vitest";
import { normalizeFeedUrl } from "~/features/feeds/server/fetch";
import { parseFeed } from "~/features/feeds/server/parse";

const now = new Date("2026-12-07T12:00:00Z");

// Like a Google "secret address": a VTIMEZONE, a weekly series with a skipped and a moved
// week, a whole day and a single event in UTC.
const google = `BEGIN:VCALENDAR
VERSION:2.0
PRODID:-//Google Inc//Google Calendar 70.9054//EN
X-WR-CALNAME:Trenn
BEGIN:VTIMEZONE
TZID:Europe/Tallinn
BEGIN:STANDARD
TZOFFSETFROM:+0300
TZOFFSETTO:+0200
DTSTART:19701025T040000
RRULE:FREQ=YEARLY;BYMONTH=10;BYDAY=-1SU
END:STANDARD
BEGIN:DAYLIGHT
TZOFFSETFROM:+0200
TZOFFSETTO:+0300
DTSTART:19700329T030000
RRULE:FREQ=YEARLY;BYMONTH=3;BYDAY=-1SU
END:DAYLIGHT
END:VTIMEZONE
BEGIN:VEVENT
UID:series@google.com
DTSTART;TZID=Europe/Tallinn:20261201T180000
DTEND;TZID=Europe/Tallinn:20261201T193000
RRULE:FREQ=WEEKLY;BYDAY=TU;COUNT=4
EXDATE;TZID=Europe/Tallinn:20261208T180000
SUMMARY:Jalgpall
LOCATION:Kalevi staadion
END:VEVENT
BEGIN:VEVENT
UID:series@google.com
RECURRENCE-ID;TZID=Europe/Tallinn:20261215T180000
DTSTART;TZID=Europe/Tallinn:20261216T190000
DTEND;TZID=Europe/Tallinn:20261216T200000
SUMMARY:Jalgpall (kolmapäeval)
END:VEVENT
BEGIN:VEVENT
UID:day@google.com
DTSTART;VALUE=DATE:20261224
DTEND;VALUE=DATE:20261227
SUMMARY:Jõulud
END:VEVENT
BEGIN:VEVENT
UID:single@google.com
DTSTART:20261210T080000Z
DTEND:20261210T090000Z
SUMMARY:Rehvimees helistab
DESCRIPTION:Talverehvid
END:VEVENT
BEGIN:VEVENT
UID:old@google.com
DTSTART:20200101T080000Z
DTEND:20200101T090000Z
SUMMARY:Too old
END:VEVENT
END:VCALENDAR`;

describe("parseFeed", () => {
  it("expands a Google feed into single events", () => {
    const feed = parseFeed(google, now);
    expect(feed.name).toBe("Trenn");
    const rows = feed.events
      .map((row) => ({
        title: row.title,
        startsAt: row.startsAt.toISOString(),
        endsAt: row.endsAt.toISOString(),
        allDay: row.allDay,
      }))
      .sort((a, b) => a.startsAt.localeCompare(b.startsAt));
    expect(rows).toEqual([
      {
        title: "Jalgpall",
        startsAt: "2026-12-01T16:00:00.000Z",
        endsAt: "2026-12-01T17:30:00.000Z",
        allDay: false,
      },
      {
        title: "Rehvimees helistab",
        startsAt: "2026-12-10T08:00:00.000Z",
        endsAt: "2026-12-10T09:00:00.000Z",
        allDay: false,
      },
      {
        title: "Jalgpall (kolmapäeval)",
        startsAt: "2026-12-16T17:00:00.000Z",
        endsAt: "2026-12-16T18:00:00.000Z",
        allDay: false,
      },
      {
        title: "Jalgpall",
        startsAt: "2026-12-22T16:00:00.000Z",
        endsAt: "2026-12-22T17:30:00.000Z",
        allDay: false,
      },
      {
        title: "Jõulud",
        startsAt: "2026-12-24T00:00:00.000Z",
        endsAt: "2026-12-27T00:00:00.000Z",
        allDay: true,
      },
    ]);
    expect(feed.events.find((row) => row.title === "Jalgpall")?.location).toBe(
      "Kalevi staadion",
    );
  });

  it("reads an IANA zone the feed does not describe", () => {
    const feed = parseFeed(
      `BEGIN:VCALENDAR
BEGIN:VEVENT
UID:a
DTSTART;TZID=Europe/Tallinn:20260701T090000
DTEND;TZID=Europe/Tallinn:20260701T100000
SUMMARY:Summer
END:VEVENT
END:VCALENDAR`,
      now,
    );
    expect(feed.events[0]?.startsAt.toISOString()).toBe(
      "2026-07-01T06:00:00.000Z",
    );
  });

  it("stops a series that never ends", () => {
    const feed = parseFeed(
      `BEGIN:VCALENDAR
BEGIN:VEVENT
UID:daily
DTSTART:19900101T080000Z
DTEND:19900101T081500Z
RRULE:FREQ=DAILY
SUMMARY:Standup
END:VEVENT
END:VCALENDAR`,
      now,
    );
    expect(feed.events.length).toBeGreaterThan(1000);
    const last = feed.events.at(-1)!.startsAt.getTime();
    expect(last).toBeLessThan(now.getTime() + 3 * 365 * 86_400_000);
  });

  it("gives nothing for text that is not a calendar", () => {
    expect(parseFeed("hello", now).events).toEqual([]);
  });
});

describe("normalizeFeedUrl", () => {
  it("turns webcal into https and refuses other schemes", () => {
    expect(normalizeFeedUrl(" webcal://example.com/a.ics ")).toBe(
      "https://example.com/a.ics",
    );
    expect(() => normalizeFeedUrl("file:///etc/passwd")).toThrow();
    expect(() => normalizeFeedUrl("https://u:p@example.com/a.ics")).toThrow();
    expect(() => normalizeFeedUrl("not a link")).toThrow();
  });
});

it("gives up on a repeat rule that never gives a day", () => {
  const feed =
    "BEGIN:VCALENDAR\nBEGIN:VEVENT\nUID:never\nDTSTART:20260131T100000Z\nRRULE:FREQ=DAILY;BYMONTH=2;BYMONTHDAY=30\nEND:VEVENT\nEND:VCALENDAR";
  expect(() => parseFeed(feed, now)).toThrow("never gives a day");
});
