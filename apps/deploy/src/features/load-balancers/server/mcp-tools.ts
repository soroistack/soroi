import { TRPCError } from "@trpc/server";
import { z } from "zod/v4";
import {
  getLoadBalancerDetail,
  listLoadBalancers,
} from "~/features/load-balancers/server/service";
import { defineMcpTool } from "~/features/mcp/server/define-mcp-tool";

export const listLoadBalancersTool = defineMcpTool({
  name: "list_load_balancers",
  title: "List load balancers",
  description:
    "Lists the load balancers of the workspace: type, location, public IPs, algorithm, number of services and targets, and how many targets are healthy.",
  access: "read",
  input: z.object({}),
  run: async ({ db, workspace }) => {
    const loadBalancers = await listLoadBalancers(db, workspace.id);
    return {
      text: `${loadBalancers.length} load balancers.`,
      data: loadBalancers,
    };
  },
});

export const getLoadBalancerTool = defineMcpTool({
  name: "get_load_balancer",
  title: "Get load balancer",
  description:
    "Shows one load balancer: its services (ports, protocol, health check, certificates), its server targets with health per port, its networks, and the servers that can still be added as targets.",
  access: "read",
  input: z.object({
    loadBalancerId: z
      .uuid()
      .describe("The Soroi Deploy ID of the load balancer."),
  }),
  run: async ({ db, workspace }, input) => {
    const detail = await getLoadBalancerDetail(
      db,
      workspace.id,
      input.loadBalancerId,
    );
    if (!detail) {
      throw new TRPCError({
        code: "NOT_FOUND",
        message: "Load balancer not found.",
      });
    }
    return {
      text: `${detail.name}: ${detail.serviceCount} services, ${detail.healthyTargets} of ${detail.targetCount} targets healthy.`,
      data: detail,
    };
  },
});

export const loadBalancerTools = [listLoadBalancersTool, getLoadBalancerTool];
