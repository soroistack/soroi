import type { z } from "zod/v4";
import type { PricingCache } from "~/features/billing/server/pricing-cache";
import type {
  CloudDeps,
  CloudResourceRow,
} from "~/features/cloud-resources/server/service";
import type { PlanCost } from "~/features/operations/operations";
import type { DbOrTx } from "~/platform/db";
import type { Clock } from "~/providers/hetzner/clock";
import type { LoadBalancerService } from "~/providers/hetzner/resources/load-balancers";
import { TRPCError } from "@trpc/server";
import { formatCents } from "~/features/billing/format-money";
import {
  callHetzner,
  defaultCloudDeps,
  explainHetznerError,
  finishActions,
  getOwnedServer,
  getResource,
  getResourceProvider,
  listResources,
  markGone,
  recordResource,
  requireWorkspaceCloud,
  updateResourceData,
} from "~/features/cloud-resources/server/service";
import {
  addTargetInput,
  algorithmLabel,
  changeAlgorithmInput,
  changeTypeInput,
  createLoadBalancerInput,
  deleteServiceInput,
  limitsOf,
  loadBalancerInput,
  removeTargetInput,
  serviceInput,
  typeLabel,
} from "~/features/load-balancers/load-balancers";
import {
  changeLoadBalancerUsage,
  closeLoadBalancerUsage,
  getOwnedLoadBalancer,
  openLoadBalancerUsage,
  quoteLoadBalancer,
  usageRef,
} from "~/features/load-balancers/server/service";
import { LOCATIONS } from "~/features/locations/locations";
import { networkZoneOf } from "~/features/networks/networks";
import {
  defineOperation,
  FREE,
} from "~/features/operations/server/define-operation";
import { hasHetznerCode } from "~/providers/hetzner/errors";

type LoadBalancerRow = CloudResourceRow<"load_balancer">;

// Tests pass a pricing cache and a clock backed by the fake Hetzner.
export type LoadBalancerDeps = CloudDeps & {
  clock?: Clock;
  pricing?: PricingCache;
};

function refuse(message: string) {
  return new TRPCError({ code: "PRECONDITION_FAILED", message });
}

function cityOf(location: string) {
  const entry = LOCATIONS.find((item) => item.code === location);
  return entry ? `${entry.city} (${entry.code})` : location;
}

function toPlanCost(
  quote: Awaited<ReturnType<typeof quoteLoadBalancer>>,
): PlanCost {
  return {
    lines: quote.lines.map((line) => ({
      label: line.label,
      monthlyCents: line.monthlyCents,
    })),
    monthlyCents: quote.monthlyCents,
  };
}

function subjectOf(row: { id: string; name: string } | null, name?: string) {
  return {
    type: "load_balancer" as const,
    id: row?.id ?? null,
    label: name ?? row?.name ?? "",
  };
}

async function assertNewName(db: DbOrTx, workspaceId: string, name: string) {
  const rows = await listResources(db, workspaceId, "load_balancer");
  if (rows.some((row) => row.name === name)) {
    throw new TRPCError({
      code: "CONFLICT",
      message: `A load balancer named "${name}" already exists. Choose another name.`,
    });
  }
}

// The network must belong to the workspace and have a subnet in the load balancer's network zone.
async function checkNetwork(
  db: DbOrTx,
  workspaceId: string,
  input: { networkId?: string; location: string },
) {
  if (!input.networkId) return null;
  const network = await getResource(
    db,
    workspaceId,
    "network",
    input.networkId,
  );
  if (!network) {
    throw new TRPCError({ code: "NOT_FOUND", message: "Network not found." });
  }
  const zone = networkZoneOf(input.location);
  if (!network.data.subnets.some((subnet) => subnet.networkZone === zone)) {
    throw refuse(
      `Network "${network.name}" has no subnet in ${zone ?? input.location}. Add one first.`,
    );
  }
  return network;
}

function hasServerTarget(row: LoadBalancerRow, serverHetznerId: number) {
  return row.data.targets.some(
    (target) => target.type === "server" && target.serverId === serverHetznerId,
  );
}

type ServiceRequest = z.infer<typeof serviceInput>["service"];

