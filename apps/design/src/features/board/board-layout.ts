import { MAX_AUTO_HEIGHT } from "~/features/prototypes/prototypes";

// Board coordinates. Screens of one section sit in a row, left to right in board order.
export const SCREEN_GAP = 96;
export const ROW_GAP = 360;

export interface PlacedScreen {
  id: string;
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface PlacedSection {
  name: string;
  x: number;
  y: number;
}

export interface BoardLayout {
  screens: PlacedScreen[];
  sections: PlacedSection[];
  width: number;
  height: number;
}

// Until a frame reports its height, a page that scrolls gets a typical first-screen height.
export function screenHeight(
  screen: { width: number; height: number | null },
  measured: number | undefined,
) {
  if (screen.height) return screen.height;
  if (measured) return Math.min(Math.max(measured, 160), MAX_AUTO_HEIGHT);
  return Math.round(screen.width * 0.625);
}

export function layoutBoard(
  screens: {
    id: string;
    section: string;
    width: number;
    height: number | null;
  }[],
  measured: Record<string, number>,
): BoardLayout {
  const sectionNames = [...new Set(screens.map((item) => item.section))];
  const placed: PlacedScreen[] = [];
  const sections: PlacedSection[] = [];
  let y = 0;
  let width = 0;
  for (const name of sectionNames) {
    let x = 0;
    let rowHeight = 0;
    if (name) sections.push({ name, x: 0, y });
    for (const screen of screens.filter((item) => item.section === name)) {
      const height = screenHeight(screen, measured[screen.id]);
      placed.push({ id: screen.id, x, y, width: screen.width, height });
      x += screen.width + SCREEN_GAP;
      rowHeight = Math.max(rowHeight, height);
    }
    width = Math.max(width, x - SCREEN_GAP);
    y += rowHeight + ROW_GAP;
  }
  return { screens: placed, sections, width, height: Math.max(0, y - ROW_GAP) };
}
