import type { AccruedLine } from "~/features/billing/server/accrual";
import { sql } from "drizzle-orm";
import { index, pgTable, uniqueIndex } from "drizzle-orm/pg-core";
import { user } from "~/features/accounts/server/auth-schema";
import {
  BILLING_PERIOD_STATUSES,
  CARD_STATUSES,
  ONE_OFF_INVOICE_STATUSES,
  PAYMENT_STATES,
  UNPAID_STAGES,
  USAGE_KINDS,
  VAT_ID_STATUSES,
} from "~/features/billing/billing";
import { Workspace } from "~/features/workspaces/server/schema";

// One priced stretch of time of one resource. It opens when the resource exists and closes when it goes away.
// A resize closes the interval and opens a new one. Prices are selling prices at open time.
export const UsageInterval = pgTable(
  "usage_interval",
  (t) => ({
    id: t.uuid().primaryKey().defaultRandom(),
    workspaceId: t
      .uuid()
      .notNull()
      .references(() => Workspace.id, { onDelete: "cascade" }),
    kind: t.text({ enum: USAGE_KINDS }).notNull(),
    // "<hetznerProjectId>:<kind>:<hetznerId>", e.g. "3f…:server:42".
    resourceRef: t.text().notNull(),
    label: t.text().notNull(),
    quantity: t.integer().notNull().default(1),
    // Thousandths of a cent. Hourly prices are often below one cent.
    hourlyMillicents: t.integer().notNull(),
    monthlyCents: t.integer().notNull(),
    // Hetzner's net price at open time, for the operator margin. Null on intervals opened before
    // Orbit stored it; the margin then estimates it from the current markup.
    netHourlyMillicents: t.integer(),
    netMonthlyCents: t.integer(),
    startedAt: t.timestamp({ withTimezone: true }).notNull(),
    endedAt: t.timestamp({ withTimezone: true }),
    createdAt: t.timestamp({ withTimezone: true }).defaultNow().notNull(),
  }),
  (table) => [
    index("usage_interval_workspace_idx").on(
      table.workspaceId,
      table.startedAt,
    ),
    // Platform-wide month queries: intervals still open or ended after a date.
    index("usage_interval_ended_idx").on(table.endedAt),
    // A resource has at most one open interval.
    uniqueIndex("usage_interval_open_ref_idx")
      .on(table.resourceRef)
      .where(sql`${table.endedAt} is null`),
  ],
);

// Card, spend cap and payment state of a workspace. Created on first use.
export const WorkspaceBilling = pgTable("workspace_billing", (t) => ({
  workspaceId: t
    .uuid()
    .primaryKey()
    .references(() => Workspace.id, { onDelete: "cascade" }),
  stripeCustomerId: t.text().unique(),
  stripePaymentMethodId: t.text(),
  cardStatus: t.text({ enum: CARD_STATUSES }).notNull().default("none"),
  cardBrand: t.text(),
  cardLast4: t.text(),
  spendCapCents: t.integer().notNull(),
  capCeilingCents: t.integer().notNull(),
  paymentState: t.text({ enum: PAYMENT_STATES }).notNull().default("ok"),
  pastDueSince: t.timestamp({ withTimezone: true }),
  // The last stage the unpaid policy recorded. The policy job compares it to find stage changes.
  unpaidStage: t.text({ enum: UNPAID_STAGES }).notNull().default("none"),
  // Business details for the invoice. Stripe Tax applies the reverse charge from the VAT ID.
  companyName: t.text(),
  vatId: t.text(),
  // Null while the VAT ID is not on the Stripe customer yet.
  vatIdStatus: t.text({ enum: VAT_ID_STATUSES }),
  createdAt: t.timestamp({ withTimezone: true }).defaultNow().notNull(),
  updatedAt: t
    .timestamp({ withTimezone: true })
    .defaultNow()
    .$onUpdate(() => new Date())
    .notNull(),
}));

// Operator overrides of the quota tier. A null column keeps the tier limit.
export const WorkspaceQuotaOverride = pgTable(
  "workspace_quota_override",
  (t) => ({
    workspaceId: t
      .uuid()
      .primaryKey()
      .references(() => Workspace.id, { onDelete: "cascade" }),
    servers: t.integer(),
    dedicatedCpu: t.boolean(),
    volumeGb: t.integer(),
    managedDatabases: t.integer(),
    primaryIpv4: t.integer(),
    loadBalancers: t.integer(),
    updatedBy: t.text().references(() => user.id, { onDelete: "set null" }),
    createdAt: t.timestamp({ withTimezone: true }).defaultNow().notNull(),
    updatedAt: t
      .timestamp({ withTimezone: true })
      .defaultNow()
      .$onUpdate(() => new Date())
      .notNull(),
  }),
);

// One invoice per workspace and month. The unique key makes monthly invoicing run once.
export const BillingPeriod = pgTable(
  "billing_period",
  (t) => ({
    id: t.uuid().primaryKey().defaultRandom(),
    workspaceId: t
      .uuid()
      .notNull()
      .references(() => Workspace.id, { onDelete: "cascade" }),
    // "2026-10".
    month: t.text().notNull(),
    status: t
      .text({ enum: BILLING_PERIOD_STATUSES })
      .notNull()
      .default("pending"),
    totalCents: t.integer().notNull(),
    lines: t.jsonb().$type<AccruedLine[]>().notNull(),
    stripeInvoiceId: t.text().unique(),
    hostedInvoiceUrl: t.text(),
    paidAt: t.timestamp({ withTimezone: true }),
    createdAt: t.timestamp({ withTimezone: true }).defaultNow().notNull(),
    updatedAt: t
      .timestamp({ withTimezone: true })
      .defaultNow()
      .$onUpdate(() => new Date())
      .notNull(),
  }),
  (table) => [
    uniqueIndex("billing_period_workspace_month_idx").on(
      table.workspaceId,
      table.month,
    ),
  ],
);

// Stripe invoices outside the monthly run, e.g. a domain registration. Stripe Tax adds the VAT.
// The Billing page lists them next to the monthly invoices.
export const OneOffInvoice = pgTable(
  "one_off_invoice",
  (t) => ({
    id: t.uuid().primaryKey().defaultRandom(),
    workspaceId: t
      .uuid()
      .notNull()
      .references(() => Workspace.id, { onDelete: "cascade" }),
    stripeInvoiceId: t.text().notNull().unique(),
    description: t.text().notNull(),
    // Excl. VAT, the VAT, and what the card pays.
    amountCents: t.integer().notNull(),
    taxCents: t.integer().notNull().default(0),
    totalCents: t.integer().notNull(),
    status: t.text({ enum: ONE_OFF_INVOICE_STATUSES }).notNull(),
    hostedInvoiceUrl: t.text(),
    creditNoteId: t.text(),
    paidAt: t.timestamp({ withTimezone: true }),
    createdAt: t.timestamp({ withTimezone: true }).defaultNow().notNull(),
    updatedAt: t
      .timestamp({ withTimezone: true })
      .defaultNow()
      .$onUpdate(() => new Date())
      .notNull(),
  }),
  (table) => [
    index("one_off_invoice_workspace_idx").on(
      table.workspaceId,
      table.createdAt,
    ),
  ],
);
