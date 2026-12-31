import type { BillingRule } from "~/features/billing/billing";
import type { EntryRow } from "~/features/entries/server/service";
import type { HoursReport } from "~/features/report/server/service";
import { billedMs } from "~/features/billing/billing";
import { entryLength } from "~/features/clock/duration";
import { localDate } from "~/features/clock/zone";
import {
  APRIL,
  cafe,
  people,
  projects,
  ZONE,
} from "~/features/landing/demo-hours";
import { amountCents } from "~/features/projects/money";

const rate = cafe.hourlyRate!;

function sums(entries: EntryRow[], rule: BillingRule) {
  let ms = 0;
  let billed = 0;
  for (const entry of entries) {
    ms += entryLength(entry, 0);
    billed += billedMs(entryLength(entry, 0), rule, 100);
  }
  return { ms, billedMs: billed };
}

// The café's report for April, with the numbers the server would give for these entries.
export function cafeReport(
  entries: EntryRow[],
  rule: BillingRule,
  locked = false,
): HoursReport {
  const byProject = projects
    .filter((item) => item.clientId === cafe.id)
    .map((item) => {
      const sum = sums(
        entries.filter((entry) => entry.projectId === item.id),
        rule,
      );
      return {
        id: item.id,
        name: item.name,
        color: item.color,
        ...sum,
        hourlyRate: rate,
        amount: amountCents(sum.billedMs, rate),
        billPercent: 100,
        currency: cafe.currency,
      };
    });
  const total = sums(entries, rule);
  return {
    client: { id: cafe.id, name: cafe.name },
    ...APRIL,
    projects: byProject,
    people: people
      .map(({ userId, name }) => ({
        userId,
        name,
        ...sums(
          entries.filter((entry) => entry.userId === userId),
          rule,
        ),
      }))
      .filter((person) => person.ms > 0),
    lines: entries.map((entry) => {
      const { ms, billedMs: billed } = sums([entry], rule);
      return {
        date: localDate(entry.startedAt, ZONE),
        person: people.find((item) => item.userId === entry.userId)!.name,
        project: projects.find((item) => item.id === entry.projectId)!.name,
        description: entry.description,
        ms,
        amount: amountCents(billed, rate),
        billedMs: billed,
        currency: cafe.currency,
      };
    }),
    totalMs: total.ms,
    totalBilledMs: total.billedMs,
    rule,
    totals: [
      {
        currency: cafe.currency,
        amount: byProject.reduce((sum, item) => sum + item.amount, 0),
      },
    ],
    running: 0,
    locked,
  };
}
