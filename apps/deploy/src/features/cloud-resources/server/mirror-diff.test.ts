import type { KnownRow } from "~/features/cloud-resources/server/mirror-diff";
import { describe, expect, it } from "vitest";
import { diffMirror } from "~/features/cloud-resources/server/mirror-diff";

const listedAt = new Date("2026-10-29T12:00:00Z");
const before = new Date("2026-10-29T11:58:00Z");
const after = new Date("2026-10-29T12:00:01Z");
const workspaceA = "aaaaaaaa-0000-4000-8000-000000000001";
const workspaceB = "bbbbbbbb-0000-4000-8000-000000000002";
const stranger = "cccccccc-0000-4000-8000-000000000003";

function fetched(
  id: number,
  labels: Record<string, string> = {},
  data: Record<string, unknown> = {},
) {
  return {
    fields: {
      hetznerId: String(id),
      hetznerName: `item-${id}`,
      labels,
      status: null,
      location: null,
    },
    data: { id, labels, ...data },
  };
}

function known(id: number, overrides: Partial<KnownRow> = {}): KnownRow {
  return {
    id: `row-${id}`,
    hetznerId: String(id),
    workspaceId: workspaceA,
    syncedAt: before,
    goneAt: null,
    data: { id, labels: {} },
    ...overrides,
  };
}

const placed = new Set([workspaceA, workspaceB]);
const managed = (workspaceId: string) => ({
  "dokkr.workspace": workspaceId,
  "dokkr.managed": "true",
});

describe("diffMirror", () => {
  it("updates changed rows and only touches unchanged ones", () => {
    const diff = diffMirror({
      known: [known(1), known(2)],
      fetched: [fetched(1), fetched(2, {}, { status: "running" })],
      placedWorkspaceIds: placed,
      listedAt,
    });
    expect(diff.unchanged).toEqual(["row-1"]);
    expect(diff.updates.map((update) => update.rowId)).toEqual(["row-2"]);
    expect(diff.gones).toEqual([]);
    expect(diff.adoptions).toEqual([]);
  });

  it("treats data with another key order as unchanged", () => {
    const diff = diffMirror({
      known: [known(1, { data: { labels: {}, id: 1 } })],
      fetched: [fetched(1)],
      placedWorkspaceIds: placed,
      listedAt,
    });
    expect(diff.unchanged).toEqual(["row-1"]);
  });

  it("marks rows gone when Hetzner no longer lists them", () => {
    const diff = diffMirror({
      known: [known(1), known(2)],
      fetched: [fetched(1)],
      placedWorkspaceIds: placed,
      listedAt,
    });
    expect(diff.gones).toEqual(["row-2"]);
  });

  it("does not mark gone rows again", () => {
    const diff = diffMirror({
      known: [known(2, { goneAt: before })],
      fetched: [],
      placedWorkspaceIds: placed,
      listedAt,
    });
    expect(diff.gones).toEqual([]);
  });

  it("revives a gone row that Hetzner lists again", () => {
    const diff = diffMirror({
      known: [known(1, { goneAt: before })],
      fetched: [fetched(1)],
      placedWorkspaceIds: placed,
      listedAt,
    });
    expect(diff.updates.map((update) => update.rowId)).toEqual(["row-1"]);
  });

  it("leaves rows written after the list started alone", () => {
    const diff = diffMirror({
      known: [known(1, { syncedAt: after }), known(2, { syncedAt: after })],
      fetched: [fetched(1, {}, { status: "changed" })],
      placedWorkspaceIds: placed,
      listedAt,
    });
    expect(diff).toEqual({
      updates: [],
      unchanged: [],
      gones: [],
      adoptions: [],
    });
  });

  it("adopts unknown resources labelled for a workspace placed in the project", () => {
    const diff = diffMirror({
      known: [],
      fetched: [
        fetched(10, managed(workspaceA)),
        fetched(11, managed(workspaceB)),
      ],
      placedWorkspaceIds: placed,
      listedAt,
    });
    expect(
      diff.adoptions.map((adoption) => [
        adoption.workspaceId,
        adoption.resource.fields.hetznerId,
      ]),
    ).toEqual([
      [workspaceA, "10"],
      [workspaceB, "11"],
    ]);
  });

  it("adopts Dokkr system resources without a workspace", () => {
    const diff = diffMirror({
      known: [],
      fetched: [
        fetched(20, { "dokkr.system": "egress", "dokkr.managed": "true" }),
      ],
      placedWorkspaceIds: placed,
      listedAt,
    });
    expect(diff.adoptions).toHaveLength(1);
    expect(diff.adoptions[0]?.workspaceId).toBeNull();
  });

  it("ignores unlabelled, foreign and half-labelled resources", () => {
    const diff = diffMirror({
      known: [],
      fetched: [
        fetched(30),
        fetched(31, managed(stranger)),
        fetched(32, { "dokkr.workspace": workspaceA }),
        fetched(33, { "dokkr.managed": "true" }),
        fetched(34, { "dokkr.managed": "false", "dokkr.system": "egress" }),
      ],
      placedWorkspaceIds: placed,
      listedAt,
    });
    expect(diff.adoptions).toEqual([]);
  });

  it("never moves a known row to another workspace", () => {
    const diff = diffMirror({
      known: [known(1, { workspaceId: workspaceA })],
      fetched: [fetched(1, managed(workspaceB), { name: "moved" })],
      placedWorkspaceIds: placed,
      listedAt,
    });
    expect(diff.adoptions).toEqual([]);
    expect(diff.updates[0]?.workspaceId).toBe(workspaceA);
  });
});
