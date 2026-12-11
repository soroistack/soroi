// The web's project colours (`apps/time` features/projects/project-colors.ts) as sRGB hex. Change both together.
const PROJECT_COLORS: Record<string, string> = {
  teal: "#21abb8",
  blue: "#4087de",
  violet: "#8968d4",
  pink: "#d85c9e",
  red: "#de4e4b",
  orange: "#e18528",
  yellow: "#dab33a",
  green: "#54a859",
  slate: "#748192",
};

export function projectColor(id: string | null | undefined, fallback: string) {
  return PROJECT_COLORS[id ?? ""] ?? fallback;
}
