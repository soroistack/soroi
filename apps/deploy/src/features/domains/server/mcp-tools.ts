import { TRPCError } from "@trpc/server";
import { z } from "zod/v4";
import {
  NON_REFUNDABLE_NOTICE,
  searchDomainsInput,
} from "~/features/domains/domains";
import { defaultDomainDeps } from "~/features/domains/server/domain-deps";
import {
  listDomainOrders,
  listRegistrations,
  searchDomains,
} from "~/features/domains/server/service";
import { defineMcpTool } from "~/features/mcp/server/define-mcp-tool";

export const searchDomainsTool = defineMcpTool({
  name: "search_domains",
  title: "Search domains",
  description: `Checks which domains are free to buy and their prices in euro cents: the first year (priceCents) and each renewal (renewalCents). A bare name like "combobulator" tries .com .dev .app .io .ai .co .net .org .eu .ee .fi; a full domain checks it too. Status "premium" names cannot be bought; "in_orbit" means another Orbit workspace hosts it; "unknown" means the registry did not answer (try again). Buy with buy_domain. ${NON_REFUNDABLE_NOTICE}`,
  access: "read",
  input: searchDomainsInput,
  run: async ({ db, workspace }, input) => {
    const registrars = await defaultDomainDeps.registrars();
    if (!registrars.porkbun && !registrars.inwx) {
      throw new TRPCError({
        code: "PRECONDITION_FAILED",
        message: "Domain buying is not configured on this Orbit server.",
      });
    }
    const results = await searchDomains(
      db,
      workspace.id,
      input.query,
      defaultDomainDeps,
    );
    const free = results.filter((result) => result.status === "available");
    return {
      text: `${free.length} of ${results.length} domains are available.`,
      data: results,
    };
  },
});

export const listDomainOrdersTool = defineMcpTool({
  name: "list_domain_orders",
  title: "List domain orders",
  description:
    "Lists the workspace's domain purchases and renewals, newest first: domain, kind (register or renew), amount in euro cents, and status (quoted, authorized, charged, registering, active, failed_refunded, refund_failed, payment_failed, canceled). Also lists the domains the workspace owns with their expiry dates and auto-renew setting.",
  access: "read",
  input: z.object({}),
  run: async ({ db, workspace }) => {
    const [orders, domains] = await Promise.all([
      listDomainOrders(db, workspace.id),
      listRegistrations(db, workspace.id),
    ]);
    return {
      text: `${orders.length} domain orders, ${domains.length} domains.`,
      data: {
        orders,
        domains: domains.map((domain) => ({
          id: domain.id,
          name: domain.name,
          status: domain.status,
          expiresAt: domain.expiresAt,
          autoRenew: domain.autoRenew,
          renewalCents: domain.renewalCents,
          zoneId: domain.zoneId,
        })),
      },
    };
  },
});

export const domainTools = [searchDomainsTool, listDomainOrdersTool];
