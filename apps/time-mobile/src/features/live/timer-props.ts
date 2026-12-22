// What the widget, the Live Activity and the Android notification show. Plain values only:
// the widget runtime gets the props as JSON.
export type TimerProps = {
  running: boolean;
  // The running entry, so Stop on the notification stops this one. "" when no timer runs.
  id: string;
  title: string;
  // "Website · Acme", or "" without a project.
  detail: string;
  // Milliseconds since 1970 of the running timer's start. 0 when no timer runs.
  startedAt: number;
  // "09:12": the start as a clock time, for Android. iOS formats startedAt itself, in the zone the phone is in.
  since: string;
  // "Mon 8 Dec": the day that `today` counts.
  day: string;
  // "3:20": today's finished hours.
  today: string;
};
