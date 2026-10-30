import { randomUUID } from "node:crypto";
import { describe, expect, it } from "vitest";
import { useEdgeTestWorkspace } from "~/features/load-balancers/server/edge-test-workspace";
import {
  TEST_CERTIFICATE,
  TEST_PRIVATE_KEY,
} from "~/providers/hetzner/fake/test-certificate";

const databaseUrl = process.env.TEST_DATABASE_URL;

const httpCheck = {
  protocol: "http",
  port: 80,
  http: { path: "/health" },
} as const;

describe.skipIf(!databaseUrl)("Load balancer operations (database)", () => {
  const t = useEdgeTestWorkspace(databaseUrl);

  async function onlyLoadBalancer(workspaceId: string) {
    const { db, cloud } = t.get();
    const [row] = await cloud.listResources(db, workspaceId, "load_balancer");
    if (!row) throw new Error("No load balancer row.");
    return row;
  }

  async function uploadCertificate(
    member: Awaited<ReturnType<typeof t.createMember>>,
    name: string,
  ) {
    const { stashPrivateKey } =
      await import("~/features/certificates/server/private-key-stash");
    const privateKeyRef = randomUUID();
    stashPrivateKey(privateKeyRef, TEST_PRIVATE_KEY);
    const uploaded = await t.runOk(member, "certificate.upload", {
      name,
      certificate: TEST_CERTIFICATE,
      privateKeyRef,
    });
    return uploaded.result as { id: string };
  }

  it("prices the plan from the quote and counts it against the quota", async () => {
    const { db, billing, pricing, ops } = t.get();
    const member = await t.createMember();
    const draft = await ops.loadBalancer.create.plan(
      { db, workspace: member.workspace, actor: member.actor },
      {
        name: "edge",
        type: "lb11",
        location: "fsn1",
        algorithm: "round_robin",
      },
    );
    const quote = await billing.quoteLoadBalancer(
      { type: "lb11", location: "fsn1" },
      pricing,
    );
    expect(draft).toMatchObject({
      paid: true,
      destructive: false,
      quota: { loadBalancers: 1 },
      cost: { monthlyCents: quote.monthlyCents },
    });
    expect(quote.monthlyCents).toBeGreaterThan(0);
  });

  it("runs a load balancer through targets, services, type change and delete with usage", async () => {
    const { db, cloud } = t.get();
    const member = await t.createMember();
    const other = await t.createMember();
    const created = await t.runOk(member, "load_balancer.create", {
      name: "edge",
      type: "lb11",
      location: "fsn1",
    });
    expect(created.decision).toEqual({ outcome: "confirm" });
    const lb = await onlyLoadBalancer(member.workspace.id);
    const ref = `${t.state.projectId}:load_balancer:${lb.hetznerId}`;
    expect(await t.usageOf(member.workspace.id)).toMatchObject([
      { resourceRef: ref, kind: "load_balancer", endedAt: null },
    ]);

    const second = await t.run(member, "load_balancer.create", {
      name: "edge-2",
      type: "lb11",
      location: "fsn1",
    });
    expect(second.planned.decision.outcome).toBe("reject");

    const web = await t.createServer(member, "web-1");
    const foreign = await t.createServer(other, "foreign");
    await expect(
      t.run(member, "load_balancer.add_target", {
        loadBalancerId: lb.id,
        serverId: foreign.id,
      }),
    ).rejects.toMatchObject({ message: "Server not found." });
    await expect(
      t.run(member, "load_balancer.add_target", {
        loadBalancerId: lb.id,
        serverId: web.id,
        type: "label_selector",
      }),
    ).rejects.toThrow(/Label selectors/);
    const added = await t.runOk(member, "load_balancer.add_target", {
      loadBalancerId: lb.id,
      serverId: web.id,
    });
    expect(added.decision).toEqual({ outcome: "auto" });

    const certificate = await uploadCertificate(member, "shop");
    await t.runOk(member, "load_balancer.add_service", {
      loadBalancerId: lb.id,
      service: {
        protocol: "https",
        listenPort: 443,
        destinationPort: 80,
        healthCheck: httpCheck,
        certificateIds: [certificate.id],
        stickySessions: true,
      },
    });
    const { getLoadBalancerDetail } =
      await import("~/features/load-balancers/server/service");
    const detail = await getLoadBalancerDetail(db, member.workspace.id, lb.id);
    expect(detail).toMatchObject({
      targets: [{ server: { id: web.id, name: "web-1" }, health: "healthy" }],
      services: [
        {
          protocol: "https",
          listenPort: 443,
          stickySessions: true,
          certificates: [{ id: certificate.id, name: "shop" }],
        },
      ],
    });

    await expect(
      t.run(member, "certificate.delete", { certificateId: certificate.id }),
    ).rejects.toThrow(/in use by load balancer "edge"/);

    const changed = await t.runOk(member, "load_balancer.change_type", {
      loadBalancerId: lb.id,
      type: "lb21",
    });
    expect(changed.plan.paid).toBe(true);
    const usage = await t.usageOf(member.workspace.id);
    expect(usage).toHaveLength(2);
    expect(usage[0]?.endedAt).not.toBeNull();
    expect(usage[1]).toMatchObject({ resourceRef: ref, endedAt: null });
    expect(usage[1]?.label).toContain("LB21");

    const removedService = await t.runOk(
      member,
      "load_balancer.delete_service",
      {
        loadBalancerId: lb.id,
        listenPort: 443,
      },
    );
    expect(removedService.plan.destructive).toBe(true);
    await t.runOk(member, "certificate.delete", {
      certificateId: certificate.id,
    });
    await t.runOk(member, "load_balancer.remove_target", {
      loadBalancerId: lb.id,
      serverId: web.id,
    });
    await expect(
      t.run(other, "load_balancer.delete", { loadBalancerId: lb.id }),
    ).rejects.toMatchObject({ message: "Load balancer not found." });
    const deleted = await t.runOk(member, "load_balancer.delete", {
      loadBalancerId: lb.id,
    });
    expect(deleted.plan.destructive).toBe(true);
    expect(
      await cloud.getResource(db, member.workspace.id, "load_balancer", lb.id),
    ).toBeNull();
    expect(
      (await t.usageOf(member.workspace.id)).every(
        (row) => row.endedAt !== null,
      ),
    ).toBe(true);
  });

  it("scopes the MCP tools to the workspace", async () => {
    const owner = await t.createMember();
    const other = await t.createMember();
    await t.runOk(owner, "load_balancer.create", {
      name: "mine",
      type: "lb11",
      location: "nbg1",
    });
    const lb = await onlyLoadBalancer(owner.workspace.id);
    const { listLoadBalancersTool, getLoadBalancerTool } =
      await import("~/features/load-balancers/server/mcp-tools");
    expect(
      (await listLoadBalancersTool.run(t.mcpContext(owner), {})).data,
    ).toMatchObject([{ id: lb.id, name: "mine" }]);
    expect(
      (await listLoadBalancersTool.run(t.mcpContext(other), {})).data,
    ).toEqual([]);
    await expect(
      getLoadBalancerTool.run(t.mcpContext(other), { loadBalancerId: lb.id }),
    ).rejects.toMatchObject({ code: "NOT_FOUND" });
  });
});
