import type { Money } from "~/providers/registrar/capabilities";
import { sql } from "drizzle-orm";
import { index, pgTable } from "drizzle-orm/pg-core";
import { CloudResource } from "~/features/cloud-resources/server/schema";
import {
  ORDER_KINDS,
  ORDER_STATUSES,
  REGISTRATION_STATUSES,
} from "~/features/domains/domains";
import { Workspace } from "~/features/workspaces/server/schema";
import { REGISTRAR_IDS } from "~/providers/registrar/capabilities";

// The workspace's domain owner details. Domains are registered in this name.
export const DomainContact = pgTable("domain_contact", (t) => ({
  id: t.uuid().primaryKey().defaultRandom(),
  workspaceId: t
    .uuid()
    .notNull()
    .unique()
    .references(() => Workspace.id, { onDelete: "cascade" }),
  kind: t.text({ enum: ["person", "organisation"] }).notNull(),
  name: t.text().notNull(),
  organisation: t.text(),
  email: t.text().notNull(),
  phone: t.text().notNull(),
  street: t.text().notNull(),
  city: t.text().notNull(),
  postalCode: t.text().notNull(),
  state: t.text(),
  country: t.text().notNull(),
  // Personal ID code or company registry code (.ee, .fi).
  registryCode: t.text(),
  vatNumber: t.text(),
  createdAt: t.timestamp({ withTimezone: true }).defaultNow().notNull(),
  updatedAt: t
    .timestamp({ withTimezone: true })
    .defaultNow()
    .$onUpdate(() => new Date())
    .notNull(),
}));

// A domain Orbit registered for a workspace. Its DNS zone lives in dns_zone as usual.
export const DomainRegistration = pgTable(
  "domain_registration",
  (t) => ({
    id: t.uuid().primaryKey().defaultRandom(),
    workspaceId: t
      .uuid()
      .notNull()
      .references(() => Workspace.id, { onDelete: "cascade" }),
    name: t.text().notNull().unique(),
    tld: t.text().notNull(),
    registrar: t.text({ enum: REGISTRAR_IDS }).notNull(),
    status: t.text({ enum: REGISTRATION_STATUSES }).notNull().default("active"),
    zoneResourceId: t
      .uuid()
      .references(() => CloudResource.id, { onDelete: "set null" }),
    expiresAt: t.timestamp({ withTimezone: true }).notNull(),
    autoRenew: t.boolean().notNull().default(true),
    // The selling price of the next renewal, quoted at purchase or last renewal.
    renewalCents: t.integer().notNull(),
    nameserversSetAt: t.timestamp({ withTimezone: true }),
    // The smallest REMINDER_DAYS value already emailed for the current expiry date.
    remindedDays: t.integer(),
    // Renewal charges that failed for the current expiry date, and when to try again.
    renewalAttempts: t.integer().notNull().default(0),
    nextRenewalAttemptAt: t.timestamp({ withTimezone: true }),
    suspendedAt: t.timestamp({ withTimezone: true }),
    suspendedReason: t.text(),
    createdAt: t.timestamp({ withTimezone: true }).defaultNow().notNull(),
    updatedAt: t
      .timestamp({ withTimezone: true })
      .defaultNow()
      .$onUpdate(() => new Date())
      .notNull(),
  }),
  (table) => [
    index("domain_registration_workspace_idx").on(table.workspaceId),
    index("domain_registration_expiry_idx").on(table.expiresAt),
  ],
);