// Resolves Dokkr certificate IDs to the Hetzner IDs in the load balancer's project.
async function toProviderService(
  db: DbOrTx,
  workspaceId: string,
  row: LoadBalancerRow,
  service: ServiceRequest,
): Promise<{ service: LoadBalancerService; certificateNames: string[] }> {
  const certificates = await Promise.all(
    service.certificateIds.map(async (id) => {
      const certificate = await getResource(db, workspaceId, "certificate", id);
      if (
        !certificate ||
        certificate.hetznerProjectId !== row.hetznerProjectId
      ) {
        throw new TRPCError({
          code: "NOT_FOUND",
          message: "Certificate not found.",
        });
      }
      return certificate;
    }),
  );
  const http =
    service.protocol === "tcp"
      ? null
      : {
          stickySessions: service.stickySessions,
          cookieName: service.cookieName,
          cookieLifetimeSeconds: service.cookieLifetimeSeconds,
          certificateIds: certificates.map((entry) => Number(entry.hetznerId)),
          redirectHttp: service.redirectHttp,
        };
  return {
    service: {
      protocol: service.protocol,
      listenPort: service.listenPort,
      destinationPort: service.destinationPort,
      proxyprotocol: service.proxyprotocol,
      healthCheck: {
        protocol: service.healthCheck.protocol,
        port: service.healthCheck.port,
        intervalSeconds: service.healthCheck.intervalSeconds,
        timeoutSeconds: service.healthCheck.timeoutSeconds,
        retries: service.healthCheck.retries,
        http: service.healthCheck.http
          ? { ...service.healthCheck.http, response: null }
          : null,
      },
      http,
    },
    certificateNames: certificates.map((entry) => entry.name),
  };
}

function describeService(service: ServiceRequest, certificateNames: string[]) {
  const base = `${service.protocol.toUpperCase()} on port ${service.listenPort} to port ${service.destinationPort} of the targets`;
  const extras = [
    service.healthCheck.protocol === "http" && service.healthCheck.http
      ? `HTTP health check on ${service.healthCheck.http.path} port ${service.healthCheck.port}`
      : `TCP health check on port ${service.healthCheck.port}`,
    service.stickySessions ? "sticky sessions" : null,
    certificateNames.length > 0
      ? `certificate ${certificateNames.map((name) => `"${name}"`).join(", ")}`
      : null,
    service.redirectHttp ? "HTTP redirects to HTTPS" : null,
  ].filter(Boolean);
  return `${base}, ${extras.join(", ")}`;
}

