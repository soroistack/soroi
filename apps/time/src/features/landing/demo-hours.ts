import type { EntryRow } from "~/features/entries/server/service";
import type { Member } from "~/features/members/server/members";
import type { ProjectColor } from "~/features/projects/project-colors";
import type { ClientRow, ProjectRow } from "~/features/projects/server/service";
import { zonedTime } from "~/features/clock/zone";

// The hours of a small gardening company in April 2027. The same month is in the screenshots.
export const ZONE = "Europe/Tallinn";
export const APRIL = { from: "2027-04-01", to: "2027-04-30" };
export const COMPANY = "Tamm Aiad";

export const at = (date: string, time: string) => zonedTime(date, time, ZONE);

export const people: Member[] = [
  {
    userId: "jaan",
    name: "Jaan Tamm",
    email: "jaan@soroi.test",
    role: "member",
  },
  {
    userId: "liis",
    name: "Liis Tamm",
    email: "liis@soroi.test",
    role: "member",
  },
  {
    userId: "mari",
    name: "Mari Tamm",
    email: "mari@soroi.test",
    role: "owner",
  },
  { userId: "you", name: "You", email: "you@soroi.test", role: "admin" },
];

export const cafe: ClientRow = {
  id: "pihlakas",
  name: "Kohvik Pihlakas",
  hourlyRate: 52_00,
  currency: "EUR",
  archived: false,
};
const guesthouse: ClientRow = {
  id: "vosu",
  name: "Võsu Külalistemaja",
  hourlyRate: 48_00,
  currency: "EUR",
  archived: false,
};
export const clients = [cafe, guesthouse];

const project = (
  id: string,
  name: string,
  color: ProjectColor,
  client: ClientRow | null,
): ProjectRow => ({
  id,
  name,
  color,
  clientId: client?.id ?? null,
  clientName: client?.name ?? null,
  billPercent: 100,
  archived: false,
});

export const projects = [
  project("courtyard", "Courtyard", "teal", cafe),
  project("dunes", "Dune garden", "green", guesthouse),
  project("greenhouse", "Greenhouse", "orange", null),
  project("boxes", "Window boxes", "pink", cafe),
];

export function entry(
  userId: string,
  projectId: string | null,
  description: string,
  date: string,
  start: string,
  end: string,
  endDate = date,
): EntryRow {
  return {
    id: `${userId}-${date}-${start}`,
    userId,
    projectId,
    description,
    startedAt: at(date, start),
    endedAt: at(endDate, end),
    checked: false,
    locked: false,
  };
}

// The hour the page follows from the timer to the invoice.
export const plantingPlan = entry(
  "mari",
  "courtyard",
  "Planting plan",
  "2027-04-30",
  "10:25",
  "12:55",
);

// The rest of the last Friday of April, latest first like in the app.
export const friday = [
  entry(
    "mari",
    "dunes",
    "Order the beach grass",
    "2027-04-30",
    "09:10",
    "10:15",
  ),
  entry(
    "mari",
    "greenhouse",
    "Water the seedlings",
    "2027-04-30",
    "08:15",
    "09:00",
  ),
];

// Everything the café pays for in April, before the planting plan.
export const cafeHours = [
  entry(
    "mari",
    "courtyard",
    "Measure the yard",
    "2027-04-06",
    "09:05",
    "11:20",
  ),
  entry("mari", "courtyard", "First sketch", "2027-04-07", "10:10", "12:35"),
  entry("liis", "boxes", "Herb list", "2027-04-08", "10:15", "11:40"),
  entry("mari", "courtyard", "Call with Riina", "2027-04-13", "13:00", "13:25"),
  entry(
    "jaan",
    "courtyard",
    "Dig out the gravel",
    "2027-04-14",
    "08:30",
    "12:05",
  ),
  entry("jaan", "courtyard", "Lay the paving", "2027-04-19", "08:35", "13:10"),
  entry("jaan", "courtyard", "Lay the paving", "2027-04-20", "08:25", "12:50"),
  entry("liis", "boxes", "Plant the boxes", "2027-04-22", "09:10", "12:20"),
  entry("jaan", "boxes", "Hang the boxes", "2027-04-23", "09:00", "10:35"),
];

// What Clean up finds in the same month.
export const wrongHours = [
  entry(
    "jaan",
    "courtyard",
    "Lay the edging",
    "2027-04-15",
    "16:40",
    "07:25",
    "2027-04-16",
  ),
  entry("liis", null, "Photos of the yard", "2027-04-21", "14:00", "15:25"),
  entry("mari", "dunes", "Call Võsu", "2027-04-26", "11:32", "11:32"),
];
