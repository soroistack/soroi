import { describe, expect, it } from "vitest";
import {
  addTargetInput,
  serviceSchema,
  targetHealth,
} from "~/features/load-balancers/load-balancers";

const loadBalancerId = "7f1c3a9e-0d4b-4c55-9a0e-1b2c3d4e5f60";
const serverId = "1f1c3a9e-0d4b-4c55-9a0e-1b2c3d4e5f61";
const tcpCheck = { protocol: "tcp", port: 80 } as const;

describe("load balancer targets", () => {
  it("allows server targets only", () => {
    expect(addTargetInput.parse({ loadBalancerId, serverId })).toEqual({
      loadBalancerId,
      serverId,
      type: "server",
      usePrivateIp: false,
    });
    const selector = addTargetInput.safeParse({
      loadBalancerId,
      serverId,
      type: "label_selector",
      labelSelector: "role=web",
    });
    expect(selector.success).toBe(false);
    expect(selector.error?.issues[0]?.message).toMatch(/Label selectors/);
    expect(
      addTargetInput.safeParse({ loadBalancerId, type: "ip", ip: "192.0.2.1" })
        .success,
    ).toBe(false);
  });

  it("is healthy only when every port is healthy", () => {
    expect(targetHealth([])).toBe("unknown");
    expect(targetHealth([{ status: "healthy" }, { status: "healthy" }])).toBe(
      "healthy",
    );
    expect(targetHealth([{ status: "healthy" }, { status: "unhealthy" }])).toBe(
      "unhealthy",
    );
    expect(targetHealth([{ status: "healthy" }, { status: "unknown" }])).toBe(
      "unknown",
    );
  });
});

describe("load balancer services", () => {
  it("fills defaults for an HTTP service", () => {
    expect(
      serviceSchema.parse({
        protocol: "http",
        listenPort: 80,
        destinationPort: 8080,
        healthCheck: { protocol: "http", port: 8080, http: {} },
      }),
    ).toMatchObject({
      proxyprotocol: false,
      stickySessions: false,
      certificateIds: [],
      healthCheck: {
        intervalSeconds: 15,
        http: { path: "/", statusCodes: ["2??", "3??"] },
      },
    });
  });

  it("needs certificates for HTTPS and refuses them elsewhere", () => {
    const https = serviceSchema.safeParse({
      protocol: "https",
      listenPort: 443,
      destinationPort: 80,
      healthCheck: tcpCheck,
    });
    expect(https.error?.issues[0]?.message).toMatch(/needs a certificate/);
    const tcp = serviceSchema.safeParse({
      protocol: "tcp",
      listenPort: 5432,
      destinationPort: 5432,
      healthCheck: tcpCheck,
      certificateIds: [serverId],
      stickySessions: true,
    });
    expect(tcp.error?.issues.map((issue) => issue.path[0])).toEqual([
      "certificateIds",
      "stickySessions",
    ]);
    expect(
      serviceSchema.safeParse({
        protocol: "http",
        listenPort: 0,
        destinationPort: 80,
        healthCheck: tcpCheck,
      }).success,
    ).toBe(false);
  });
});
