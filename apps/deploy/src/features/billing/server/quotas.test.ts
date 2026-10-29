import { describe, expect, it } from "vitest";
import { QUOTA_TIERS } from "~/features/billing/billing";
import {
  effectiveLimits,
  evaluateQuota,
  quotaTierOf,
  usageFromOpenIntervals,
} from "~/features/billing/server/quotas";

const none = {
  servers: 0,
  volumeGb: 0,
  managedDatabases: 0,
  primaryIpv4: 0,
  loadBalancers: 0,
};

describe("quotas", () => {
  it("starts on the starter tier and steps up after the first paid invoice", () => {
    expect(quotaTierOf(false)).toBe("starter");
    expect(quotaTierOf(true)).toBe("established");
    expect(effectiveLimits("starter", null)).toEqual(QUOTA_TIERS.starter);
    expect(effectiveLimits("established", null).servers).toBe(10);
  });

  it("applies operator overrides per field", () => {
    const limits = effectiveLimits("starter", {
      servers: 5,
      dedicatedCpu: true,
      volumeGb: null,
      managedDatabases: null,
      primaryIpv4: 0,
      loadBalancers: null,
    });
    expect(limits).toEqual({
      ...QUOTA_TIERS.starter,
      servers: 5,
      dedicatedCpu: true,
      primaryIpv4: 0,
    });
  });

  it("counts open intervals by kind", () => {
    expect(
      usageFromOpenIntervals([
        { kind: "server", quantity: 1 },
        { kind: "server", quantity: 1 },
        { kind: "server_backup", quantity: 1 },
        { kind: "volume", quantity: 40 },
        { kind: "volume", quantity: 10 },
        { kind: "primary_ipv4", quantity: 1 },
        { kind: "primary_ipv6", quantity: 1 },
        { kind: "database_server", quantity: 1 },
        { kind: "load_balancer", quantity: 1 },
      ]),
    ).toEqual({
      servers: 2,
      volumeGb: 50,
      managedDatabases: 1,
      primaryIpv4: 1,
      loadBalancers: 1,
    });
  });

  it("passes plans without a delta and plans that free quota", () => {
    const full = { ...none, servers: 3 };
    expect(evaluateQuota(QUOTA_TIERS.starter, full, undefined)).toEqual({
      ok: true,
    });
    expect(evaluateQuota(QUOTA_TIERS.starter, full, { servers: -1 })).toEqual({
      ok: true,
    });
  });

  it("blocks a plan that goes over a limit and states the numbers", () => {
    const used = { ...none, servers: 3 };
    const result = evaluateQuota(QUOTA_TIERS.starter, used, {
      servers: 1,
      serverType: "cx23",
    });
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.reason).toContain("3 servers and uses 3");
    expect(
      evaluateQuota(
        QUOTA_TIERS.starter,
        { ...none, volumeGb: 180 },
        {
          volumeGb: 20,
        },
      ),
    ).toEqual({ ok: true });
    expect(
      evaluateQuota(
        QUOTA_TIERS.starter,
        { ...none, volumeGb: 180 },
        {
          volumeGb: 21,
        },
      ).ok,
    ).toBe(false);
  });

  it("blocks dedicated vCPU types until the tier or an override allows them", () => {
    const delta = { servers: 1, serverType: "ccx13" };
    const blocked = evaluateQuota(QUOTA_TIERS.starter, none, delta);
    expect(blocked.ok).toBe(false);
    if (!blocked.ok) expect(blocked.reason).toContain("CCX");
    expect(evaluateQuota(QUOTA_TIERS.established, none, delta)).toEqual({
      ok: true,
    });
    // A resize to CCX adds no server but still needs the permission.
    expect(
      evaluateQuota(QUOTA_TIERS.starter, none, { serverType: "CCX23" }).ok,
    ).toBe(false);
  });
});
