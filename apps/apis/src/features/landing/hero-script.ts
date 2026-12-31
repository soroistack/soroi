export const heroRoute = {
  before: `const booking = z.object({
  sauna: z.string(),
  start: z.iso.datetime(),
  hours: z.int().min(2).max(8),`,
  added: "  guests: z.int().max(12).optional(),",
  after: `});

bookings.post("/", signedIn, async (c) => {
  const wish = booking.parse(await c.req.json());
  return c.json(await hold(wish), 201);
});`,
};

export const heroPrompt = "Add guests to a booking and update the API docs";

export interface HeroScene {
  // How many characters of the prompt and of the new line are there.
  asked: number;
  typed: number;
  // The agent saved the change, so the page shows it.
  saved: boolean;
}

function buildFrames() {
  const frames: { ms: number; scene: HeroScene }[] = [];
  const show = (scene: HeroScene, ms: number) => frames.push({ ms, scene });
  const asked = heroPrompt.length;
  const typed = heroRoute.added.length;

  show({ asked: 0, typed: 0, saved: false }, 1200);
  for (let count = 2; count < asked; count += 2)
    show({ asked: count, typed: 0, saved: false }, 45);
  show({ asked, typed: 0, saved: false }, 800);
  for (let count = 3; count < typed; count += 3)
    show({ asked, typed: count, saved: false }, 40);
  show({ asked, typed, saved: false }, 900);
  show({ asked, typed, saved: true }, 0);
  return frames;
}

export const heroFrames = buildFrames();
