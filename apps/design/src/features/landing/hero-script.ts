export interface HeroScene {
  prompt: string;
  typing: boolean;
  push: "none" | "running" | "done";
  // 0 before the first push, 1 with the small times, 2 with the buttons.
  version: 0 | 1 | 2;
  // Places on the board, null while the person is not there.
  liis: [number, number] | null;
  jaan: [number, number] | null;
  open: boolean;
  time: string | null;
  booked: boolean;
}

const ASK = "Add a page to book a pressing time, for desktop and phone.";
const FIX = "Liis can't read the times. Make them big buttons.";

function buildFrames() {
  let scene: HeroScene = {
    prompt: "",
    typing: true,
    push: "none",
    version: 0,
    liis: null,
    jaan: null,
    open: false,
    time: null,
    booked: false,
  };
  const frames: { ms: number; scene: HeroScene }[] = [];
  function show(change: Partial<HeroScene>, ms: number) {
    scene = { ...scene, ...change };
    frames.push({ ms, scene });
  }
  function type(text: string) {
    show({ prompt: "", typing: true, push: "none" }, 250);
    for (let end = 1; end <= text.length; end++)
      show({ prompt: text.slice(0, end) }, end % 6 === 0 ? 60 : 30);
    show({}, 300);
    show({ typing: false, push: "running" }, 1000);
  }

  show({}, 600);
  type(ASK);
  show({ push: "done", version: 1 }, 1300);
  show({ liis: [2800, 160] }, 80);
  show({ liis: [2310, 432] }, 1000);
  show({ jaan: [900, 640] }, 80);
  show({ jaan: [1960, 470], liis: [2120, 440] }, 900);
  show({ liis: [2300, 436] }, 700);
  type(FIX);
  show({ push: "done", version: 2 }, 1100);
  show({ liis: [2390, 470], jaan: [2130, 640] }, 1100);
  show({ open: true }, 1500);
  show({ time: "10:30" }, 900);
  show({ booked: true }, 0);
  return frames;
}

export const heroFrames = buildFrames();
