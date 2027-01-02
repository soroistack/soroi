import { localTime } from "~/features/events/event-form";
import {
  home,
  jaan,
  liis,
  weekend,
  weekendEvents,
  work,
  ZONE,
} from "~/features/landing/demo-week";
import { keyIn } from "~/features/views/days";

export type HeroScene = {
  ticked: string[];
  // How many events of the weekend are in Mari's calendar.
  added: number;
  // The half hour under the pointer, where the next event goes.
  spot: { day: string; minutes: number } | null;
  // The typed part of the title while the new event is open.
  title: string | null;
  saving: boolean;
};

function buildFrames() {
  let scene: HeroScene = {
    ticked: [work.id, weekend.id],
    added: 0,
    spot: null,
    title: null,
    saving: false,
  };
  const frames: { ms: number; scene: HeroScene }[] = [];
  function show(change: Partial<HeroScene>, ms: number) {
    scene = { ...scene, ...change };
    frames.push({ ms, scene });
  }

  show({}, 1200);
  for (const row of [home, liis, jaan])
    show({ ticked: [...scene.ticked, row.id] }, 1100);
  show({}, 500);
  weekendEvents.forEach((event, index) => {
    const [hours, minutes] = localTime(event.start, ZONE)
      .split(":")
      .map(Number) as [number, number];
    show(
      {
        spot: {
          day: keyIn(event.start, ZONE),
          minutes: hours * 60 + (minutes < 30 ? 0 : 30),
        },
      },
      index === 0 ? 700 : 360,
    );
    // The film shows the dialog once and cuts it from the other events.
    if (index === 0) {
      show({ title: "" }, 450);
      for (let end = 1; end <= event.title.length; end++)
        show({ title: event.title.slice(0, end) }, 70);
      show({}, 700);
      show({ saving: true }, 160);
    }
    show(
      { title: null, saving: false, spot: null, added: index + 1 },
      index === 0 ? 800 : 400,
    );
  });
  return frames;
}

export const heroFrames = buildFrames();
