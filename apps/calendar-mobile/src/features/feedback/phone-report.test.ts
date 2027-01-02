import { startReports } from "@soroi/phone-report";
import { expect, it, vi } from "vitest";

it("sends a fatal error before the app closes", async () => {
  const steps: string[] = [];
  let handler = (_error: unknown, _isFatal?: boolean) => {
    steps.push("closed");
  };
  const fetch = vi.fn(async (_url: string, _init: { body: string }) => {
    steps.push("sent");
    return { ok: true };
  });
  vi.stubGlobal("fetch", fetch);
  vi.stubGlobal("ErrorUtils", {
    getGlobalHandler: () => handler,
    setGlobalHandler: (next: typeof handler) => (handler = next),
  });
  startReports({
    name: "calendar-mobile",
    key: "pk_test",
    release: "1.0.0",
    system: "ios 26",
  });

  const error = new TypeError("undefined is not a function");
  error.stack =
    "TypeError: x\n    at DayView (address at index.android.bundle:1:23456)";
  handler(error, true);
  await vi.waitFor(() => expect(steps).toEqual(["sent", "closed"]));

  const event = JSON.parse(fetch.mock.calls[0]![1].body);
  expect(event).toMatchObject({
    level: "fatal",
    release: "1.0.0",
    exception: {
      type: "TypeError",
      frames: [
        {
          file: "index.android.bundle",
          function: "DayView",
          line: 1,
          column: 23456,
        },
      ],
    },
  });
});
