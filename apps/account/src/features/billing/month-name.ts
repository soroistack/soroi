const formatter = new Intl.DateTimeFormat("en-GB", {
  timeZone: "UTC",
  month: "long",
  year: "numeric",
});

export function monthName(month: string) {
  return formatter.format(new Date(`${month}-01T00:00:00Z`));
}
