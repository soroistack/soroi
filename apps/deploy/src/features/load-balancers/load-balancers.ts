import { z } from "zod/v4";
import { LOCATION_CODES } from "~/features/locations/locations";
import { resourceNameSchema } from "~/features/networks/networks";

// Capacity of each type. Prices come from the price list at run time.
export const LOAD_BALANCER_TYPES = [
  { name: "lb11", label: "LB11", services: 5, targets: 25 },
  { name: "lb21", label: "LB21", services: 15, targets: 75 },
  { name: "lb31", label: "LB31", services: 30, targets: 150 },
] as const;
export const LOAD_BALANCER_TYPE_NAMES = ["lb11", "lb21", "lb31"] as const;
export type LoadBalancerTypeName = (typeof LOAD_BALANCER_TYPE_NAMES)[number];

export const ALGORITHMS = ["round_robin", "least_connections"] as const;
export type Algorithm = (typeof ALGORITHMS)[number];

export const PROTOCOLS = ["http", "https", "tcp"] as const;
export type Protocol = (typeof PROTOCOLS)[number];

export function algorithmLabel(algorithm: Algorithm) {
  return algorithm === "round_robin" ? "Round robin" : "Least connections";
}

export function typeLabel(type: string) {
  return type.toUpperCase();
}

export function limitsOf(type: string) {
  return LOAD_BALANCER_TYPES.find((entry) => entry.name === type) ?? null;
}

const id = (what: string) =>
  z.uuid().describe(`The Soroi Deploy ID of the ${what}.`);
const port = z
  .int("Enter a port number.")
  .min(1, "Use a port from 1 to 65535.")
  .max(65_535, "Use a port from 1 to 65535.");

export const createLoadBalancerInput = z.object({
  name: resourceNameSchema,
  type: z
    .enum(LOAD_BALANCER_TYPE_NAMES)
    .describe(
      "lb11 (5 services, 25 targets), lb21 (15, 75) or lb31 (30, 150).",
    ),
  location: z.enum(LOCATION_CODES).describe("Location code, e.g. fsn1."),
  algorithm: z.enum(ALGORITHMS).default("round_robin"),
  networkId: id("private network to join")
    .optional()
    .describe(
      "Optional Soroi Deploy network ID. The load balancer joins it and can reach targets on their private IPs.",
    ),
});

export const loadBalancerInput = z.object({
  loadBalancerId: id("load balancer"),
});

export const changeTypeInput = z.object({
  loadBalancerId: id("load balancer"),
  type: z.enum(LOAD_BALANCER_TYPE_NAMES),
});

export const changeAlgorithmInput = z.object({
  loadBalancerId: id("load balancer"),
  algorithm: z.enum(ALGORITHMS),
});

// Only servers the workspace owns. Label selectors would match servers of other workspaces.
export const addTargetInput = z.object({
  loadBalancerId: id("load balancer"),
  type: z
    .literal("server", {
      error:
        "Only server targets are allowed. Label selectors and IP targets could reach servers of other workspaces.",
    })
    .default("server"),
  serverId: id("server"),
  usePrivateIp: z
    .boolean()
    .default(false)
    .describe(
      "Send traffic to the server's private IP. The load balancer and the server must share a network.",
    ),
});

export const removeTargetInput = z.object({
  loadBalancerId: id("load balancer"),
  serverId: id("server"),
});

export const healthCheckSchema = z.object({
  protocol: z.enum(["tcp", "http"]),
  port,
  intervalSeconds: z.int().min(3).max(60).default(15),
  timeoutSeconds: z.int().min(1).max(60).default(10),
  retries: z.int().min(0).max(5).default(3),
  http: z
    .object({
      domain: z.string().trim().max(253).nullable().default(null),
      path: z
        .string()
        .trim()
        .startsWith("/", 'The path starts with "/".')
        .max(255)
        .default("/"),
      statusCodes: z
        .array(
          z
            .string()
            .regex(/^[1-5][0-9?]{2}$/, 'Use codes like "200" or "2??".'),
        )
        .min(1)
        .max(10)
        .default(["2??", "3??"]),
      tls: z.boolean().default(false),
    })
    .nullable()
    .default(null),
});

