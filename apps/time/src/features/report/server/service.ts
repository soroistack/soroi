import type { BillingRule } from "~/features/billing/billing";
import type { Actor } from "~/platform/actor";
import type { DbOrTx } from "~/platform/db";
import { TRPCError } from "@trpc/server";
import { and, asc, eq, gte, isNotNull, isNull, lt } from "drizzle-orm";
import { billedMs } from "~/features/billing/billing";
import { getBillingRule } from "~/features/billing/server/service";
import { localDate } from "~/features/clock/zone";
import { entry } from "~/features/entries/server/schema";
import { lockedSqlFor } from "~/features/locks/server/locked-sql";
import { periodBounds } from "~/features/locks/server/service";
import {
  displayName,
  workspaceMembers,
} from "~/features/members/server/members";
import { amountCents } from "~/features/projects/money";
import { client, project } from "~/features/projects/server/schema";

// "all" is every entry, "none" the entries of projects without a client and of no project.
export type ReportClient = string | "all" | "none";

export type ReportLine = {
  date: string;
  person: string;
  project: string;
  description: string;
  ms: number;
  // Cents. Null when the project's client has no hourly rate.
  amount: number | null;
  billedMs: number;
  currency: string | null;
};

export type HoursReport = {
  client: { id: string | null; name: string };
  from: string;
  to: string;
  projects: {
    id: string | null;
    name: string;
    // A colour id from features/projects/project-colors.ts. Null for entries without a project.
    color: string | null;
    ms: number;
    hourlyRate: number | null;
    // Cents for the billed hours, in the client's currency.
    amount: number | null;
    billedMs: number;
    billPercent: number;
    currency: string | null;
  }[];
  people: { userId: string; name: string; ms: number; billedMs: number }[];
  lines: ReportLine[];
  totalMs: number;
  // What the client pays for: the workspace rule and the project multipliers. Files show only this.
  totalBilledMs: number;
  rule: BillingRule;
  // The sum of the project amounts, one per currency. Empty when no project in the report has a price.
  totals: { currency: string; amount: number }[];
  // Timers that still run in the period. They are not counted.
  running: number;
  // True when every counted entry is in a locked period.
  locked: boolean;
};

const NO_PROJECT = "No project";

// The hours of one client in a period, per project and per person. Entries count by the day they start.
export async function hoursReport(
  db: DbOrTx,
  actor: Actor,
  input: { client: ReportClient; from: string; to: string },
): Promise<HoursReport> {
  if (!actor.isAdmin) {
    throw new TRPCError({
      code: "FORBIDDEN",
      message: "Only owners and admins can export hours.",
    });
  }
  const { startsAt, endsAt } = periodBounds(
    input.from,
    input.to,
    actor.timeZone,
  );
  let clientInfo: HoursReport["client"] = {
    id: null,
    name: input.client === "none" ? "No client" : "All clients",
  };
  if (input.client !== "all" && input.client !== "none") {
    const [row] = await db
      .select({ id: client.id, name: client.name })
      .from(client)
      .where(
        and(
          eq(client.id, input.client),
          eq(client.workspaceId, actor.workspaceId),
        ),
      );
    if (!row) {
      throw new TRPCError({ code: "NOT_FOUND", message: "Client not found." });
    }
    clientInfo = row;
  }
  const clientFilter =
    input.client === "all"
      ? undefined
      : input.client === "none"
        ? isNull(project.clientId)
        : eq(project.clientId, input.client);
  const base = and(
    eq(entry.workspaceId, actor.workspaceId),
    gte(entry.startedAt, startsAt),
    lt(entry.startedAt, endsAt),
    clientFilter,
  );
  const [rows, runningRows, members, rule] = await Promise.all([
    db
      .select({
        userId: entry.userId,
        projectId: entry.projectId,
        projectName: project.name,
        projectColor: project.color,
        hourlyRate: client.hourlyRate,
        billPercent: project.billPercent,
        currency: client.currency,
        description: entry.description,
        startedAt: entry.startedAt,
        endedAt: entry.endedAt,
        locked: lockedSqlFor(),
      })
      .from(entry)
      .leftJoin(project, eq(project.id, entry.projectId))
      .leftJoin(client, eq(client.id, project.clientId))
      .where(and(base, isNotNull(entry.endedAt)))
      .orderBy(asc(entry.startedAt)),
    db
      .select({ id: entry.id })
      .from(entry)
      .leftJoin(project, eq(project.id, entry.projectId))
      .where(and(base, isNull(entry.endedAt))),
    workspaceMembers(db, actor.workspaceId),
    getBillingRule(db, actor.workspaceId),
  ]);
  const names = new Map(members.map((m) => [m.userId, displayName(m)]));
  const projects = new Map<string, HoursReport["projects"][number]>();
  const people = new Map<string, HoursReport["people"][number]>();
  const lines: ReportLine[] = [];
  let totalMs = 0;
  let totalBilledMs = 0;
  for (const row of rows) {
    const ms = row.endedAt!.getTime() - row.startedAt.getTime();
    const billPercent = row.billPercent ?? 100;
    const billed = billedMs(ms, rule, billPercent);
    totalMs += ms;
    totalBilledMs += billed;
    const key = row.projectId ?? "";
    const projectName = row.projectName ?? NO_PROJECT;
    const item = projects.get(key) ?? {
      id: row.projectId,
      name: projectName,
      color: row.projectColor,
      ms: 0,
      hourlyRate: row.hourlyRate,
      amount: null,
      billedMs: 0,
      billPercent,
      currency: row.hourlyRate === null ? null : row.currency,
    };
    item.ms += ms;
    item.billedMs += billed;
    projects.set(key, item);
    const name = names.get(row.userId) ?? "Former member";
    const person = people.get(row.userId) ?? {
      userId: row.userId,
      name,
      ms: 0,
      billedMs: 0,
    };
    person.ms += ms;
    person.billedMs += billed;
    people.set(row.userId, person);
    lines.push({
      date: localDate(row.startedAt, actor.timeZone),
      person: name,
      project: projectName,
      description: row.description,
      ms,
      amount:
        row.hourlyRate === null ? null : amountCents(billed, row.hourlyRate),
      currency: row.hourlyRate === null ? null : row.currency,
      billedMs: billed,
    });
  }
  // An invoice line is a project: its amount comes from its rounded billed hours, not from the entries.
  const totals = new Map<string, number>();
  for (const item of projects.values()) {
    if (item.hourlyRate === null || item.currency === null) continue;
    item.amount = amountCents(item.billedMs, item.hourlyRate);
    totals.set(item.currency, (totals.get(item.currency) ?? 0) + item.amount);
  }
  const byName = <T extends { name: string }>(a: T, b: T) =>
    a.name.localeCompare(b.name);
  return {
    client: clientInfo,
    from: input.from,
    to: input.to,
    projects: [...projects.values()].sort(byName),
    people: [...people.values()].sort(byName),
    lines,
    totalMs,
    totalBilledMs,
    rule,
    totals: [...totals]
      .map(([currency, amount]) => ({ currency, amount }))
      .sort((a, b) => a.currency.localeCompare(b.currency)),
    running: runningRows.length,
    locked: rows.length > 0 && rows.every((row) => row.locked),
  };
}
