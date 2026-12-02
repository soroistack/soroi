import type { DomainDeps } from "~/features/domains/server/domain-deps";
import { TRPCError } from "@trpc/server";
import { z } from "zod/v4";
import { operatorCan } from "~/features/admin/server/operator-procedure";
import { recordEvent } from "~/features/audit/server/service";
import {
  DOMAIN_OPERATIONS,
  domainContactInput,
  planDomainInput,
  searchDomainsInput,
  suspendDomainInput,
  transferAuthCode,
} from "~/features/domains/domains";
import {
  dropAuthCode,
  stashAuthCode,
} from "~/features/domains/server/auth-code-stash";
import {
  defaultDomainDeps,
  requireRegistrar,
} from "~/features/domains/server/domain-deps";
import { payPlanDomains } from "~/features/domains/server/plan-payment";
import {
  getDomainContact,
  getOwnedRegistration,
  getPurchaseProgress,
  getRegistrationForZone,
  getUsdEurOverride,
  listDomainOrders,
  listRegistrarBalances,
  listRegistrations,
  listRegistrationsForOperators,
  listTransfers,
  loadPricing,
  saveDomainContact,
  searchDomains,
  setDomainSpendCap,
  setUsdEurOverride,
  yearlyCapCents,
  domainSpendCents,
} from "~/features/domains/server/service";
import {
  createPlanProcedures,
  unwrapRefusal,
} from "~/features/operations/server/plan-procedures";
import {
  approvePlan,
  executePlan,
  getPlan,
  runOperation,
} from "~/features/operations/server/service";
import { activeWorkspaceProcedure } from "~/features/workspaces/server/active-workspace-procedure";
import { getWorkspaceRow } from "~/features/workspaces/server/service";
import { canManageWorkspace } from "~/features/workspaces/workspaces";
import {
  createTRPCRouter,
  trpcError,
  workspaceProcedure,
} from "~/platform/trpc";

function userActor(user: { id: string }) {
  return { type: "user" as const, id: user.id, label: null };
}

function operatorActor(user: { id: string; email: string }) {
  return { type: "operator" as const, id: user.id, label: user.email };
}

const managerProcedure = activeWorkspaceProcedure.use(({ ctx, next }) => {
  if (!canManageWorkspace(ctx.workspaceRole)) {
    throw new TRPCError({
      code: "FORBIDDEN",
      message: "Only owners and admins can do this.",
    });
  }
  return next();
});