export const serviceSchema = z
  .object({
    protocol: z.enum(PROTOCOLS),
    listenPort: port,
    destinationPort: port,
    proxyprotocol: z.boolean().default(false),
    healthCheck: healthCheckSchema,
    stickySessions: z.boolean().default(false),
    cookieName: z
      .string()
      .regex(/^[A-Za-z0-9_-]{1,64}$/, "Use letters, digits, - and _.")
      .default("HCLBSTICKY"),
    cookieLifetimeSeconds: z
      .int()
      .min(1)
      .max(86_400 * 7)
      .default(300),
    certificateIds: z
      .array(z.uuid())
      .max(10)
      .default([])
      .describe(
        "Soroi Deploy certificate IDs. HTTPS services need at least one.",
      ),
    redirectHttp: z
      .boolean()
      .default(false)
      .describe("HTTPS only: also listen on port 80 and redirect to HTTPS."),
  })
  .superRefine((service, ctx) => {
    if (service.protocol === "https" && service.certificateIds.length === 0) {
      ctx.addIssue({
        code: "custom",
        path: ["certificateIds"],
        message: "An HTTPS service needs a certificate.",
      });
    }
    if (service.protocol !== "https" && service.certificateIds.length > 0) {
      ctx.addIssue({
        code: "custom",
        path: ["certificateIds"],
        message: "Only HTTPS services use certificates.",
      });
    }
    if (service.protocol !== "https" && service.redirectHttp) {
      ctx.addIssue({
        code: "custom",
        path: ["redirectHttp"],
        message: "Only HTTPS services redirect HTTP.",
      });
    }
    if (service.protocol === "tcp" && service.stickySessions) {
      ctx.addIssue({
        code: "custom",
        path: ["stickySessions"],
        message: "TCP services have no sticky sessions.",
      });
    }
    if (service.healthCheck.protocol === "http" && !service.healthCheck.http) {
      ctx.addIssue({
        code: "custom",
        path: ["healthCheck", "http"],
        message: "An HTTP health check needs a path.",
      });
    }
  });

export type ServiceInput = z.input<typeof serviceSchema>;

export const serviceInput = z.object({
  loadBalancerId: id("load balancer"),
  service: serviceSchema,
});

export const deleteServiceInput = z.object({
  loadBalancerId: id("load balancer"),
  listenPort: port,
});

export const LOAD_BALANCER_OPERATIONS = [
  "load_balancer.create",
  "load_balancer.delete",
  "load_balancer.change_type",
  "load_balancer.change_algorithm",
  "load_balancer.add_target",
  "load_balancer.remove_target",
  "load_balancer.add_service",
  "load_balancer.update_service",
  "load_balancer.delete_service",
] as const;

export const planLoadBalancerInput = z.discriminatedUnion("operation", [
  z.object({
    operation: z.literal("load_balancer.create"),
    input: createLoadBalancerInput,
  }),
  z.object({
    operation: z.literal("load_balancer.delete"),
    input: loadBalancerInput,
  }),
  z.object({
    operation: z.literal("load_balancer.change_type"),
    input: changeTypeInput,
  }),
  z.object({
    operation: z.literal("load_balancer.change_algorithm"),
    input: changeAlgorithmInput,
  }),
  z.object({
    operation: z.literal("load_balancer.add_target"),
    input: addTargetInput,
  }),
  z.object({
    operation: z.literal("load_balancer.remove_target"),
    input: removeTargetInput,
  }),
  z.object({
    operation: z.literal("load_balancer.add_service"),
    input: serviceInput,
  }),
  z.object({
    operation: z.literal("load_balancer.update_service"),
    input: serviceInput,
  }),
  z.object({
    operation: z.literal("load_balancer.delete_service"),
    input: deleteServiceInput,
  }),
]);

// "healthy" only when every service reports healthy for the target.
export function targetHealth(
  statuses: readonly { status: "healthy" | "unhealthy" | "unknown" }[],
) {
  if (statuses.length === 0) return "unknown" as const;
  if (statuses.every((entry) => entry.status === "healthy")) {
    return "healthy" as const;
  }
  if (statuses.some((entry) => entry.status === "unhealthy")) {
    return "unhealthy" as const;
  }
  return "unknown" as const;
}
