import type { MemberColorId } from "@soroi/suite";
import type { Holiday } from "~/features/holidays/holiday";
import type { NotesTask } from "~/features/tasks/plan";
import type { ShownEvent } from "~/features/views/layout";
import { zoned } from "~/features/events/event-form";
import { dayList, utcOfKey } from "~/features/views/days";

export const ZONE = "Europe/Tallinn";

// The last week of February 2027. The same week is in the screenshots.
export const week = dayList("2027-02-22", "2027-03-01");

const [mon, tue, wed, thu, fri, sat, sun] = week as [
  string,
  string,
  string,
  string,
  string,
  string,
  string,
];

export type DemoCalendar = { id: string; name: string; color: MemberColorId };

export const work: DemoCalendar = { id: "work", name: "Work", color: "sky" };
export const home: DemoCalendar = { id: "home", name: "Home", color: "amber" };
export const weekend: DemoCalendar = {
  id: "weekend",
  name: "Weekend in Võsu",
  color: "pink",
};
export const liis: DemoCalendar = { id: "liis", name: "Liis", color: "indigo" };
export const jaan: DemoCalendar = { id: "jaan", name: "Jaan", color: "teal" };

const demoCalendars = [work, home, weekend, liis, jaan];

export const colorOf = (calendarId: string) =>
  demoCalendars.find((row) => row.id === calendarId)!.color;

function timed(
  calendar: DemoCalendar,
  title: string,
  day: string,
  from: string,
  to: string,
): ShownEvent {
  const start = zoned(day, from, ZONE);
  return {
    id: `${calendar.id}-${day}-${from}`,
    calendarId: calendar.id,
    kind: "event",
    title,
    seriesStart: start,
    start,
    end: zoned(day, to, ZONE),
    allDay: false,
    location: "",
  };
}

export const workEvents = [
  timed(work, "Monday meeting", mon, "09:30", "10:30"),
  timed(work, "Budget with Kristjan", tue, "10:00", "12:00"),
  timed(work, "Report to Riina", thu, "13:00", "15:00"),
  timed(work, "Interviews", fri, "10:00", "12:30"),
];

export const homeEvents = [
  timed(home, "Dentist", mon, "15:30", "16:30"),
  timed(home, "Choir practice", tue, "18:30", "20:00"),
  timed(home, "Choir practice", thu, "18:30", "20:00"),
];

export const weekendEvents = [
  timed(weekend, "Bus to Võsu", fri, "16:20", "17:50"),
  timed(weekend, "Sauna", sat, "17:00", "19:00"),
  timed(weekend, "Perch soup", sat, "19:30", "21:00"),
  timed(weekend, "Bus back", sun, "15:05", "16:35"),
];

export const liisEvents = [
  timed(liis, "History exam", fri, "14:15", "16:00"),
  timed(liis, "Maths with Ott", sun, "18:00", "19:30"),
];

export const jaanEvents = [
  timed(jaan, "Ice hockey", wed, "18:00", "19:30"),
  timed(jaan, "Chimney sweep", thu, "14:00", "15:30"),
  timed(jaan, "Buy firewood", fri, "15:00", "16:15"),
  timed(jaan, "Clear the snow", sat, "11:00", "12:30"),
];

export const holidays: Holiday[] = [
  { date: wed, name: "Independence Day", localName: "Iseseisvuspäev" },
];

const page = (title: string, date: string): NotesTask => ({
  pageId: title,
  title,
  when: { date, time: null, endDate: null, endTime: null, remind: null },
  done: false,
});

export const notesTasks = [
  page("Packing list", thu),
  page("Buy a new axe handle", fri),
  page("Return Jaan's trailer", sun),
];

export const birthday: ShownEvent = {
  id: "birthday",
  calendarId: home.id,
  kind: "birthday",
  title: "Aino (81)",
  seriesStart: utcOfKey(sat),
  start: utcOfKey(sat),
  end: utcOfKey(sun),
  allDay: true,
  location: "",
};
