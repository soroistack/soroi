import { localTime } from "~/features/events/event-form";
import { weekendEvents, ZONE } from "~/features/landing/demo-week";
import { keyIn } from "~/features/views/days";

export type HeroScene = {
  // How many events of the weekend are in Mari's calendar.
  added: number;
  // The half hour under the pointer, where the next event goes.
  spot: { day: string; minutes: number } | null;
  // The typed part of the title while the new event is open.
  title: string | null;
  saving: boolean;
  sharing: boolean;
  // Jaan gets access first, then Liis.
  sharedWith: number;
  // Liis has added the calendar to her list, and this many of its events have arrived.
  listed: boolean;
  arrived: number;
};

function buildFrames() {
  let scene: HeroScene = {
    added: 0,
    spot: null,
    title: null,
    saving: false,
    sharing: false,
    sharedWith: 0,
    listed: false,
    arrived: 0,
  };
  const frames: { ms: number; scene: HeroScene }[] = [];
  function show(change: Partial<HeroScene>, ms: number) {
    scene = { ...scene, ...change };
    frames.push({ ms, scene });
  }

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
      index === 0 ? 600 : 320,
    );
    // The film shows the dialog once and cuts it from the other events.
    if (index === 0) {
      show({ title: "" }, 400);
      for (let end = 1; end <= event.title.length; end++)
        show({ title: event.title.slice(0, end) }, 60);
      show({}, 550);
      show({ saving: true }, 160);
    }
    show(
      { title: null, saving: false, spot: null, added: index + 1 },
      index === 0 ? 650 : 340,
    );
  });
  show({}, 300);
  show({ sharing: true }, 1500);
  show({ sharedWith: 1 }, 800);
  show({ sharedWith: 2 }, 1900);
  show({ listed: true }, 450);
  weekendEvents.forEach((_, index) => show({ arrived: index + 1 }, 240));
  return frames;
}

export const heroFrames = buildFrames();
