import { expect, it } from "vitest";
import {
  callLength,
  callStatus,
  meetCommand,
} from "~/features/calls/call-text";

const at = (minutes: number) => new Date(Date.UTC(2026, 11, 22, 9, minutes));

it("prints the length of a call", () => {
  expect(callLength(at(0), new Date(at(0).getTime() + 59_000))).toBe(
    "under a minute",
  );
  expect(callLength(at(0), at(12))).toBe("12 min");
  expect(callLength(at(0), at(60))).toBe("1 h");
  expect(callLength(at(0), at(125))).toBe("2 h 5 min");
});

it("tells the state of a call", () => {
  const call = {
    title: "",
    link: null,
    people: [],
    startedAt: at(0),
    endedAt: null,
  };
  expect(callStatus({ ...call, startedAt: null }, [])).toBe(
    "Nobody has joined yet",
  );
  expect(callStatus(call, ["Mari", "Jaan", "Liis", "Siim", "Ants"])).toBe(
    "Mari, Jaan, Liis, Siim and 1 more",
  );
  expect(callStatus({ ...call, endedAt: at(12) }, [])).toBe(
    "Ended, lasted 12 min",
  );
});

it("reads the /meet command only at the start of a message", () => {
  expect(meetCommand("/meet")).toBe("");
  expect(meetCommand("/meet  Price\nreview ")).toBe("Price review");
  expect(meetCommand("/meeting")).toBeNull();
  expect(meetCommand("try /meet")).toBeNull();
});
