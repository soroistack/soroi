import { describe, expect, it } from "vitest";
import { renamedLabels } from "~/features/cloud-resources/server/rename-labels";

describe("renamedLabels", () => {
  it("renames orbit.* keys and keeps the others", () => {
    expect(
      renamedLabels({
        "orbit.managed": "true",
        "orbit.workspace": "w1",
        team: "ops",
      }),
    ).toEqual({
      "dokkr.managed": "true",
      "dokkr.workspace": "w1",
      team: "ops",
    });
  });

  it("changes nothing on labels without old keys", () => {
    expect(renamedLabels({ "dokkr.managed": "true" })).toBeNull();
    expect(renamedLabels({})).toBeNull();
  });
});
