import type { StoredEvent } from "~/features/issues/activity";
import { describe, expect, test } from "vitest";
import {
  changesOf,
  eventWrite,
  foldSummary,
  MERGE_WINDOW_MS,
  timeline,
} from "~/features/issues/activity";

const before = {
  stateId: "todo",
  priority: 0,
  assigneeId: null,
  title: "Fix login",
  labelIds: ["bug", "web"],
};

describe("changesOf", () => {
  test("ignores fields that stay the same or are left out", () => {
    expect(changesOf(before, {})).toEqual([]);
    expect(
      changesOf(before, { stateId: "todo", title: "Fix login", priority: 0 }),
    ).toEqual([]);
    expect(changesOf(before, { labelIds: ["web", "bug"] })).toEqual([]);
  });

  test("records each changed field", () => {
    expect(
      changesOf(before, {
        stateId: "done",
        priority: 2,
        assigneeId: "mari",
        title: "Fix sign-in",
      }),
    ).toEqual([
      { kind: "status", from: "todo", to: "done" },
      { kind: "priority", from: "0", to: "2" },
      { kind: "assignee", from: null, to: "mari" },
      { kind: "title", from: "Fix login", to: "Fix sign-in" },
    ]);
  });

  test("records an unassign", () => {
    expect(
      changesOf({ ...before, assigneeId: "mari" }, { assigneeId: null }),
    ).toEqual([{ kind: "assignee", from: "mari", to: null }]);
  });

  test("records labels one by one", () => {
    expect(changesOf(before, { labelIds: ["web", "urgent"] })).toEqual([
      { kind: "label_added", from: null, to: "urgent" },
      { kind: "label_removed", from: null, to: "bug" },
    ]);
  });
});

describe("eventWrite", () => {
  const now = new Date("2026-12-04T12:00:00Z");
  const event = (fields: Partial<StoredEvent>): StoredEvent => ({
    id: "e1",
    actorId: "mari",
    kind: "status",
    from: "todo",
    to: "doing",
    createdAt: new Date(now.getTime() - 10_000),
    ...fields,
  });

  test("inserts the first change", () => {
    expect(
      eventWrite(
        { kind: "status", from: "todo", to: "doing" },
        "mari",
        [],
        now,
      ),
    ).toEqual({ action: "insert" });
  });

  test("moves a quick second change into the last event", () => {
    expect(
      eventWrite(
        { kind: "status", from: "doing", to: "done" },
        "mari",
        [event({})],
        now,
      ),
    ).toEqual({ action: "update", id: "e1", to: "done" });
  });

  test("drops the event when the field is back where it began", () => {
    expect(
      eventWrite(
        { kind: "status", from: "doing", to: "todo" },
        "mari",
        [event({})],
        now,
      ),
    ).toEqual({ action: "delete", id: "e1" });
  });

  test("keeps changes by other people and older changes apart", () => {
    const change = { kind: "status", from: "doing", to: "done" } as const;
    expect(eventWrite(change, "jaan", [event({})], now)).toEqual({
      action: "insert",
    });
    expect(
      eventWrite(
        change,
        "mari",
        [event({ createdAt: new Date(now.getTime() - MERGE_WINDOW_MS) })],
        now,
      ),
    ).toEqual({ action: "insert" });
  });

  test("keeps other fields apart", () => {
    expect(
      eventWrite(
        { kind: "priority", from: "0", to: "1" },
        "mari",
        [event({})],
        now,
      ),
    ).toEqual({ action: "insert" });
  });

  test("a label removed right after it was added leaves nothing", () => {
    const added = event({ kind: "label_added", from: null, to: "bug" });
    expect(
      eventWrite(
        { kind: "label_removed", from: null, to: "bug" },
        "mari",
        [added],
        now,
      ),
    ).toEqual({ action: "delete", id: "e1" });
    expect(
      eventWrite(
        { kind: "label_removed", from: null, to: "web" },
        "mari",
        [added],
        now,
      ),
    ).toEqual({ action: "insert" });
  });
});

describe("timeline", () => {
  const at = (minute: number) => new Date(Date.UTC(2026, 11, 4, 12, minute));
  const events = (...minutes: number[]) =>
    minutes.map((m) => ({ id: `e${m}`, createdAt: at(m) }));

  test("puts events and comments in time order", () => {
    const items = timeline(events(1, 3), [{ id: "c2", createdAt: at(2) }]);
    expect(items.map((i) => i.type)).toEqual(["event", "comment", "event"]);
  });

  test("keeps a short run of events open", () => {
    const items = timeline(events(1, 2, 3), []);
    expect(items.map((i) => i.type)).toEqual(["event", "event", "event"]);
  });

  test("folds a long run and keeps its last two in view", () => {
    const items = timeline(events(1, 2, 3, 4, 5, 6), [
      { id: "c7", createdAt: at(7) },
    ]);
    expect(items.map((i) => i.type)).toEqual([
      "hidden",
      "event",
      "event",
      "comment",
    ]);
    const hidden = items[0];
    expect(hidden?.type === "hidden" && hidden.events.map((e) => e.id)).toEqual(
      ["e1", "e2", "e3", "e4"],
    );
  });

  test("folds each run on its own", () => {
    const items = timeline(events(1, 2, 3, 4, 6, 7), [
      { id: "c5", createdAt: at(5) },
    ]);
    expect(items.map((i) => i.type)).toEqual([
      "hidden",
      "event",
      "event",
      "comment",
      "event",
      "event",
    ]);
  });
});

describe("foldSummary", () => {
  test("names each field once", () => {
    expect(foldSummary(["status"])).toBe("changed status");
    expect(foldSummary(["status", "assignee", "status"])).toBe(
      "changed status and assignee",
    );
    expect(
      foldSummary(["assignee", "status", "label_added", "label_removed"]),
    ).toBe("changed assignee, status, and labels");
  });
});
