// The code that is there from the start.
export const heroSetup = `import { createEmail } from "@soroi/sdk/email";

const email = createEmail({
  key: process.env.SOROI_SEND_KEY,
  from: "tellimused@kaskjatamm.ee",
});`;

// The e-mails the shop sends in the film, in the order they go out.
export const heroCalls = [
  {
    id: "grete",
    code: `await email.send({
  to: "grete.saar@kodupost.ee",
  subject: "Thank you for order 1204",
  html: receipt(order),
});`,
  },
  {
    id: "kati",
    code: `await email.send({
  to: "kati.kask@kodupost.ee",
  subject: "Set a new password",
  html: passwordLink(user),
});`,
  },
];

export type Trip = "waits" | "out" | "arrived";

export interface HeroScene {
  // The side a phone looks at. Wide screens show both.
  side: "ours" | "theirs";
  // How much of each call is typed, if it was accepted, and where its e-mail is.
  typed: [number, number];
  accepted: [boolean, boolean];
  trips: [Trip, Trip];
}

function buildFrames() {
  let scene: HeroScene = {
    side: "ours",
    typed: [heroCalls[0]!.code.length, 0],
    accepted: [false, false],
    trips: ["waits", "waits"],
  };
  const frames: { ms: number; scene: HeroScene }[] = [];
  function show(change: Partial<HeroScene>, ms: number) {
    scene = { ...scene, ...change };
    frames.push({ ms, scene });
  }

  show({}, 1500);
  show({ accepted: [true, false] }, 700);
  show({ side: "theirs", trips: ["out", "waits"] }, 1100);
  show({ trips: ["arrived", "waits"] }, 2600);

  const [first, second] = heroCalls.map(({ code }) => code.length) as [
    number,
    number,
  ];
  show({ side: "ours" }, 900);
  for (let count = 2; count < second; count += 2)
    show({ typed: [first, count] }, 40);
  show({ typed: [first, second] }, 700);
  show({ accepted: [true, true] }, 700);
  show({ side: "theirs", trips: ["arrived", "out"] }, 1100);
  show({ trips: ["arrived", "arrived"] }, 0);
  return frames;
}

export const heroFrames = buildFrames();