// One paid order: a registration, a renewal or a transfer. Not part of the monthly usage ledger.
// It is paid with a one-off Stripe invoice (billing's one_off_invoice). Status moves along
// canMoveOrder only.
export const DomainOrder = pgTable(
  "domain_order",
  (t) => ({
    id: t.uuid().primaryKey().defaultRandom(),
    workspaceId: t
      .uuid()
      .notNull()
      .references(() => Workspace.id, { onDelete: "cascade" }),
    registrationId: t
      .uuid()
      .references(() => DomainRegistration.id, { onDelete: "set null" }),
    // "purchase:<planId>:<domain>", "transfer:<planId>:<domain>", "renew:<planId>:<registrationId>"
    // or "renew:auto:<registrationId>:<expiry>". One order per key.
    orderKey: t.text().notNull().unique(),
    planId: t.uuid(),
    kind: t.text({ enum: ORDER_KINDS }).notNull(),
    domain: t.text().notNull(),
    registrar: t.text({ enum: REGISTRAR_IDS }).notNull(),
    years: t.integer().notNull().default(1),
    // The price in euro cents, excl. VAT. The invoice adds VAT.
    amountCents: t.integer().notNull(),
    // What the registrar charges Orbit. Operators only.
    registrarCost: t.jsonb().$type<Money>().notNull(),
    status: t.text({ enum: ORDER_STATUSES }).notNull().default("quoted"),
    // The Stripe invoice that pays the order. A declined renewal gets a new one on the next try.
    invoiceId: t.text(),
    hostedInvoiceUrl: t.text(),
    // The credit note that refunded the invoice.
    creditNoteId: t.text(),
    // The registrar's ID of a transfer, and when the transfers job last asked about it.
    registrarTransferId: t.text(),
    transferCheckedAt: t.timestamp({ withTimezone: true }),
    // When operators were told that the transfer is stuck. Set once per order.
    transferStuckAlertedAt: t.timestamp({ withTimezone: true }),
    failureReason: t.text(),
    chargedAt: t.timestamp({ withTimezone: true }),
    completedAt: t.timestamp({ withTimezone: true }),
    createdAt: t.timestamp({ withTimezone: true }).defaultNow().notNull(),
    updatedAt: t
      .timestamp({ withTimezone: true })
      .defaultNow()
      .$onUpdate(() => new Date())
      .notNull(),
  }),
  (table) => [
    index("domain_order_workspace_idx").on(table.workspaceId, table.createdAt),
    index("domain_order_charged_idx")
      .on(table.workspaceId, table.chargedAt)
      .where(sql`${table.chargedAt} is not null`),
  ],
);

// Operator overrides of the yearly domain spend cap. No row means the default cap.
export const DomainSpendCap = pgTable("domain_spend_cap", (t) => ({
  workspaceId: t
    .uuid()
    .primaryKey()
    .references(() => Workspace.id, { onDelete: "cascade" }),
  yearlyCapCents: t.integer().notNull(),
  updatedBy: t.text(),
  updatedAt: t
    .timestamp({ withTimezone: true })
    .defaultNow()
    .$onUpdate(() => new Date())
    .notNull(),
}));

// Platform-wide domain settings operators change, e.g. "usd_eur_rate". Env values are the defaults.
export const DomainSetting = pgTable("domain_setting", (t) => ({
  key: t.text().primaryKey(),
  value: t.text().notNull(),
  updatedBy: t.text(),
  updatedAt: t
    .timestamp({ withTimezone: true })
    .defaultNow()
    .$onUpdate(() => new Date())
    .notNull(),
}));

// The last balance check per registrar, for the low-balance alert and the operator overview.
export const RegistrarBalance = pgTable("registrar_balance", (t) => ({
  registrar: t.text({ enum: REGISTRAR_IDS }).primaryKey(),
  balance: t.jsonb().$type<Money>().notNull(),
  balanceEurCents: t.integer().notNull(),
  checkedAt: t.timestamp({ withTimezone: true }).notNull(),
  // Set while the balance is low. Operators get one alert per low stretch.
  lowSince: t.timestamp({ withTimezone: true }),
  alertedAt: t.timestamp({ withTimezone: true }),
}));

// Webhook deliveries already handled. Porkbun may send one event more than once.
export const RegistrarWebhookEvent = pgTable(
  "registrar_webhook_event",
  (t) => ({
    id: t.text().primaryKey(),
    registrar: t.text({ enum: REGISTRAR_IDS }).notNull(),
    type: t.text().notNull(),
    receivedAt: t.timestamp({ withTimezone: true }).defaultNow().notNull(),
  }),
);
