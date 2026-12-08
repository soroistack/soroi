import type { Entry, Op } from "~/features/sync/types";
import { describe, expect, it } from "vitest";
import { threadWithOps, withOps } from "~/features/sync/overlay";

const entry = (
  id: string,
  startedAt: string,
  endedAt: string | null,
): Entry => ({
  id,
  description: id,
  projectId: null,
  startedAt,
  endedAt,
  locked: false,
  updatedAt: "2026-12-08T08:00:00.000Z",
});

describe("withOps", () => {
  it("stops the running timer when another starts", () => {
    const view = withOps(
      [entry("desk", "2026-12-08T08:00:00.000Z", null)],
      [
        {
          op: "1",
          kind: "start",
          id: "phone",
          at: "2026-12-08T09:00:00.000Z",
          description: "Call",
          projectId: null,
        },
      ],
    );
    expect(view.map((item) => [item.id, item.endedAt])).toEqual([
      ["phone", null],
      ["desk", "2026-12-08T09:00:00.000Z"],
    ]);
    expect(view[0]!.pending).toBe(true);
  });

  it("files a late offline start before a newer running timer, as the server does", () => {
    const view = withOps(
      [entry("desk", "2026-12-08T09:30:00.000Z", null)],
      [
        {
          op: "1",
          kind: "start",
          id: "phone",
          at: "2026-12-08T09:00:00.000Z",
          description: "",
          projectId: null,
        },
      ],
    );
    expect(view.find((item) => item.id === "desk")!.endedAt).toBeNull();
    expect(view.find((item) => item.id === "phone")!.endedAt).toBe(
      "2026-12-08T09:30:00.000Z",
    );
  });

  it("applies stop, update and delete in order", () => {
    const ops: Op[] = [
      { op: "1", kind: "stop", id: "a", at: "2026-12-08T10:00:00.000Z" },
      { op: "2", kind: "update", id: "a", base: null, description: "Fixed" },
      { op: "3", kind: "delete", id: "b", base: null },
    ];
    const view = withOps(
      [
        entry("a", "2026-12-08T09:00:00.000Z", null),
        entry("b", "2026-12-07T09:00:00.000Z", "2026-12-07T10:00:00.000Z"),
      ],
      ops,
    );
    expect(view).toHaveLength(1);
    expect(view[0]).toMatchObject({
      id: "a",
      description: "Fixed",
      endedAt: "2026-12-08T10:00:00.000Z",
    });
  });

  it("adds unsent answers to the end of a thread once", () => {
    const thread = threadWithOps(
      {
        question: {
          id: "q",
          askedBy: "boss",
          personId: "me",
          entryId: null,
          startDate: null,
          endDate: null,
          status: "open",
          createdAt: "2026-12-08T08:00:00.000Z",
        },
        messages: [
          {
            id: "m1",
            authorId: "boss",
            body: "Why?",
            createdAt: "2026-12-08T08:00:00.000Z",
          },
        ],
        entries: [],
        changes: [],
      },
      [
        {
          op: "1",
          kind: "reply",
          id: "m1",
          questionId: "q",
          body: "Dup",
          at: "x",
        },
        {
          op: "2",
          kind: "reply",
          id: "m2",
          questionId: "q",
          body: "A call.",
          at: "2026-12-08T09:00:00.000Z",
        },
        {
          op: "3",
          kind: "reply",
          id: "m3",
          questionId: "other",
          body: "No",
          at: "x",
        },
      ],
      "me",
    );
    expect(thread.messages.map((message) => message.body)).toEqual([
      "Why?",
      "A call.",
    ]);
    expect(thread.messages[1]).toMatchObject({ authorId: "me", pending: true });
  });
});
