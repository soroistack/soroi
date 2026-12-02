import { TRPCError } from "@trpc/server";
import { z } from "zod/v4";
import {
  NON_REFUNDABLE_NOTICE,
  searchDomainsInput,
  TRANSFER_UNLOCK_NOTICE,
  transferDomainInput,
  VAT_NOTICE,
} from "~/features/domains/domains";
import { defaultDomainDeps } from "~/features/domains/server/domain-deps";
import {
  listDomainOrders,
  listRegistrations,
  quoteTransfer,
  searchDomains,
} from "~/features/domains/server/service";
import { defineMcpTool } from "~/features/mcp/server/define-mcp-tool";

export const searchDomainsTool = defineMcpTool({
  name: "search_domains",
  title: "Search domains",
  description: `Checks which domains are free to buy and their prices in euro cents: the first year (priceCents) and each renewal (renewalCents). A bare name like "combobulator" tries .com .dev .app .io .ai .co .net .org .eu .ee .fi; a full domain checks it too. Status "premium" names cannot be bought; "in_dokkr" means another Soroi Deploy workspace hosts it; "unknown" means the registry did not answer (try again). Buy with buy_domain. ${NON_REFUNDABLE_NOTICE}`,
  access: "read",
  input: searchDomainsInput,
  run: async ({ db, workspace }, input) => {
    const registrars = await defaultDomainDeps.registrars();
    if (!registrars.porkbun && !registrars.inwx) {
      throw new TRPCError({
        code: "PRECONDITION_FAILED",
        message: "Domain buying is not configured on this Soroi Deploy server.",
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
    "Lists the workspace's domain purchases, renewals and transfers, newest first: domain, kind (register, renew or transfer), amount in euro cents excl. VAT, the invoice link, and status (quoted, charged, registering, transfer_pending, active, failed_refunded, transfer_failed_refunded, refund_failed, payment_failed, canceled). Also lists the domains the workspace owns with their expiry dates and auto-renew setting.",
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

// Agents never handle the auth code: Dokkr takes it only in its own UI, in the request that runs
// the transfer, and never stores it. This tool checks the domain and the price and hands the
// person a link. It changes nothing.
export const transferDomainTool = defineMcpTool({
  name: "transfer_domain",
  title: "Transfer a domain to Soroi Deploy",
  description: `Checks whether a domain the user owns at another registrar can move to Soroi Deploy and what it costs (euro cents excl. VAT; the transfer adds one year). It does not start the transfer: that needs the domain's auth code (EPP code), which Soroi Deploy accepts only in its own web app. Never ask the user for the auth code. Give them the returned link instead. ${TRANSFER_UNLOCK_NOTICE} ${VAT_NOTICE}`,
  access: "read",
  input: transferDomainInput,
  run: async ({ db, workspace, baseUrl }, input) => {
    const quote = await quoteTransfer(
      db,
      workspace.id,
      input.domain,
      defaultDomainDeps,
    );
    const url = `${baseUrl}/domains?transfer=${encodeURIComponent(input.domain)}`;
    return {
      text: `${input.domain} can move to Soroi Deploy for €${(quote.priceCents / 100).toFixed(2)} excl. VAT, including 1 more year. Soroi Deploy takes the auth code only in its own web app, so ask the user to open ${url}, enter the auth code from their current registrar there and confirm the payment.`,
      data: {
        domain: input.domain,
        priceCents: quote.priceCents,
        renewalCents: quote.renewalCents,
        url,
      },
    };
  },
});

export const domainTools = [
  searchDomainsTool,
  listDomainOrdersTool,
  transferDomainTool,
];
