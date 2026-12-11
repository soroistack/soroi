import { randomUUID } from "node:crypto";
import { describe, expect, it } from "vitest";
import { forget, listSaved, save } from "~/features/saved/server/saved-places";

describe("saved places", () => {
  it("keeps one home and one work per person, apart from other people", async () => {
    const me = randomUUID();
    const other = randomUUID();
    await save(me, {
      kind: "home",
      ref: "n1",
      name: "Kodu",
      position: [24.7, 59.4],
    });
    await save(me, {
      kind: "home",
      ref: "n2",
      name: "Uus kodu",
      position: [24.8, 59.5],
    });
    await save(me, {
      kind: "work",
      ref: "w3",
      name: "Kontor",
      position: [24.75, 59.43],
    });
    await save(other, {
      kind: "home",
      ref: "n9",
      name: "Naaber",
      position: [24.6, 59.3],
    });

    const mine = await listSaved(me);
    expect(mine.map((p) => [p.kind, p.name]).sort()).toEqual([
      ["home", "Uus kodu"],
      ["work", "Kontor"],
    ]);
    expect(mine.find((p) => p.kind === "home")!.position).toEqual([24.8, 59.5]);

    await forget(me, "home");
    expect((await listSaved(me)).map((p) => p.kind)).toEqual(["work"]);
    expect(await listSaved(other)).toHaveLength(1);

    await forget(me, "work");
    await forget(other, "home");
  });
});
