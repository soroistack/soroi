import type { CallView } from "~/features/calls/server/views";

/** "under a minute", "12 min", "1 h 5 min". */
export function callLength(startedAt: Date, endedAt: Date) {
  const minutes = Math.floor((endedAt.getTime() - startedAt.getTime()) / 60000);
  if (minutes < 1) return "under a minute";
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  if (!hours) return `${minutes} min`;
  return rest ? `${hours} h ${rest} min` : `${hours} h`;
}

export function callStatus(call: CallView, names: string[]) {
  if (call.endedAt)
    return call.startedAt
      ? `Ended, lasted ${callLength(call.startedAt, call.endedAt)}`
      : "Ended, nobody joined";
  if (!call.startedAt) return "Nobody has joined yet";
  if (!names.length) return "Nobody is in the call right now";
  const shown = names.slice(0, 4).join(", ");
  return names.length > 4 ? `${shown} and ${names.length - 4} more` : shown;
}

/** The call's title when the message is "/meet" or "/meet Some title", else null. */
export function meetCommand(text: string) {
  const match = /^\/meet(?:\s+(.*))?$/s.exec(text.trim());
  if (!match) return null;
  return (match[1] ?? "").replace(/\s+/g, " ").trim().slice(0, 100);
}
