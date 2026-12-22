import type { Project } from "~/features/sync/types";
import { expect, it } from "vitest";
import { recentOf } from "~/features/projects/recent";

const project = (id: string, archived = false): Project => ({
  id,
  name: id,
  color: "teal",
  client: null,
  archived,
});

it("shows offline work first, each thing once, and no archived projects", () => {
  const entry = {
    id: "1",
    startedAt: "2026-12-08T08:00:00.000Z",
    endedAt: null,
    locked: false,
    updatedAt: null,
  };
  expect(
    recentOf(
      [
        { ...entry, description: "On the train", projectId: "app" },
        { ...entry, description: "", projectId: null },
      ],
      [
        { description: "Old", projectId: "gone" },
        { description: "On the train", projectId: "app" },
        { description: "Sync", projectId: null },
      ],
      [project("app"), project("gone", true)],
    ),
  ).toEqual([
    { description: "On the train", projectId: "app" },
    { description: "Sync", projectId: null },
  ]);
});
