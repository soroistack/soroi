// What the widget, the Live Activity and the Android notification show. Plain values only:
// the widget runtime gets the props as JSON.
export type TimerProps = {
  running: boolean;
  title: string;
  // "Website · Acme", or "" without a project.
  detail: string;
  // Milliseconds since 1970 of the running timer's start. 0 when no timer runs.
  startedAt: number;
  // "09:12": the start as a clock time.
  since: string;
  // "3:20": today's finished hours.
  today: string;
};
