import { describe, expect, it } from "vitest";
import { joinLink } from "~/features/events/join-link";

describe("joinLink", () => {
  it("turns a web link into a Join link", () => {
    expect(joinLink(" https://meet.soroi.dev/kfw-qmzt-hra ")).toBe(
      "https://meet.soroi.dev/kfw-qmzt-hra",
    );
  });

  it("ignores addresses and other schemes", () => {
    expect(joinLink("Narva mnt 5, Tallinn")).toBeNull();
    expect(joinLink("javascript:alert(1)")).toBeNull();
    expect(joinLink("https://a b")).toBeNull();
    expect(joinLink("")).toBeNull();
  });
});
