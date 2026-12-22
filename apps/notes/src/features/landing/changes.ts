type Day = { date: string; changes: { kind: "new" | "fix"; text: string }[] };

// The images workflow writes changelog.json before the build (packages/ui/scripts/changelog.ts).
const files = import.meta.glob<Day[]>("/changelog.json", {
  eager: true,
  import: "default",
});

export const changeDays = Object.values(files)[0] ?? [];

const dayFormat = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "long",
  timeZone: "UTC",
});

export const changeDate = (date: string) =>
  dayFormat.format(new Date(`${date}T00:00:00Z`));
