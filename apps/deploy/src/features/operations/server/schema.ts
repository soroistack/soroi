import type { PlanChecks, StoredActor } from "~/features/operations/operations";
import type { PlanDraft } from "~/features/operations/server/define-operation";
import { sql } from "drizzle-orm";
import { index, pgTable, uniqueIndex } from "drizzle-orm/pg-core";
import { BUNDLE_STEP_STATUSES } from "~/features/operations/bundle";
import {
  ACTION_STATUSES,
  PLAN_STATUSES,
} from "~/features/operations/operations";
import { HetznerProject } from "~/features/project-pool/server/schema";
import { Workspace } from "~/features/workspaces/server/schema";

export type StoredPlan = PlanDraft & { checks: PlanChecks };

// A planned change. Approval binds to this row, and inputHash proves the input did not change after approval.
export const OperationPlan = pgTable(
  "operation_plan",
  (t) => ({
    id: t.uuid().primaryKey().defaultRandom(),
    workspaceId: t
      .uuid()
      .notNull()
      .references(() => Workspace.id, { onDelete: "cascade" }),
    operation: t.text().notNull(),
    input: t.jsonb().$type<unknown>().notNull(),
    inputHash: t.text().notNull(),
    plan: t.jsonb().$type<StoredPlan>().notNull(),
    actor: t.jsonb().$type<StoredActor>().notNull(),
    status: t.text({ enum: PLAN_STATUSES }).notNull().default("pending"),
    // True when the approval policy approved the plan without a person. Counts toward the MCP token's spend cap.
    autoApproved: t.boolean().notNull().default(false),
    approvedBy: t.text(),
    approvedAt: t.timestamp({ withTimezone: true }),
    rejectedBy: t.text(),
    rejectedAt: t.timestamp({ withTimezone: true }),
    // The service always sets this. The default is a fallback.
    expiresAt: t
      .timestamp({ withTimezone: true })
      .notNull()
      .default(sql`now() + interval '15 minutes'`),
    executedAt: t.timestamp({ withTimezone: true }),
    result: t.jsonb().$type<unknown>(),
    error: t.text(),
    createdAt: t.timestamp({ withTimezone: true }).defaultNow().notNull(),
    updatedAt: t
      .timestamp({ withTimezone: true })
      .defaultNow()
      .$onUpdate(() => new Date())
      .notNull(),
  }),
  (table) => [
    index("operation_plan_workspace_status_idx").on(
      table.workspaceId,
      table.status,
      table.createdAt.desc(),
    ),
  ],
);

// One async Hetzner action that a plan started. The poller updates status and progress.
export const OperationAction = pgTable(
  "operation_action",
  (t) => ({
    id: t.uuid().primaryKey().defaultRandom(),
    planId: t
      .uuid()
      .notNull()
      .references(() => OperationPlan.id, { onDelete: "cascade" }),
    hetznerProjectId: t
      .uuid()
      .notNull()
      .references(() => HetznerProject.id, { onDelete: "restrict" }),
    hetznerActionId: t.bigint({ mode: "number" }).notNull(),
    // Position of the bundle step that started the action. Null for single operations.
    stepPosition: t.integer(),
    command: t.text().notNull(),
    status: t.text({ enum: ACTION_STATUSES }).notNull().default("running"),
    progress: t.integer().notNull().default(0),
    error: t.jsonb().$type<{ code: string; message: string }>(),
    pollCount: t.integer().notNull().default(0),
    nextPollAt: t.timestamp({ withTimezone: true }),
    startedAt: t.timestamp({ withTimezone: true }),
    finishedAt: t.timestamp({ withTimezone: true }),
    createdAt: t.timestamp({ withTimezone: true }).defaultNow().notNull(),
  }),
  (table) => [
    uniqueIndex("operation_action_hetzner_idx").on(
      table.hetznerProjectId,
      table.hetznerActionId,
    ),
    index("operation_action_plan_idx").on(table.planId),
    index("operation_action_poll_idx").on(table.status, table.nextPollAt),
  ],
);

// One step of a plan bundle while and after it runs. The rows appear when execution starts.
export const OperationPlanStep = pgTable(
  "operation_plan_step",
  (t) => ({
    id: t.uuid().primaryKey().defaultRandom(),
    planId: t
      .uuid()
      .notNull()
      .references(() => OperationPlan.id, { onDelete: "cascade" }),
    position: t.integer().notNull(),
    key: t.text().notNull(),
    operation: t.text().notNull(),
    status: t.text({ enum: BUNDLE_STEP_STATUSES }).notNull().default("pending"),
    // The input after references were resolved. Operation input never holds secrets.
    input: t.jsonb().$type<unknown>(),
    result: t.jsonb().$type<unknown>(),
    error: t.text(),
    startedAt: t.timestamp({ withTimezone: true }),
    finishedAt: t.timestamp({ withTimezone: true }),
    createdAt: t.timestamp({ withTimezone: true }).defaultNow().notNull(),
  }),
  (table) => [
    uniqueIndex("operation_plan_step_position_idx").on(
      table.planId,
      table.position,
    ),
  ],
);

// The Soroi Account check (sign-in or re-auth) that a session last approved with. On the
// "all_2fa" level an approval needs a newer check, so each approval asks for a new code.
export const ApprovalStepUp = pgTable("approval_step_up", (t) => ({
  sessionId: t.text().primaryKey(),
  usedReauthAt: t.timestamp({ withTimezone: true }).notNull(),
  updatedAt: t
    .timestamp({ withTimezone: true })
    .defaultNow()
    .$onUpdate(() => new Date())
    .notNull(),
}));
