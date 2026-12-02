export interface ChartMarker {
  id: string;
  t: number;
  label: string;
  tone: "neutral" | "danger";
}

export interface MarkerGroup {
  id: string;
  // Where the line sits: the first marker's x, in the chart's viewBox units.
  x: number;
  // The text's side of the line, and the viewBox units it may fill there.
  side: "right" | "left";
  room: number;
  // The text beside the line. Null when the room is too small for any text.
  text: string | null;
  tone: ChartMarker["tone"];
  markers: ChartMarker[];
}

// Shares of the visible width. Charts are at least about 300 px wide, so the merge gap and the
// smallest text room are about 18 px (a count like "12"), and a label room about 60 px.
export const MERGE_GAP_SHARE = 0.06;
export const MIN_TEXT_SHARE = 0.06;
export const LABEL_SHARE = 0.2;

interface Frame {
  // The first and last point: their x in viewBox units and their time in ms.
  x0: number;
  x1: number;
  t0: number;
  t1: number;
}

// The part of the frame from viewBox x `start` on, with its time interpolated. A live chart's
// slide moves the content one step left, so markers left of that step are out of view.
export function visibleFrame(frame: Frame, start: number): Frame {
  if (start <= frame.x0 || frame.x1 <= frame.x0) return frame;
  const x0 = Math.min(start, frame.x1);
  const share = (x0 - frame.x0) / (frame.x1 - frame.x0);
  return { ...frame, x0, t0: frame.t0 + share * (frame.t1 - frame.t0) };
}

// Places markers by time and merges those closer than the merge gap into one group with a count.
// Each group's text gets only the room up to the next line, so texts never overlap.
export function layoutChartMarkers(
  markers: readonly ChartMarker[],
  frame: Frame,
): MarkerGroup[] {
  const width = frame.x1 - frame.x0;
  if (width <= 0 || frame.t1 <= frame.t0) return [];
  const placed = markers
    .map((marker) => ({
      marker,
      x: frame.x0 + ((marker.t - frame.t0) / (frame.t1 - frame.t0)) * width,
    }))
    .filter(({ x }) => x >= frame.x0 && x <= frame.x1)
    .sort((a, b) => a.x - b.x || a.marker.id.localeCompare(b.marker.id));

  const groups: { x: number; markers: ChartMarker[] }[] = [];
  for (const { marker, x } of placed) {
    const last = groups.at(-1);
    if (last && x - last.x < width * MERGE_GAP_SHARE) last.markers.push(marker);
    else groups.push({ x, markers: [marker] });
  }

  // Texts go right of their line. The newest group sits near the chart's end, so its text goes
  // left when the right has too little room. It then shares the gap with the group before it.
  const last = groups.at(-1);
  const before = groups.at(-2);
  const leftRoom = last ? last.x - (before?.x ?? frame.x0) : 0;
  const flipLast =
    last !== undefined &&
    frame.x1 - last.x < width * LABEL_SHARE &&
    (before ? leftRoom / 2 : leftRoom) > frame.x1 - last.x;

  return groups.map((group, index) => {
    const isLast = index === groups.length - 1;
    const next = groups[index + 1];
    const side = isLast && flipLast ? "left" : "right";
    let room: number;
    if (side === "left") room = before ? leftRoom / 2 : leftRoom;
    else if (next && flipLast && index === groups.length - 2)
      room = (next.x - group.x) / 2;
    else room = (next?.x ?? frame.x1) - group.x;
    return {
      id: group.markers.map((marker) => marker.id).join(","),
      x: group.x,
      side,
      room,
      text: textOf(group.markers, room / width),
      tone: group.markers.some((marker) => marker.tone === "danger")
        ? ("danger" as const)
        : ("neutral" as const),
      markers: group.markers,
    };
  });
}

// A group shows its count where "3 deploys" does not fit. A single deploy's label is cut with
// an ellipsis by CSS, so it shows whenever any text fits.
function textOf(markers: readonly ChartMarker[], share: number) {
  const [first] = markers;
  if (markers.length === 1 && first) {
    return share < MIN_TEXT_SHARE ? null : first.label;
  }
  if (share < MIN_TEXT_SHARE) return null;
  if (share < LABEL_SHARE) return String(markers.length);
  return `${markers.length} deploys`;
}
