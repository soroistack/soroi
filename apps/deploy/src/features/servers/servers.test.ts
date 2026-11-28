import { describe, expect, it } from "vitest";
import {
  createServerInput,
  serverDotStatus,
  serverNameSchema,
} from "~/features/servers/servers";

describe("server input", () => {
  it("accepts hostname-safe names only", () => {
    expect(serverNameSchema.parse(" web-1 ")).toBe("web-1");
    for (const bad of ["Web", "-web", "web-", "web_1", "a.b", ""]) {
      expect(serverNameSchema.safeParse(bad).success).toBe(false);
    }
  });

  it("needs at least one SSH key and defaults to public IPs without backups", () => {
    const base = {
      name: "web-1",
      location: "fsn1",
      serverType: "CX23",
      image: "ubuntu-24.04",
    };
    expect(
      createServerInput.safeParse({ ...base, sshKeyIds: [] }).success,
    ).toBe(false);
    const parsed = createServerInput.parse({
      ...base,
      sshKeyIds: ["00000000-0000-4000-8000-000000000000"],
    });
    expect(parsed).toMatchObject({
      serverType: "cx23",
      publicIpv4: true,
      publicIpv6: true,
      backups: false,
    });
  });

  it("maps Hetzner states to status dots", () => {
    expect(serverDotStatus("running")).toBe("running");
    expect(serverDotStatus("initializing")).toBe("starting");
    expect(serverDotStatus("rebuilding")).toBe("starting");
    expect(serverDotStatus("deleting")).toBe("stopping");
    expect(serverDotStatus("off")).toBe("off");
    expect(serverDotStatus("unknown")).toBe("error");
  });
});
