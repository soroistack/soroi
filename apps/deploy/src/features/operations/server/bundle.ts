import type { AuditSubject } from "~/features/audit/server/service";
import type { WithRefs } from "~/features/operations/bundle";
import type {
  ExecuteContext,
  OperationContext,
  OperationDefinition,
  PlanDraft,
  StoredBundleStep,
} from "~/features/operations/server/define-operation";
import type { OperationRegistry } from "~/features/operations/server/registry";
import { TRPCError } from "@trpc/server";
import { and, eq, gt } from "drizzle-orm";
import { z } from "zod/v4";
import { recordEvent, redactSecrets } from "~/features/audit/server/service";
import {
  checkStepOrder,
  findRefs,
  parseRef,
  resolveRefs,
  sumCosts,
  sumQuotas,
} from "~/features/operations/bundle";
import { recordActions } from "~/features/operations/server/action-tracker";
import { FREE } from "~/features/operations/server/define-operation";
import {
  auditActorOf,
  failureMessage,
} from "~/features/operations/server/plan-audit";
import { OperationPlanStep } from "~/features/operations/server/schema";

// One step as a bundle builder writes it.
export interface BundleStepSpec<TInput = unknown> {
  // Unique in the bundle. Later steps refer to this step's result by it.
  key: string;
  // Plain name of what the step makes, e.g. "Server".
  title: string;
  // Replaces the operation's own summary line, e.g. "Add a 50 GB extra disk".
  summary?: string;
  operation: string;
  input: WithRefs<TInput>;
  // How to plan a step whose input refers to earlier results, which do not exist yet.
  // With `input`, the operation plans that stand-in input for cost, quota and flags, and
  // `effects` are added to its lines (or replace them with `replaceEffects`).
  // Without it, the step must be free and safe, and `effects` are its only lines.
  placeholder?: {
    input?: TInput;
    summary?: string;
    effects: string[];
    replaceEffects?: boolean;
    // A step without a stand-in input that needs a person's approval when an agent plans it.
    sensitive?: string;
  };
}

// Keeps the input typed against the operation's input while the bundle stores it untyped.
export function bundleStep<TInput>(spec: BundleStepSpec<TInput>) {
  return spec as BundleStepSpec;
}

export interface BundleDraft {
  summary: string;
  subject: AuditSubject;
  steps: BundleStepSpec[];
}

export const NO_ROLLBACK_EFFECT =
  "Steps run in this order. If one fails, Soroi Deploy stops there and keeps what the earlier steps made. Nothing is undone automatically.";

function requireRegistry(ctx: OperationContext) {
  if (!ctx.registry) {
    throw new Error("Plan bundles need the operation registry in the context.");
  }
  return ctx.registry;
}

function stepOperation(
  registry: OperationRegistry,
  spec: { operation: string },
) {
  const operation = registry.get(spec.operation);
  if (!operation || operation.kind === "bundle") {
    throw new Error(`Bundle step uses unknown operation "${spec.operation}".`);
  }
  return operation;
}

function parseStepInput(
  operation: OperationDefinition,
  title: string,
  input: unknown,
) {
  const parsed = operation.input.safeParse(input);
  if (!parsed.success) {
    throw new TRPCError({
      code: "BAD_REQUEST",
      message: `${title}: ${z.prettifyError(parsed.error)}`,
    });
  }
  return parsed.data;
}

const UNKNOWN_YET: Omit<PlanDraft, "summary" | "effects" | "subject"> = {
  destructive: false,
  paid: false,
  cost: FREE,
};

