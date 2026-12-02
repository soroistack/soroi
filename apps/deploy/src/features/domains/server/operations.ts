import type { DomainDeps } from "~/features/domains/server/domain-deps";
import { TRPCError } from "@trpc/server";
import { eq } from "drizzle-orm";
import {
  clearZoneRecords,
  findOverlappingZone,
  zoneTaken,
} from "~/features/dns/server/service";
import {
  GDPR_NOTICE,
  ICANN_EMAIL_NOTICE,
  isGenericTld,
  NON_REFUNDABLE_NOTICE,
  purchaseDomainInput,
  renewDomainInput,
  setAutoRenewInput,
  suspendDomainInput,
  TRANSFER_APPROVAL_NOTICE,
  TRANSFER_UNLOCK_NOTICE,
  transferDomainInput,
  VAT_NOTICE,
} from "~/features/domains/domains";
import { defaultDomainDeps } from "~/features/domains/server/domain-deps";
import {
  approvedOneOff,
  auditActorFor,
  executePurchase,
} from "~/features/domains/server/purchase";
import {
  manualRenewOrderKey,
  quoteRenewal,
  renewRegistration,
} from "~/features/domains/server/renewals";
import { DomainRegistration } from "~/features/domains/server/schema";
import {
  checkDomainSpendCap,
  getOwnedRegistration,
  quoteDomain,
  quoteTransfer,
  requireContactFor,
} from "~/features/domains/server/service";
import { executeTransfer } from "~/features/domains/server/transfer";
import {
  defineOperation,
  FREE,
} from "~/features/operations/server/define-operation";

function euros(cents: number) {
  return `€${(cents / 100).toFixed(2)}`;
}

function day(date: Date) {
  return date.toISOString().slice(0, 10);
}

function blocked(message: string) {
  return new TRPCError({ code: "PRECONDITION_FAILED", message });
}