// deps is the seam for tests. The app uses the env registrars and Stripe.
export function createDomainsRouter(deps: DomainDeps = defaultDomainDeps) {
  return createTRPCRouter({
    search: workspaceProcedure
      .input(searchDomainsInput)
      .query(async ({ ctx, input }) => {
        const registrars = await deps.registrars();
        if (!registrars.porkbun && !registrars.inwx) {
          throw trpcError(
            "PRECONDITION_FAILED",
            "Domain buying is not configured on this Soroi Deploy server.",
          );
        }
        return searchDomains(ctx.db, ctx.workspace.id, input.query, deps);
      }),

    contact: workspaceProcedure.query(({ ctx }) =>
      getDomainContact(ctx.db, ctx.workspace.id),
    ),

    saveContact: activeWorkspaceProcedure
      .input(domainContactInput)
      .mutation(({ ctx, input }) =>
        saveDomainContact(ctx.db, {
          workspace: ctx.workspace,
          contact: input,
          actor: userActor(ctx.user),
        }),
      ),

    registrations: workspaceProcedure.query(({ ctx }) =>
      listRegistrations(ctx.db, ctx.workspace.id),
    ),

    // The registration behind a zone. Null for domains bought elsewhere.
    registrationForZone: workspaceProcedure
      .input(z.object({ zoneId: z.uuid() }))
      .query(({ ctx, input }) =>
        getRegistrationForZone(ctx.db, ctx.workspace.id, input.zoneId),
      ),

    orders: workspaceProcedure.query(({ ctx }) =>
      listDomainOrders(ctx.db, ctx.workspace.id),
    ),

    // Live purchase progress for the buy dialog while the plan runs.
    progress: workspaceProcedure
      .input(z.object({ planId: z.uuid() }))
      .query(({ ctx, input }) =>
        getPurchaseProgress(ctx.db, ctx.workspace.id, input.planId),
      ),

    spending: workspaceProcedure.query(async ({ ctx }) => {
      const now = deps.now();
      const [capCents, spentCents] = await Promise.all([
        yearlyCapCents(ctx.db, ctx.workspace.id, deps),
        domainSpendCents(ctx.db, ctx.workspace.id, now),
      ]);
      return { capCents, spentCents };
    }),

    // Pays the plan's domain invoices, right before confirm. "requires_action" means the browser
    // runs 3-D Secure with the client secret, then calls this again.
    payForPlan: activeWorkspaceProcedure
      .input(z.object({ planId: z.uuid() }))
      .mutation(({ ctx, input }) =>
        payPlanDomains(
          ctx.db,
          {
            workspaceId: ctx.workspace.id,
            planId: input.planId,
            actor: userActor(ctx.user),
          },
          deps,
        ),
      ),

    // Transfers under way or ended in the last 30 days, for the progress view.
    transfers: workspaceProcedure.query(({ ctx }) =>
      listTransfers(ctx.db, ctx.workspace.id, deps.now()),
    ),

    // Confirms and runs a domain.transfer_in plan with the auth code. The code stays in memory
    // for this request only (auth-code-stash). It never reaches the plan, a table or the audit log.
    confirmTransfer: activeWorkspaceProcedure
      .input(z.object({ planId: z.uuid(), authCode: transferAuthCode }))
      .mutation(async ({ ctx, input }) => {
        const found = await getPlan(ctx.db, {
          planId: input.planId,
          workspaceId: ctx.workspace.id,
        });
        if (
          found?.operation !== "domain.transfer_in" ||
          found.actor.type !== "user" ||
          found.actor.userId !== ctx.user.id
        ) {
          throw trpcError("NOT_FOUND", "Plan not found.");
        }
        stashAuthCode(found.id, input.authCode);
        try {
          if (found.status === "pending") {
            unwrapRefusal(
              await approvePlan(ctx.db, {
                planId: found.id,
                workspace: ctx.workspace,
                user: ctx.user,
              }),
            );
          }
          const executed = unwrapRefusal(
            await executePlan(ctx.db, {
              planId: found.id,
              workspace: ctx.workspace,
              actor: { type: "user", userId: ctx.user.id },
            }),
          );
          return { plan: executed.plan, result: executed.result };
        } finally {
          dropAuthCode(found.id);
        }
      }),

    // The EPP code to move the domain to another registrar. Shown once, never stored.
    revealAuthCode: managerProcedure
      .input(z.object({ registrationId: z.uuid() }))
      .mutation(async ({ ctx, input }) => {
        const registration = await getOwnedRegistration(
          ctx.db,
          ctx.workspace.id,
          input.registrationId,
        );
        const registrar = requireRegistrar(
          await deps.registrars(),
          registration.registrar,
        );
        const authCode = await registrar.getAuthCode(registration.name);
        if (!authCode) {
          throw trpcError(
            "PRECONDITION_FAILED",
            "This registrar gives the transfer code only through support. Contact Soroi Deploy support.",
          );
        }
        await recordEvent(ctx.db, {
          workspaceId: ctx.workspace.id,
          actor: userActor(ctx.user),
          type: "domain.auth_code_revealed",
          subject: {
            type: "domain",
            id: registration.id,
            label: registration.name,
          },
        });
        return { authCode };
      }),

    ...createPlanProcedures(planDomainInput, DOMAIN_OPERATIONS),

    admin: createTRPCRouter({
      overview: operatorCan("domains.manage").query(async ({ ctx }) => {
        const pricing = await loadPricing(ctx.db, deps);
        return {
          balances: await listRegistrarBalances(ctx.db),
          usdEurRate: pricing.usdEurRate,
          usdEurOverride: await getUsdEurOverride(ctx.db),
          markupPct: pricing.markupPct,
          fixedCents: pricing.fixedCents,
          registrations: await listRegistrationsForOperators(ctx.db),
        };
      }),

      setUsdEurRate: operatorCan("domains.manage")
        .input(z.object({ rate: z.number().min(0.1).max(10).nullable() }))
        .mutation(async ({ ctx, input }) => {
          await setUsdEurOverride(ctx.db, {
            rate: input.rate,
            actor: operatorActor(ctx.user),
          });
          return { rate: input.rate };
        }),

      setSpendCap: operatorCan("domains.manage")
        .input(
          z.object({
            workspaceId: z.uuid(),
            yearlyCapCents: z.int().min(0).max(10_000_000).nullable(),
          }),
        )
        .mutation(async ({ ctx, input }) => {
          const workspace = await getWorkspaceRow(ctx.db, input.workspaceId);
          if (!workspace) throw new TRPCError({ code: "NOT_FOUND" });
          return {
            yearlyCapCents: await setDomainSpendCap(
              ctx.db,
              {
                workspace,
                yearlyCapCents: input.yearlyCapCents,
                actor: operatorActor(ctx.user),
              },
              deps,
            ),
          };
        }),

      // Abuse: removes the domain's DNS records through the operations engine, keeps the registration.
      suspend: operatorCan("domains.manage")
        .input(suspendDomainInput.extend({ workspaceId: z.uuid() }))
        .mutation(async ({ ctx, input }) => {
          const workspace = await getWorkspaceRow(ctx.db, input.workspaceId);
          if (!workspace) throw new TRPCError({ code: "NOT_FOUND" });
          const registration = await getOwnedRegistration(
            ctx.db,
            workspace.id,
            input.registrationId,
          );
          const result = await runOperation(ctx.db, {
            workspace,
            actor: { type: "system" },
            operation: "domain.suspend",
            input: {
              registrationId: input.registrationId,
              reason: input.reason,
            },
          });
          if (!result.ok)
            throw trpcError("PRECONDITION_FAILED", result.message);
          if (!("execution" in result) || !result.execution.ok) {
            throw trpcError(
              "PRECONDITION_FAILED",
              "execution" in result && !result.execution.ok
                ? result.execution.message
                : "The suspension did not run.",
            );
          }
          await recordEvent(ctx.db, {
            workspaceId: workspace.id,
            actor: operatorActor(ctx.user),
            type: "domain.suspended",
            subject: {
              type: "domain",
              id: registration.id,
              label: registration.name,
            },
            details: { reason: input.reason, planId: result.plan.id },
          });
          return { planId: result.plan.id };
        }),
    }),
  });
}

export const domainsRouter = createDomainsRouter();
