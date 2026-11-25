import { describe, expect, it } from "vitest";
import { adoptionRefusal } from "~/features/servers/server/adopt-server";

const server = {
  name: "ubuntu-4gb-hel1-2",
  labels: {},
  serverType: {
    name: "cx23",
    cores: 2,
    memoryGb: 4,
    diskGb: 40,
    architecture: "x86" as const,
  },
  firewallIds: [],
};

describe("adoptionRefusal", () => {
  it("accepts an unlabelled x86 server without firewalls, whatever its own labels", () => {
    expect(adoptionRefusal(server, false)).toBe(null);
    expect(adoptionRefusal({ ...server, labels: { env: "prod" } }, false)).toBe(
      null,
    );
  });

  it("refuses a server that Dokkr records or labelled", () => {
    expect(adoptionRefusal(server, true)).toMatch(/already belongs to Dokkr/);
    for (const label of ["orbit.managed", "orbit.workspace", "orbit.system"]) {
      expect(
        adoptionRefusal({ ...server, labels: { [label]: "x" } }, false),
      ).toMatch(/already belongs to Dokkr/);
    }
  });

  it("refuses Arm servers and servers with cloud firewalls", () => {
    expect(
      adoptionRefusal(
        {
          ...server,
          serverType: { ...server.serverType, architecture: "arm" },
        },
        false,
      ),
    ).toMatch(/is Arm/);
    expect(adoptionRefusal({ ...server, firewallIds: [7] }, false)).toMatch(
      /has cloud firewalls/,
    );
  });
});
