// A fixed time zone, so the server and the browser render the same text and hydration does not change it.
const formatter = new Intl.DateTimeFormat("en-GB", {
  timeZone: "Europe/Tallinn",
  day: "numeric",
  month: "long",
  year: "numeric",
});

export function formatDate(value: Date | string) {
  return formatter.format(typeof value === "string" ? new Date(value) : value);
}
