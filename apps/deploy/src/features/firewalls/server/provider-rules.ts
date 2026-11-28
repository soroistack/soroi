import type { FirewallRuleInput } from "~/features/firewalls/firewalls";
import { TRPCError } from "@trpc/server";
import { validateTenantOutboundRules } from "~/features/cloud-resources/server/service";
import { normalizeRule } from "~/features/firewalls/firewalls";

// Schema validation already ran. Execute checks again, because the rules reach Hetzner from here.
export function toProviderRules(rules: FirewallRuleInput[]) {
  const normalized = rules.map(normalizeRule);
  const outbound = validateTenantOutboundRules(normalized);
  if (!outbound.ok) {
    throw new TRPCError({
      code: "PRECONDITION_FAILED",
      message: outbound.reason,
    });
  }
  return normalized.map((rule) => ({
    direction: rule.direction,
    protocol: rule.protocol,
    port: rule.port,
    sourceIps: rule.direction === "in" ? rule.ips : [],
    destinationIps: rule.direction === "out" ? rule.ips : [],
    description: rule.description,
  }));
}