export function createDomainOperations(deps: DomainDeps = defaultDomainDeps) {
  const purchase = defineOperation({
    name: "domain.purchase",
    toolName: "buy_domain",
    description:
      "Buys a domain for one year in the name of the workspace's domain owner, hosts its DNS in Soroi Deploy and points it at Soroi Deploy's nameservers. Paid once now, then yearly while auto-renew is on. Non-refundable. Check the name and price with search_domains first. Premium names cannot be bought. The owner details must be saved in Soroi Deploy first.",
    input: purchaseDomainInput,
    plan: async (ctx, input) => {
      const { db, workspace } = ctx;
      const quote = await quoteDomain(db, input.domain, deps);
      const contact = await requireContactFor(db, workspace.id, quote.tld);
      // The workspace's own zone for this name is fine: the purchase reuses it.
      const hosted = await findOverlappingZone(db, input.domain);
      if (
        hosted &&
        (hosted.workspaceId !== workspace.id || hosted.name !== input.domain)
      ) {
        throw zoneTaken(input.domain);
      }
      const cap = await checkDomainSpendCap(
        db,
        {
          workspaceId: workspace.id,
          amountCents: quote.priceCents,
          now: deps.now(),
        },
        deps,
      );
      if (!cap.ok) throw blocked(cap.reason);
      const owner = contact.organisation ?? contact.name;
      return {
        summary: `Buy ${input.domain}`,
        effects: [
          `Register ${input.domain} for 1 year in ${owner}'s name, ${euros(quote.priceCents)} now`,
          input.autoRenew
            ? `It renews every year at ${euros(quote.renewalCents)} unless you turn auto-renew off`
            : `Auto-renew is off: it expires after 1 year unless you renew it (${euros(quote.renewalCents)})`,
          `Host its DNS in Soroi Deploy and point it at Soroi Deploy's nameservers`,
          VAT_NOTICE,
          NON_REFUNDABLE_NOTICE,
          ...(isGenericTld(quote.tld) ? [ICANN_EMAIL_NOTICE] : []),
          GDPR_NOTICE,
        ],
        destructive: false,
        paid: true,
        cost: {
          lines: [
            {
              label: `${input.domain}, first year`,
              monthlyCents: 0,
              oneOffCents: quote.priceCents,
            },
          ],
          monthlyCents: 0,
          oneOffCents: quote.priceCents,
        },
        subject: { type: "domain", id: null, label: input.domain },
      };
    },
    execute: (ctx, input) => executePurchase(ctx, input, deps),
  });

  const renew = defineOperation({
    name: "domain.renew",
    description:
      "Renews a domain bought in Soroi Deploy for one more year now and charges the card. Non-refundable. Soroi Deploy also renews automatically 30 days before expiry while auto-renew is on.",
    input: renewDomainInput,
    plan: async ({ db, workspace }, input) => {
      const registration = await getOwnedRegistration(
        db,
        workspace.id,
        input.registrationId,
      );
      if (registration.status === "suspended") {
        throw blocked(`${registration.name} is suspended. Contact support.`);
      }
      const quote = await quoteRenewal(db, registration, deps);
      const cap = await checkDomainSpendCap(
        db,
        {
          workspaceId: workspace.id,
          amountCents: quote.priceCents,
          now: deps.now(),
        },
        deps,
      );
      if (!cap.ok) throw blocked(cap.reason);
      return {
        summary: `Renew ${registration.name}`,
        effects: [
          `Renew ${registration.name} for 1 more year, ${euros(quote.priceCents)} now`,
          `It then expires on ${day(new Date(registration.expiresAt.getTime() + 365 * 24 * 60 * 60 * 1000))} instead of ${day(registration.expiresAt)}`,
          VAT_NOTICE,
          NON_REFUNDABLE_NOTICE,
        ],
        destructive: false,
        paid: true,
        cost: {
          lines: [
            {
              label: `${registration.name}, one more year`,
              monthlyCents: 0,
              oneOffCents: quote.priceCents,
            },
          ],
          monthlyCents: 0,
          oneOffCents: quote.priceCents,
        },
        subject: {
          type: "domain",
          id: registration.id,
          label: registration.name,
        },
      };
    },
    execute: async (ctx, input) => {
      const registration = await getOwnedRegistration(
        ctx.db,
        ctx.workspace.id,
        input.registrationId,
      );
      const approved = approvedOneOff(
        ctx.draft,
        "domain.renew",
        registration.name,
      );
      if (approved === null) {
        throw new Error(`Plan ${ctx.planId} has no approved renewal price.`);
      }
      const outcome = await renewRegistration(
        ctx.db,
        registration,
        {
          orderKey: manualRenewOrderKey(ctx.planId, registration.id),
          planId: ctx.planId,
          approvedCents: approved,
          attempt: 0,
          actor: auditActorFor(ctx.actor),
        },
        deps,
      );
      if (!outcome.ok) throw blocked(outcome.message);
      return {
        registrationId: registration.id,
        name: registration.name,
        expiresAt: outcome.expiresAt.toISOString(),
        orderId: outcome.orderId,
      };
    },
  });

  const setAutoRenew = defineOperation({
    name: "domain.set_auto_renew",
    description:
      "Turns yearly auto-renew of a domain bought in Soroi Deploy on or off. Free. With it off, the domain expires at the end of its paid year.",
    input: setAutoRenewInput,
    plan: async ({ db, workspace }, input) => {
      const registration = await getOwnedRegistration(
        db,
        workspace.id,
        input.registrationId,
      );
      return {
        summary: `${input.autoRenew ? "Turn on" : "Turn off"} auto-renew for ${registration.name}`,
        effects: input.autoRenew
          ? [
              `Soroi Deploy renews ${registration.name} 30 days before ${day(registration.expiresAt)} and charges your card about ${euros(registration.renewalCents)}`,
            ]
          : [
              `${registration.name} expires on ${day(registration.expiresAt)} unless you renew it`,
              "Soroi Deploy emails you 30, 7 and 1 days before it expires",
            ],
        destructive: false,
        paid: false,
        cost: FREE,
        subject: {
          type: "domain",
          id: registration.id,
          label: registration.name,
        },
      };
    },
    execute: async (ctx, input) => {
      const registration = await getOwnedRegistration(
        ctx.db,
        ctx.workspace.id,
        input.registrationId,
      );
      await ctx.db
        .update(DomainRegistration)
        .set({
          autoRenew: input.autoRenew,
          // A changed choice gets fresh reminders and renewal tries.
          renewalAttempts: 0,
          nextRenewalAttemptAt: null,
        })
        .where(eq(DomainRegistration.id, registration.id));
      return { registrationId: registration.id, autoRenew: input.autoRenew };
    },
  });

  // The auth code never enters the plan: it reaches execute only through the in-request stash
  // of domains.confirmTransfer. So agents cannot run it; the transfer_domain tool sends them to
  // the Dokkr UI.
  const transferIn = defineOperation({
    name: "domain.transfer_in",
    hiddenFromTools: true,
    description:
      "Moves a domain the workspace owns at another registrar to Soroi Deploy. Paid once now; the transfer adds one year. Needs the domain's auth code, which only the Soroi Deploy UI accepts.",
    input: transferDomainInput,
    plan: async ({ db, workspace }, input) => {
      const quote = await quoteTransfer(db, workspace.id, input.domain, deps);
      const contact = await requireContactFor(db, workspace.id, quote.tld);
      const cap = await checkDomainSpendCap(
        db,
        {
          workspaceId: workspace.id,
          amountCents: quote.priceCents,
          now: deps.now(),
        },
        deps,
      );
      if (!cap.ok) throw blocked(cap.reason);
      const owner = contact.organisation ?? contact.name;
      return {
        summary: `Transfer ${input.domain} to Soroi Deploy`,
        effects: [
          `Transfer ${input.domain} to Soroi Deploy in ${owner}'s name, ${euros(quote.priceCents)} now. The transfer adds 1 year to its expiry date`,
          TRANSFER_UNLOCK_NOTICE,
          TRANSFER_APPROVAL_NOTICE,
          "The transfer takes up to 5 days. If it fails, Soroi Deploy refunds you",
          `Create its DNS zone in Soroi Deploy now. Copy your DNS records there before the transfer completes: Soroi Deploy then points the domain at Soroi Deploy's nameservers`,
          `It renews every year at ${euros(quote.renewalCents)} unless you turn auto-renew off`,
          VAT_NOTICE,
          ...(isGenericTld(quote.tld) ? [ICANN_EMAIL_NOTICE] : []),
          GDPR_NOTICE,
        ],
        destructive: false,
        paid: true,
        cost: {
          lines: [
            {
              label: `${input.domain}, transfer incl. 1 more year`,
              monthlyCents: 0,
              oneOffCents: quote.priceCents,
            },
          ],
          monthlyCents: 0,
          oneOffCents: quote.priceCents,
        },
        subject: { type: "domain", id: null, label: input.domain },
      };
    },
    execute: (ctx, input) => executeTransfer(ctx, input, deps),
  });

  // Operators only, through the admin console with a system actor. Not an MCP tool.
  const suspend = defineOperation({
    name: "domain.suspend",
    hiddenFromTools: true,
    description:
      "Suspends a domain for abuse: deletes its DNS records so it stops resolving, keeps the registration.",
    input: suspendDomainInput,
    plan: async ({ db, workspace, actor }, input) => {
      if (actor.type !== "system") {
        throw new TRPCError({
          code: "FORBIDDEN",
          message: "Only operators suspend domains.",
        });
      }
      const registration = await getOwnedRegistration(
        db,
        workspace.id,
        input.registrationId,
      );
      return {
        summary: `Suspend ${registration.name}`,
        effects: [
          `Delete every DNS record of ${registration.name} except SOA and NS, so it stops resolving`,
          "Keep the registration and its expiry date",
          `Reason: ${input.reason}`,
        ],
        destructive: true,
        paid: false,
        cost: FREE,
        subject: {
          type: "domain",
          id: registration.id,
          label: registration.name,
        },
      };
    },
    execute: async (ctx, input) => {
      const registration = await getOwnedRegistration(
        ctx.db,
        ctx.workspace.id,
        input.registrationId,
      );
      const cleared = registration.zoneResourceId
        ? await clearZoneRecords(ctx, registration.zoneResourceId, deps.cloud)
        : { removed: 0 };
      await ctx.db
        .update(DomainRegistration)
        .set({
          status: "suspended",
          suspendedAt: deps.now(),
          suspendedReason: input.reason,
          autoRenew: false,
        })
        .where(eq(DomainRegistration.id, registration.id));
      return {
        registrationId: registration.id,
        recordSetsRemoved: cleared.removed,
      };
    },
  });

  return { purchase, renew, setAutoRenew, transferIn, suspend };
}

export const domainOperations = createDomainOperations();
