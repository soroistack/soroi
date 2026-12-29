export type Game = {
  id: string;
  name: string;
  line: string;
  about: string;
  // Where the browser version runs.
  play?: string;
  // The GitHub repository whose latest release has the downloads, and how their file names start.
  release: { repository: string; file: string };
  controls: [does: string, keys: string, pad?: string][];
  boards: boolean;
};

export const games: Game[] = [
  {
    id: "tenths",
    name: "Tenths",
    line: "Find the fast line, then take a tenth off it.",
    about:
      "A racing game about one more try. A lap takes about 40 seconds, a new start takes one key, and your own best run drives ahead of you as a ghost. Twelve tracks, a new one every day, and a builder for your own.",
    release: { repository: "kaareloun/tenths", file: "tenths" },
    controls: [
      ["Gas", "W", "RT"],
      ["Steer", "A D", "Left stick"],
      ["Brake", "S", "LT"],
      ["Slide", "Tap the brake in a corner", "Tap the brake in a corner"],
      ["Back to the checkpoint", "Enter", "B"],
      ["Start over", "R", "Y"],
    ],
    boards: true,
  },
  {
    id: "kickback",
    name: "Kickback",
    line: "A fast 2D shooter on a map you can break.",
    about:
      "Two teams fight over five outposts across a ruined town. Take them, hold them, and blow holes through walls and hills on the way. Bots fill the empty places, so there is always a round to join.",
    play: "https://kickback.kaarel.dev/play/",
    release: { repository: "kaareloun/kickback", file: "kickback" },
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
    boards: false,
  },
];

export const systems = [
  { id: "windows", name: "Windows", ending: "windows-x86_64.zip" },
  { id: "macos", name: "macOS", ending: "macos.zip" },
  { id: "linux", name: "Linux", ending: "linux-x86_64.tar.gz" },
] as const;

export function downloadUrl(game: Game, ending: string) {
  return `https://github.com/${game.release.repository}/releases/latest/download/${game.release.file}-${ending}`;
}
