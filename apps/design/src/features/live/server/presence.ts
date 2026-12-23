import { randomBytes } from "node:crypto";
import { publish } from "~/features/live/server/live-bus";

// The people with a board open, kept in memory. A session lives as long as its event stream.
interface Session {
  prototypeId: string;
  key: string;
  name: string;
  hue: number;
  x: number | null;
  y: number | null;
  sentAt: number;
}

const sessions = new Map<string, Session>();

// Cursor posts closer together than this are dropped, so one busy tab cannot flood the others.
const MIN_GAP_MS = 40;

export function join(
  prototypeId: string,
  person: { name: string; hue: number },
) {
  const id = randomBytes(9).toString("base64url");
  const key = randomBytes(18).toString("base64url");
  sessions.set(id, {
    prototypeId,
    key,
    ...person,
    x: null,
    y: null,
    sentAt: 0,
  });
  return { id, key };
}

export function leave(id: string) {
  const session = sessions.get(id);
  if (!session) return;
  sessions.delete(id);
  publish(session.prototypeId, { type: "leave", session: id });
}

export function othersOn(prototypeId: string, self: string) {
  return [...sessions.entries()]
    .filter(
      ([id, session]) => id !== self && session.prototypeId === prototypeId,
    )
    .map(([id, session]) => ({
      type: "cursor" as const,
      session: id,
      name: session.name,
      hue: session.hue,
      x: session.x,
      y: session.y,
    }));
}

// Only the tab that holds the session key moves its cursor. x and y are board coordinates;
// null means the pointer left the board.
export function moveCursor(
  input: { session: string; key: string; x: number | null; y: number | null },
  now = Date.now(),
) {
  const session = sessions.get(input.session);
  if (!session || session.key !== input.key) return false;
  if (now - session.sentAt < MIN_GAP_MS) return true;
  session.sentAt = now;
  session.x = input.x;
  session.y = input.y;
  publish(session.prototypeId, {
    type: "cursor",
    session: input.session,
    name: session.name,
    hue: session.hue,
    x: input.x,
    y: input.y,
  });
  return true;
}
