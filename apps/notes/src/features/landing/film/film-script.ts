import { packing, weekend } from "~/features/landing/demo-pages";

// Where the camera looks: a point in the 1280 by 800 app window and a zoom,
// for wide screens and for phones.
type Shot = {
  wide: [number, number, number];
  narrow: [number, number, number];
};

const SHOTS = {
  open: { wide: [640, 400, 0.6], narrow: [768, 400, 0.42] },
  write: { wide: [680, 330, 1.25], narrow: [556, 330, 0.95] },
  body: { wide: [680, 330, 1.25], narrow: [690, 330, 0.95] },
  link: { wide: [800, 350, 1.9], narrow: [900, 370, 1.12] },
  map: { wide: [640, 430, 1.02], narrow: [768, 480, 0.42] },
  follow: { wide: [670, 380, 1.2], narrow: [608, 400, 0.72] },
  backlink: { wide: [560, 520, 1.8], narrow: [530, 500, 1.1] },
  corner: { wide: [856, 225, 1.7], narrow: [1060, 240, 1] },
  dialog: { wide: [640, 240, 1.3], narrow: [640, 270, 0.74] },
  sent: { wide: [698, 410, 0.62], narrow: [1238, 430, 0.58] },
} satisfies Record<string, Shot>;

// Points the pointer goes to in the app window.
const SPOTS = {
  chip: [815, 283],
  back: [440, 545],
  share: [1100, 106],
  secret: [441, 256],
} satisfies Record<string, [number, number]>;

export type FilmScene = {
  page: "weekend" | "packing";
  title: string;
  before: string;
  // The text after "[[" while the link menu is open.
  query: string | null;
  linked: boolean;
  after: string;
  map: boolean;
  saving: boolean;
  dialog: boolean;
  shared: boolean;
  sent: boolean;
  pointer: [number, number] | null;
  pressed: boolean;
  curtain: boolean;
  shot: Shot;
};

type Frame = { ms: number; scene: FilmScene };

const RHYTHM = [0.8, 1.2, 0.9, 1.4, 0.7];

function buildFilm() {
  const opening: FilmScene = {
    page: "weekend",
    title: "",
    before: "",
    query: null,
    linked: false,
    after: "",
    map: false,
    saving: false,
    dialog: false,
    shared: false,
    sent: false,
    pointer: null,
    pressed: false,
    curtain: false,
    shot: SHOTS.open,
  };
  let scene = opening;
  const frames: Frame[] = [];
  const chapters: { label: string; start: number }[] = [];

  function show(change: Partial<FilmScene>, ms: number) {
    scene = { ...scene, ...change };
    frames.push({ ms, scene });
  }
  function type(
    field: "title" | "before" | "after",
    value: string,
    ms: number,
  ) {
    const start = scene[field];
    for (let end = 1; end <= value.length; end++)
      show(
        { [field]: start + value.slice(0, end), saving: true },
        ms * RHYTHM[end % RHYTHM.length]!,
      );
  }
  function click(spot: [number, number], travel: number) {
    show({ pointer: spot }, travel);
    show({ pressed: true }, 160);
    scene = { ...scene, pressed: false };
  }
  const chapter = (label: string) =>
    chapters.push({ label, start: frames.length });

  chapter("Write");
  show({}, 700);
  show({ shot: SHOTS.write }, 700);
  type("title", weekend.title, 70);
  show({}, 250);
  type("before", "The bus leaves Tallinn on Friday", 34);
  scene = { ...scene, shot: SHOTS.body };
  type("before", " at 16:20. Tick off the ", 34);

  chapter("Link");
  show({ shot: SHOTS.link }, 500);
  show({ query: "" }, 900);
  for (const query of ["p", "pa", "pac", "pack"]) show({ query }, 150);
  show({}, 700);
  show({ query: null, linked: true }, 800);
  type("after", " the night before.", 40);
  show({ shot: SHOTS.map }, 500);
  show({ map: true }, 1100);
  show({ saving: false }, 900);

  chapter("Follow");
  click(SPOTS.chip, 900);
  show({ page: "packing", shot: SHOTS.follow }, 1500);
  show({ shot: SHOTS.backlink }, 1700);
  click(SPOTS.back, 700);
  show({ page: "weekend", shot: SHOTS.corner }, 900);

  chapter("Share");
  click(SPOTS.share, 600);
  show({ dialog: true, shot: SHOTS.dialog }, 1100);
  click(SPOTS.secret, 700);
  show({ shared: true }, 1500);
  show({ dialog: false, pointer: null, shot: SHOTS.sent }, 700);
  show({ sent: true }, 4600);
  const still = frames.length - 1;
  show({ curtain: true }, 550);
  show({ ...opening, curtain: true }, 120);

  return { frames, chapters, still };
}

export const film = buildFilm();
export const linkedPage = packing;
