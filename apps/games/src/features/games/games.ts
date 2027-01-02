export type Game = {
  id: string;
  name: string;
  line: string;
  about: string;
  // Where the browser version runs.
  play: string;
  release: string;
  controls?: [does: string, keys: string][];
  places?: { id: string; name: string }[];
};

export const games: Game[] = [
  {
    id: "kickback",
    name: "Kickback",
    line: "A fast 2D shooter on a map you can break.",
    about:
      "Two teams fight over five outposts, on eight maps from old trenches to a dam. Take them, hold them, and blow holes through walls and hills on the way. Bots fill the empty places, so there is always a round to join.",
    play: "https://kickback.kaarel.dev/play/",
    release: "latest/download",
    controls: [
      ["Move", "A D"],
      ["Shoot", "Left mouse"],
      ["Aim", "Right mouse"],
      ["Jump, hold for higher", "W"],
      ["Crouch, roll while running", "S"],
      ["Sprint", "Shift"],
      ["Throw a grenade", "Space"],
      ["Reload", "R"],
      ["Revive a teammate", "E"],
      ["Loadout", "B"],
    ],
  },
  {
    id: "tenths",
    name: "Tenths",
    line: "Find the fast line, then take a tenth off it.",
    about:
      "A racing game about one more try. A track takes about a minute, a new start takes one key, and your own best run drives beside you as a ghost. There is a new track every day, and in the download four people can race on one screen with their phones as controllers.",
    play: "https://tenths.soroi.dev/",
    release: "download/tenths-v0.1.0",
    places: [
      { id: "low-tide", name: "Low Tide" },
      { id: "lantern-hill", name: "Lantern Hill" },
      { id: "high-crown", name: "High Crown" },
      { id: "night-shift", name: "Night Shift" },
    ],
  },
];

export const source = "https://github.com/soroistack/soroi-games";

export const systems = [
  { name: "Windows", ending: "windows-x86_64.zip" },
  { name: "macOS", ending: "macos.zip" },
  { name: "Linux", ending: "linux-x86_64.tar.gz" },
];

export function downloadUrl(game: Game, ending: string) {
  return `${source}/releases/${game.release}/${game.id}-${ending}`;
}
