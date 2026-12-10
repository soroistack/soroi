/** "default" is the phone's own alarm sound. The others ship in the native module. */
export const SOUNDS = [
  ["default", "Phone default"],
  ["bell", "Bell"],
  ["chime", "Chime"],
  ["marimba", "Marimba"],
  ["beeps", "Beeps"],
] as const;

export function soundName(id: string) {
  return SOUNDS.find(([key]) => key === id)?.[1] ?? "Phone default";
}