export function createLoadBalancerOperations(
  deps: LoadBalancerDeps = defaultCloudDeps,
) {
  async function target(db: DbOrTx, row: { hetznerProjectId: string }) {
    const provider = await getResourceProvider(db, row, deps);
    return { projectId: row.hetznerProjectId, provider, clock: deps.clock };
  }

  async function refresh(
    db: DbOrTx,
    cloud: Awaited<ReturnType<typeof target>>,
    row: { id: string; hetznerId: string },
  ) {
    const fresh = await cloud.provider.getLoadBalancer(Number(row.hetznerId));
    if (fresh) {
      await updateResourceData(db, {
        id: row.id,
        kind: "load_balancer",
        data: fresh,
      });
    }
    return fresh;
  }

  const create = defineOperation({
    name: "load_balancer.create",
    description:
      "Creates a load balancer (lb11, lb21 or lb31) in a location with a public IPv4 and IPv6. Add server targets with load_balancer_add_target and services with load_balancer_add_service. Paid monthly; counts against the workspace's load balancer quota.",
    input: createLoadBalancerInput,
    plan: async ({ db, workspace }, input) => {
      await assertNewName(db, workspace.id, input.name);
      const network = await checkNetwork(db, workspace.id, input);
      const quote = await quoteLoadBalancer(input, deps.pricing);
      return {
        summary: `Create load balancer "${input.name}"`,
        effects: [
          `Create ${typeLabel(input.type)} load balancer "${input.name}" in ${cityOf(input.location)} with a public IPv4 and IPv6`,
          `Balance traffic by ${algorithmLabel(input.algorithm).toLowerCase()}`,
          ...(network ? [`Join network "${network.name}"`] : []),
          "It is billed every month until you delete it, also without targets",
        ],
        destructive: false,
        paid: true,
        cost: toPlanCost(quote),
        quota: { loadBalancers: 1 },
        subject: subjectOf(null, input.name),
      };
    },
    execute: async (ctx, input) => {
      const { db, workspace } = ctx;
      await assertNewName(db, workspace.id, input.name);
      const network = await checkNetwork(db, workspace.id, input);
      const quote = await quoteLoadBalancer(input, deps.pricing);
      const cloud = await requireWorkspaceCloud(db, workspace, deps);
      if (network && network.hetznerProjectId !== cloud.projectId) {
        throw new TRPCError({
          code: "NOT_FOUND",
          message: "Network not found.",
        });
      }
      const created = await callHetzner(
        "Soroi Deploy could not create the load balancer.",
        () =>
          cloud.provider.createLoadBalancer({
            name: cloud.toHetznerName(input.name),
            type: input.type,
            location: input.location,
            algorithm: input.algorithm,
            networkId: network ? Number(network.hetznerId) : undefined,
            labels: cloud.labels,
          }),
      );
      const row = await recordResource(db, {
        workspaceId: workspace.id,
        projectId: cloud.projectId,
        kind: "load_balancer",
        data: created.loadBalancer,
        name: input.name,
      });
      await openLoadBalancerUsage(db, {
        workspaceId: workspace.id,
        resourceRef: usageRef(cloud.projectId, created.loadBalancer.id),
        quote,
      });
      const lbTarget = {
        projectId: cloud.projectId,
        provider: cloud.provider,
        clock: deps.clock,
      };
      // Billing is open. A failed wait or read must not fail the plan, so it is only logged.
      try {
        await finishActions(ctx, lbTarget, [created.action]);
        await refresh(db, lbTarget, row);
      } catch (error) {
        console.error(
          `Load balancer ${row.id} was created, but its refresh failed`,
          error,
        );
      }
      return {
        id: row.id,
        name: row.name,
        ipv4: created.loadBalancer.ipv4,
        ipv6: created.loadBalancer.ipv6,
      };
    },
  });

  const remove = defineOperation({
    name: "load_balancer.delete",
    description:
      "Deletes a load balancer for good. Its public IPs are released, traffic stops and billing stops. The target servers stay.",
    input: loadBalancerInput,
    plan: async ({ db, workspace }, input) => {
      const row = await getOwnedLoadBalancer(
        db,
        workspace.id,
        input.loadBalancerId,
      );
      return {
        summary: `Delete load balancer "${row.name}"`,
        effects: [
          `Delete load balancer "${row.name}" (${typeLabel(row.data.type)}, ${cityOf(row.data.location)})`,
          `Its addresses ${[row.data.ipv4, row.data.ipv6].filter(Boolean).join(" and ")} are released and cannot be restored`,
          "The target servers keep running. Billing for the load balancer stops",
        ],
        destructive: true,
        paid: false,
        cost: FREE,
        subject: subjectOf(row),
      };
    },
    execute: async ({ db, workspace }, input) => {
      const row = await getOwnedLoadBalancer(
        db,
        workspace.id,
        input.loadBalancerId,
      );
      const provider = await getResourceProvider(db, row, deps);
      try {
        await provider.deleteLoadBalancer(Number(row.hetznerId));
      } catch (error) {
        if (!hasHetznerCode(error, "not_found")) {
          throw explainHetznerError(
            error,
            "Soroi Deploy could not delete the load balancer.",
          );
        }
      }
      await markGone(db, row.id);
      await closeLoadBalancerUsage(
        db,
        workspace.id,
        usageRef(row.hetznerProjectId, row.hetznerId),
      );
      return { id: row.id, name: row.name };
    },
  });

  async function checkChangeType(
    db: DbOrTx,
    workspaceId: string,
    input: z.infer<typeof changeTypeInput>,
  ) {
    const row = await getOwnedLoadBalancer(
      db,
      workspaceId,
      input.loadBalancerId,
    );
    if (row.data.type === input.type) {
      throw refuse(`"${row.name}" is already ${typeLabel(input.type)}.`);
    }
    const limits = limitsOf(input.type);
    if (
      limits &&
      (row.data.services.length > limits.services ||
        row.data.targets.length > limits.targets)
    ) {
      throw refuse(
        `${typeLabel(input.type)} allows ${limits.services} services and ${limits.targets} targets. "${row.name}" has ${row.data.services.length} and ${row.data.targets.length}.`,
      );
    }
    return row;
  }

  const changeType = defineOperation({
    name: "load_balancer.change_type",
    description:
      "Changes a load balancer to another type (lb11, lb21, lb31). Billing changes to the new type's monthly price.",
    input: changeTypeInput,
    plan: async ({ db, workspace }, input) => {
      const row = await checkChangeType(db, workspace.id, input);
      const [before, after] = await Promise.all([
        quoteLoadBalancer(
          { type: row.data.type, location: row.data.location },
          deps.pricing,
        ),
        quoteLoadBalancer(
          { type: input.type, location: row.data.location },
          deps.pricing,
        ),
      ]);
      return {
        summary: `Change "${row.name}" to ${typeLabel(input.type)}`,
        effects: [
          `Change load balancer "${row.name}" from ${typeLabel(row.data.type)} to ${typeLabel(input.type)}`,
          `The monthly price changes from ${formatCents(before.monthlyCents)} to ${formatCents(after.monthlyCents)}, excl. VAT`,
        ],
        destructive: false,
        paid: true,
        cost: toPlanCost(after),
        subject: subjectOf(row),
      };
    },
    execute: async (ctx, input) => {
      const row = await checkChangeType(ctx.db, ctx.workspace.id, input);
      const quote = await quoteLoadBalancer(
        { type: input.type, location: row.data.location },
        deps.pricing,
      );
      const cloud = await target(ctx.db, row);
      const action = await callHetzner(
        "Soroi Deploy could not change the type.",
        () =>
          cloud.provider.changeLoadBalancerType(
            Number(row.hetznerId),
            input.type,
          ),
      );
      await finishActions(ctx, cloud, [action]);
      await refresh(ctx.db, cloud, row);
      await changeLoadBalancerUsage(ctx.db, {
        workspaceId: ctx.workspace.id,
        resourceRef: usageRef(row.hetznerProjectId, row.hetznerId),
        quote,
      });
      return { id: row.id, type: input.type };
    },
  });

  const changeAlgorithm = defineOperation({
    name: "load_balancer.change_algorithm",
    description:
      "Changes how a load balancer picks a target: round_robin or least_connections. Free.",
    input: changeAlgorithmInput,
    plan: async ({ db, workspace }, input) => {
      const row = await getOwnedLoadBalancer(
        db,
        workspace.id,
        input.loadBalancerId,
      );
      return {
        summary: `Balance "${row.name}" by ${algorithmLabel(input.algorithm).toLowerCase()}`,
        effects: [
          `Change the algorithm of "${row.name}" from ${algorithmLabel(row.data.algorithm).toLowerCase()} to ${algorithmLabel(input.algorithm).toLowerCase()}`,
        ],
        destructive: false,
        paid: false,
        cost: FREE,
        subject: subjectOf(row),
      };
    },
    execute: async (ctx, input) => {
      const row = await getOwnedLoadBalancer(
        ctx.db,
        ctx.workspace.id,
        input.loadBalancerId,
      );
      const cloud = await target(ctx.db, row);
      const action = await callHetzner(
        "Soroi Deploy could not change the algorithm.",
        () =>
          cloud.provider.changeLoadBalancerAlgorithm(
            Number(row.hetznerId),
            input.algorithm,
          ),
      );
      await finishActions(ctx, cloud, [action]);
      await refresh(ctx.db, cloud, row);
      return { id: row.id, algorithm: input.algorithm };
    },
  });

  async function checkAddTarget(
    db: DbOrTx,
    workspaceId: string,
    input: z.infer<typeof addTargetInput>,
  ) {
    const row = await getOwnedLoadBalancer(
      db,
      workspaceId,
      input.loadBalancerId,
    );
    const server = await getOwnedServer(
      db,
      workspaceId,
      input.serverId,
      row.hetznerProjectId,
    );
    if (hasServerTarget(row, Number(server.hetznerId))) {
      throw new TRPCError({
        code: "CONFLICT",
        message: `Server "${server.name}" is already a target of "${row.name}".`,
      });
    }
    const limits = limitsOf(row.data.type);
    if (limits && row.data.targets.length >= limits.targets) {
      throw refuse(
        `"${row.name}" has the most targets ${typeLabel(row.data.type)} allows. Change to a larger type first.`,
      );
    }
    if (input.usePrivateIp) {
      const shared = server.data.privateNetworks.some((net) =>
        row.data.privateNetworks.some((own) => own.networkId === net.networkId),
      );
      if (!shared) {
        throw refuse(
          `Server "${server.name}" and "${row.name}" share no network. Attach both to one network or use the public IP.`,
        );
      }
    }
    return { row, server };
  }

  const addTarget = defineOperation({
    name: "load_balancer.add_target",
    description:
      "Adds one of the workspace's servers as a target of a load balancer, by its Soroi Deploy server ID. Label selector and IP targets are not allowed. Free.",
    input: addTargetInput,
    plan: async ({ db, workspace }, input) => {
      const { row, server } = await checkAddTarget(db, workspace.id, input);
      return {
        summary: `Add "${server.name}" to "${row.name}"`,
        effects: [
          `Send traffic of load balancer "${row.name}" to server "${server.name}" on its ${input.usePrivateIp ? "private" : "public"} IP`,
          ...(row.data.services.length === 0
            ? [
                "The load balancer has no services yet. Add one to forward traffic",
              ]
            : []),
        ],
        destructive: false,
        paid: false,
        cost: FREE,
        subject: subjectOf(row),
      };
    },
    execute: async (ctx, input) => {
      const { row, server } = await checkAddTarget(
        ctx.db,
        ctx.workspace.id,
        input,
      );
      const cloud = await target(ctx.db, row);
      const action = await callHetzner(
        "Soroi Deploy could not add the target.",
        () =>
          cloud.provider.addLoadBalancerServerTarget(Number(row.hetznerId), {
            serverId: Number(server.hetznerId),
            usePrivateIp: input.usePrivateIp,
          }),
      );
      await finishActions(ctx, cloud, [action]);
      await refresh(ctx.db, cloud, row);
      return { id: row.id, serverId: server.id };
    },
  });

  async function checkRemoveTarget(
    db: DbOrTx,
    workspaceId: string,
    input: z.infer<typeof removeTargetInput>,
  ) {
    const row = await getOwnedLoadBalancer(
      db,
      workspaceId,
      input.loadBalancerId,
    );
    const server = await getOwnedServer(
      db,
      workspaceId,
      input.serverId,
      row.hetznerProjectId,
    );
    if (!hasServerTarget(row, Number(server.hetznerId))) {
      throw refuse(`Server "${server.name}" is not a target of "${row.name}".`);
    }
    return { row, server };
  }

  const removeTarget = defineOperation({
    name: "load_balancer.remove_target",
    description:
      "Removes a server from a load balancer's targets. The server stops receiving its traffic. Free.",
    input: removeTargetInput,
    plan: async ({ db, workspace }, input) => {
      const { row, server } = await checkRemoveTarget(db, workspace.id, input);
      return {
        summary: `Remove "${server.name}" from "${row.name}"`,
        effects: [
          `Stop sending traffic of load balancer "${row.name}" to server "${server.name}"`,
          "The server keeps running",
        ],
        destructive: true,
        paid: false,
        cost: FREE,
        subject: subjectOf(row),
      };
    },
    execute: async (ctx, input) => {
      const { row, server } = await checkRemoveTarget(
        ctx.db,
        ctx.workspace.id,
        input,
      );
      const cloud = await target(ctx.db, row);
      const action = await callHetzner(
        "Soroi Deploy could not remove the target.",
        () =>
          cloud.provider.removeLoadBalancerServerTarget(
            Number(row.hetznerId),
            Number(server.hetznerId),
          ),
      );
      await finishActions(ctx, cloud, [action]);
      await refresh(ctx.db, cloud, row);
      return { id: row.id, serverId: server.id };
    },
  });

  async function checkService(
    db: DbOrTx,
    workspaceId: string,
    input: z.infer<typeof serviceInput>,
    mode: "add" | "update",
  ) {
    const row = await getOwnedLoadBalancer(
      db,
      workspaceId,
      input.loadBalancerId,
    );
    const ports = row.data.services.map((service) => service.listenPort);
    const exists = ports.includes(input.service.listenPort);
    if (mode === "add" && exists) {
      throw new TRPCError({
        code: "CONFLICT",
        message: `"${row.name}" already listens on port ${input.service.listenPort}. Edit that service instead.`,
      });
    }
    if (mode === "update" && !exists) {
      throw refuse(
        `"${row.name}" has no service on port ${input.service.listenPort}.`,
      );
    }
    if (mode === "add" && input.service.redirectHttp && ports.includes(80)) {
      throw refuse(
        `"${row.name}" already uses port 80. HTTP redirect needs it.`,
      );
    }
    const limits = limitsOf(row.data.type);
    if (
      mode === "add" &&
      limits &&
      row.data.services.length >= limits.services
    ) {
      throw refuse(
        `"${row.name}" has the most services ${typeLabel(row.data.type)} allows. Change to a larger type first.`,
      );
    }
    const converted = await toProviderService(
      db,
      workspaceId,
      row,
      input.service,
    );
    return { row, ...converted };
  }

  function serviceOperation(mode: "add" | "update") {
    return defineOperation({
      name:
        mode === "add"
          ? "load_balancer.add_service"
          : "load_balancer.update_service",
      description:
        mode === "add"
          ? "Adds a service to a load balancer: protocol http, https or tcp, listen and destination port, health check, sticky sessions, and for https the workspace's certificates. Free."
          : "Replaces the settings of a load balancer's service, found by its listen port. The listen port cannot change. Free.",
      input: serviceInput,
      plan: async ({ db, workspace }, input) => {
        const { row, certificateNames } = await checkService(
          db,
          workspace.id,
          input,
          mode,
        );
        return {
          summary: `${mode === "add" ? "Add" : "Update"} port ${input.service.listenPort} on "${row.name}"`,
          effects: [
            `${mode === "add" ? "Forward" : "Change the service to forward"} ${describeService(input.service, certificateNames)}`,
          ],
          destructive: false,
          paid: false,
          cost: FREE,
          subject: subjectOf(row),
        };
      },
      execute: async (ctx, input) => {
        const { row, service } = await checkService(
          ctx.db,
          ctx.workspace.id,
          input,
          mode,
        );
        const cloud = await target(ctx.db, row);
        const action = await callHetzner(
          "Soroi Deploy could not save the service.",
          () =>
            mode === "add"
              ? cloud.provider.addLoadBalancerService(
                  Number(row.hetznerId),
                  service,
                )
              : cloud.provider.updateLoadBalancerService(
                  Number(row.hetznerId),
                  service,
                ),
        );
        await finishActions(ctx, cloud, [action]);
        await refresh(ctx.db, cloud, row);
        return { id: row.id, listenPort: input.service.listenPort };
      },
    });
  }

  const addService = serviceOperation("add");
  const updateService = serviceOperation("update");

  async function checkDeleteService(
    db: DbOrTx,
    workspaceId: string,
    input: z.infer<typeof deleteServiceInput>,
  ) {
    const row = await getOwnedLoadBalancer(
      db,
      workspaceId,
      input.loadBalancerId,
    );
    const service = row.data.services.find(
      (entry) => entry.listenPort === input.listenPort,
    );
    if (!service) {
      throw refuse(`"${row.name}" has no service on port ${input.listenPort}.`);
    }
    return { row, service };
  }

  const deleteService = defineOperation({
    name: "load_balancer.delete_service",
    description:
      "Deletes a load balancer's service by its listen port. Traffic on that port stops. Free.",
    input: deleteServiceInput,
    plan: async ({ db, workspace }, input) => {
      const { row, service } = await checkDeleteService(
        db,
        workspace.id,
        input,
      );
      return {
        summary: `Delete port ${input.listenPort} on "${row.name}"`,
        effects: [
          `Delete the ${service.protocol.toUpperCase()} service on port ${service.listenPort} of "${row.name}"`,
          `Traffic to port ${service.listenPort} stops`,
        ],
        destructive: true,
        paid: false,
        cost: FREE,
        subject: subjectOf(row),
      };
    },
    execute: async (ctx, input) => {
      const { row } = await checkDeleteService(ctx.db, ctx.workspace.id, input);
      const cloud = await target(ctx.db, row);
      const action = await callHetzner(
        "Soroi Deploy could not delete the service.",
        () =>
          cloud.provider.deleteLoadBalancerService(
            Number(row.hetznerId),
            input.listenPort,
          ),
      );
      await finishActions(ctx, cloud, [action]);
      await refresh(ctx.db, cloud, row);
      return { id: row.id, listenPort: input.listenPort };
    },
  });

  return {
    create,
    remove,
    changeType,
    changeAlgorithm,
    addTarget,
    removeTarget,
    addService,
    updateService,
    deleteService,
  };
}

export const loadBalancerOperations = createLoadBalancerOperations();