// Plans every step and folds them into one draft: summed cost and quota, all effects, one approval.
export async function planBundle(
  ctx: OperationContext,
  draft: BundleDraft,
): Promise<PlanDraft> {
  const registry = requireRegistry(ctx);
  const order = checkStepOrder(draft.steps);
  if (!order.ok) throw new Error(order.message);

  const steps: StoredBundleStep[] = [];
  const quotas: PlanDraft["quota"][] = [];
  for (const [position, spec] of draft.steps.entries()) {
    const operation = stepOperation(registry, spec);
    const waitsFor = [
      ...new Set(
        findRefs(spec.input).flatMap((ref) => parseRef(ref.$ref)?.step ?? []),
      ),
    ];
    let stepDraft: PlanDraft;
    let input: unknown;
    if (waitsFor.length === 0) {
      input = parseStepInput(operation, spec.title, spec.input);
      stepDraft = await operation.plan(ctx, input);
    } else {
      const placeholder = spec.placeholder;
      if (!placeholder) {
        throw new Error(`Bundle step "${spec.key}" needs a placeholder.`);
      }
      input = spec.input;
      if (placeholder.input === undefined) {
        stepDraft = {
          ...UNKNOWN_YET,
          summary: placeholder.summary ?? spec.title,
          effects: placeholder.effects,
          sensitive: placeholder.sensitive,
          subject: draft.subject,
        };
      } else {
        const standIn = parseStepInput(
          operation,
          spec.title,
          placeholder.input,
        );
        const planned = await operation.plan(ctx, standIn);
        stepDraft = {
          ...planned,
          summary: placeholder.summary ?? planned.summary,
          effects: placeholder.replaceEffects
            ? placeholder.effects
            : [...planned.effects, ...placeholder.effects],
        };
      }
    }
    quotas.push(stepDraft.quota);
    steps.push({
      position,
      key: spec.key,
      title: spec.title,
      operation: spec.operation,
      summary: spec.summary ?? stepDraft.summary,
      effects: stepDraft.effects,
      destructive: stepDraft.destructive,
      sensitive: stepDraft.sensitive,
      paid: stepDraft.paid,
      cost: {
        lines: stepDraft.cost.lines.map((line) => ({
          label: line.label,
          monthlyCents: line.monthlyCents,
          ...(line.oneOffCents ? { oneOffCents: line.oneOffCents } : {}),
        })),
        monthlyCents: stepDraft.cost.monthlyCents,
        ...(stepDraft.cost.oneOffCents
          ? { oneOffCents: stepDraft.cost.oneOffCents }
          : {}),
        ...(stepDraft.cost.billedSeparately ? { billedSeparately: true } : {}),
      },
      waitsFor,
      input,
      subject: stepDraft.subject,
    });
  }

  return {
    summary: draft.summary,
    effects: [
      ...steps.flatMap((step) => [
        `Step ${step.position + 1}: ${step.summary}`,
        ...step.effects,
      ]),
      NO_ROLLBACK_EFFECT,
    ],
    destructive: steps.some((step) => step.destructive),
    sensitive: steps.find((step) => step.sensitive)?.sensitive,
    paid: steps.some((step) => step.paid),
    cost: sumCosts(steps),
    quota: sumQuotas(quotas),
    subject: draft.subject,
    bundle: { steps },
  };
}

// A step planned with placeholders gets planned again with real values. It may not cost more
// or do more than the person approved.
function assertWithinApproval(step: StoredBundleStep, fresh: PlanDraft) {
  if (fresh.sensitive && !step.sensitive) {
    throw new TRPCError({
      code: "PRECONDITION_FAILED",
      message: "It would now need approval. Plan it again.",
    });
  }
  if (fresh.destructive && !step.destructive) {
    throw new TRPCError({
      code: "PRECONDITION_FAILED",
      message: "It would now delete or overwrite something. Plan it again.",
    });
  }
  if (
    (fresh.paid && !step.paid) ||
    fresh.cost.monthlyCents > step.cost.monthlyCents ||
    (fresh.cost.oneOffCents ?? 0) > (step.cost.oneOffCents ?? 0)
  ) {
    throw new TRPCError({
      code: "PRECONDITION_FAILED",
      message: "It would now cost more than you approved. Plan it again.",
    });
  }
}

function stepWhere(planId: string, position: number) {
  return and(
    eq(OperationPlanStep.planId, planId),
    eq(OperationPlanStep.position, position),
  );
}

export interface BundleResult {
  steps: { key: string; operation: string; result: unknown }[];
}

