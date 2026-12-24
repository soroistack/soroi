import { definePlugin } from "nitro";

import { forgetWords } from "../src/features/summary/server/service";
import { db } from "../src/platform/db";

const EVERY_MS = 60 * 60_000;

// What people said is only for the AI summary, so it does not stay.
export default definePlugin(() => {
  const tick = () =>
    forgetWords(db).catch((error: unknown) =>
      console.error("could not delete old words", error),
    );
  setTimeout(tick, 30_000);
  setInterval(tick, EVERY_MS).unref();
});
