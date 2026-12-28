import type { EmailStatus } from "~/features/emails/email-status";
import type { DemoStep } from "~/features/landing/demo-mails";
import {
  bounced,
  earlier,
  grete,
  suppressed,
} from "~/features/landing/demo-mails";

// The e-mails the shop sends in the film, in the order they go out.
export const heroMails = [grete, bounced, suppressed] as const;

export type Trip = "waits" | "out" | "arrived" | "back" | "home";

export interface HeroScene {
  // The side a phone looks at. Wide screens show both.
  side: "ours" | "theirs";
  // The e-mail in the request, and how much of its address and subject is typed.
  request: number;
  to: number;
  subject: number;
  accepted: boolean;
  // How many of heroMails are in the log.
  logged: number;
  statuses: [EmailStatus, EmailStatus, EmailStatus];
  // Where the envelopes to Grete and to the old shop are.
  first: Trip;
  second: Trip;
  refused: boolean;
  latest: DemoStep;
}

function buildFrames() {
  let scene: HeroScene = {
    side: "ours",
    request: 0,
    to: 99,
    subject: 99,
    accepted: false,
    logged: 0,
    statuses: ["queued", "queued", "queued"],
    first: "waits",
    second: "waits",
    refused: false,
    latest: earlier[0]!.steps.at(-1)!,
  };
  const frames: { ms: number; scene: HeroScene }[] = [];
  function show(change: Partial<HeroScene>, ms: number) {
    scene = { ...scene, ...change };
    frames.push({ ms, scene });
  }
  function type(field: "to" | "subject", text: string) {
    for (let count = 2; count < text.length + 2; count += 2)
      show({ [field]: count }, 40);
    show({}, 200);
  }

  show({}, 1500);
  show({ accepted: true }, 400);
  show({ logged: 1, latest: grete.steps[0] }, 800);
  show({ statuses: ["sent", "queued", "queued"], latest: grete.steps[1] }, 500);
  show({ side: "theirs", first: "out" }, 1100);
  show(
    {
      first: "arrived",
      statuses: ["delivered", "queued", "queued"],
      latest: grete.steps[2],
    },
    2200,
  );

  show({ side: "ours", request: 1, to: 0, subject: 0, accepted: false }, 700);
  type("to", bounced.to[0]!);
  type("subject", bounced.subject);
  show({ accepted: true }, 400);
  show({ logged: 2, latest: bounced.steps[0] }, 800);
  show(
    { statuses: ["delivered", "sent", "queued"], latest: bounced.steps[1] },
    500,
  );
  show({ side: "theirs", second: "out" }, 1100);
  show({ refused: true }, 1300);
  show({ side: "ours", second: "back" }, 1000);
  show(
    {
      second: "home",
      statuses: ["delivered", "bounced", "queued"],
      latest: bounced.steps[2],
    },
    2800,
  );

  show({ request: 2, subject: 0, accepted: false }, 700);
  type("subject", suppressed.subject);
  show({ accepted: true }, 400);
  show({ logged: 3, latest: suppressed.steps[0] }, 900);
  show(
    {
      statuses: ["delivered", "bounced", "suppressed"],
      latest: suppressed.steps[1],
    },
    0,
  );
  return frames;
}

export const heroFrames = buildFrames();