// Runs the steps in order. Each step opens its own billing, so a stop half way bills only what exists.
// On failure it marks the rest skipped and throws. It never undoes earlier steps.
export async function executeBundle(
  ctx: ExecuteContext,
  bundleName: string,
): Promise<BundleResult> {
  const registry = requireRegistry(ctx);
  const steps = ctx.draft?.bundle?.steps;
  if (!steps) throw new Error(`Plan ${ctx.planId} has no bundle steps.`);
  const { db, planId } = ctx;
  const actor = auditActorOf(ctx.actor);

  await db
    .insert(OperationPlanStep)
    .values(
      steps.map((step) => ({
        planId,
        position: step.position,
        key: step.key,
        operation: step.operation,
      })),
    )
    .onConflictDoNothing();

  const results = new Map<string, unknown>();
  const finished: BundleResult["steps"] = [];
  for (const step of steps) {
    await db
      .update(OperationPlanStep)
      .set({ status: "running", startedAt: new Date() })
      .where(stepWhere(planId, step.position));
    const event = {
      workspaceId: ctx.workspace.id,
      actor,
      subject: step.subject,
      details: {
        planId,
        bundle: bundleName,
        step: step.position + 1,
        operation: step.operation,
        summary: step.summary,
        monthlyCents: step.cost.monthlyCents,
        ...(step.cost.oneOffCents
          ? { oneOffCents: step.cost.oneOffCents }
          : {}),
      },
    };
    try {
      const operation = stepOperation(registry, step);
      const resolved = resolveRefs(step.input, results);
      if (!resolved.ok) {
        throw new TRPCError({
          code: "PRECONDITION_FAILED",
          message: resolved.message,
        });
      }
      const input = parseStepInput(operation, step.title, resolved.value);
      if (step.waitsFor.length > 0) {
        assertWithinApproval(step, await operation.plan(ctx, input));
      }
      const result = redactSecrets(
        await operation.execute(
          {
            ...ctx,
            trackActions: (hetznerProjectId, actions) =>
              recordActions(db, {
                planId,
                hetznerProjectId,
                actions,
                stepPosition: step.position,
              }),
          },
          input,
        ),
      );
      results.set(step.key, result);
      finished.push({ key: step.key, operation: step.operation, result });
      await db
        .update(OperationPlanStep)
        .set({ status: "done", input, result, finishedAt: new Date() })
        .where(stepWhere(planId, step.position));
      await recordEvent(db, { ...event, type: "operation.executed" });
    } catch (error) {
      const message = failureMessage(error);
      await db
        .update(OperationPlanStep)
        .set({ status: "failed", error: message, finishedAt: new Date() })
        .where(stepWhere(planId, step.position));
      await db
        .update(OperationPlanStep)
        .set({ status: "skipped" })
        .where(
          and(
            eq(OperationPlanStep.planId, planId),
            gt(OperationPlanStep.position, step.position),
          ),
        );
      await recordEvent(db, {
        ...event,
        type: "operation.failed",
        details: { ...event.details, error: message },
      });
      const kept =
        finished.length === 0
          ? "Nothing was made."
          : `${finished.length === 1 ? "Step 1 finished" : `Steps 1 to ${finished.length} finished`} and ${finished.length === 1 ? "stays" : "stay"} in place. Soroi Deploy does not undo ${finished.length === 1 ? "it" : "them"}.`;
      throw new TRPCError({
        code: "INTERNAL_SERVER_ERROR",
        message: `Step ${step.position + 1} of ${steps.length} (${step.title}) failed: ${message} ${kept}`,
        cause: error,
      });
    }
  }
  return { steps: finished };
}

// An operation made of other operations. `build` turns the input into steps. The engine
// plans them as one plan with one approval, and the person approves exactly the stored steps.
export function defineBundleOperation<TInput>(definition: {
  name: string;
  description: string;
  toolName?: string;
  input: z.ZodType<TInput>;
  build(ctx: OperationContext, input: TInput): Promise<BundleDraft>;
}): OperationDefinition<TInput, BundleResult> {
  return {
    name: definition.name,
    description: definition.description,
    toolName: definition.toolName,
    kind: "bundle",
    input: definition.input,
    plan: async (ctx, input) =>
      planBundle(ctx, await definition.build(ctx, input)),
    execute: (ctx) => executeBundle(ctx, definition.name),
  };
}
