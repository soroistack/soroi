// What the server put in a participant's token: see features/room/server/livekit.ts.
export function guestOf(metadata: string | undefined) {
  if (!metadata) return false;
  try {
    return (JSON.parse(metadata) as { guest?: boolean }).guest === true;
  } catch {
    return false;
  }
}

export function initialsOf(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  return ((parts[0]?.[0] ?? "?") + (parts[1]?.[0] ?? "")).toUpperCase();
}

// Columns for a grid of tiles, so each tile stays as large as it can.
export function gridColumns(count: number) {
  if (count <= 1) return "grid-cols-1";
  if (count <= 4) return "grid-cols-1 sm:grid-cols-2";
  if (count <= 9) return "grid-cols-2 lg:grid-cols-3";
  return "grid-cols-2 sm:grid-cols-3 lg:grid-cols-4";
}
