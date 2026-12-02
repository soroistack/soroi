// Who has the in-page editor open on which page, and where their pointer is.
// It lives in this server's memory: it is short-lived and needs no history.
export interface Cursor {
  session: string;
  userId: string;
  name: string;
  // Pointer position on the page: x as a share of the page width, y in CSS pixels from the top.
  // Null while the pointer is outside the page.
  x: number | null;
  y: number | null;
  editing: boolean;
  seenAt: number;
}

// A cursor without news for this long is gone: the tab closed or lost the network.
const TTL_MS = 6000;
const MAX_PER_ROOM = 50;
const rooms = new Map<string, Map<string, Cursor>>();

export function roomOf(projectId: string, origin: string, path: string) {
  return `${projectId} ${origin}${path}`;
}

// Stores this tab's cursor and returns the other people on the same page.
export function updatePresence(
  room: string,
  cursor: Omit<Cursor, "seenAt">,
  now = Date.now(),
) {
  const cursors = rooms.get(room) ?? new Map<string, Cursor>();
  rooms.set(room, cursors);
  for (const [session, other] of cursors) {
    if (now - other.seenAt > TTL_MS) cursors.delete(session);
  }
  if (cursors.has(cursor.session) || cursors.size < MAX_PER_ROOM)
    cursors.set(cursor.session, { ...cursor, seenAt: now });
  return [...cursors.values()]
    .filter((other) => other.session !== cursor.session)
    .map(({ seenAt: _seenAt, ...other }) => other);
}

export function leavePresence(room: string, session: string) {
  const cursors = rooms.get(room);
  cursors?.delete(session);
  if (cursors?.size === 0) rooms.delete(room);
}
