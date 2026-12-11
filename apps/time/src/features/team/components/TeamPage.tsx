import { PageHeader } from "@soroi/ui";
import { useSuspenseQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { formatHours } from "~/features/clock/duration";
import { formatWeekday } from "~/features/clock/zone";
import { WeekNav } from "~/features/entries/components/WeekNav";
import { useTRPC } from "~/platform/trpc-client";

// Everyone's hours per day in one week. A name opens that person's week.
export function TeamPage({ week, today }: { week?: string; today: string }) {
  const trpc = useTRPC();
  const { data } = useSuspenseQuery(trpc.admin.team.queryOptions({ week }));
  const dayTotals = data.days.map((_, index) =>
    data.people.reduce((sum, person) => sum + (person.days[index] ?? 0), 0),
  );
  return (
    <>
      <PageHeader
        title="Team"
        description="Hours per person and day. Open a person to fix an entry or ask about it."
        actions={<WeekNav monday={data.days[0]!} today={today} />}
      />
      <div className="rounded-panel border-line bg-surface overflow-x-auto border">
        <table className="w-full min-w-[44rem] text-sm">
          <thead>
            <tr className="border-line text-fg-subtle text-caption border-b text-left">
              <th className="px-4 py-2.5 font-medium">Person</th>
              {data.days.map((day) => (
                <th
                  key={day}
                  className={`px-2 py-2.5 text-right font-medium ${day === today ? "text-fg" : ""}`}
                >
                  {formatWeekday(day)}
                </th>
              ))}
              <th className="px-4 py-2.5 text-right font-medium">Week</th>
            </tr>
          </thead>
          <tbody className="divide-line divide-y">
            {data.people.map((person) => (
              <tr key={person.userId} className="hover:bg-raised/40">
                <td className="px-4 py-2.5">
                  <Link
                    to="/team/$userId"
                    params={{ userId: person.userId }}
                    search={{ week }}
                    className="hover:text-accent flex items-center gap-2 font-medium"
                  >
                    {person.name}
                    {person.running ? (
                      <span
                        title="Timer running"
                        className="bg-accent size-1.5 animate-pulse rounded-full"
                      />
                    ) : null}
                  </Link>
                </td>
                {person.days.map((ms, index) => (
                  <td
                    key={data.days[index]}
                    suppressHydrationWarning
                    className={`px-2 py-2.5 text-right font-mono tabular-nums ${ms ? "text-fg" : "text-fg-subtle/60"}`}
                  >
                    {ms ? formatHours(ms) : "·"}
                  </td>
                ))}
                <td
                  suppressHydrationWarning
                  className="px-4 py-2.5 text-right font-mono font-medium tabular-nums"
                >
                  {formatHours(person.totalMs)}
                </td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr className="border-line-strong text-fg-muted border-t">
              <td className="px-4 py-2.5 font-medium">Total</td>
              {dayTotals.map((ms, index) => (
                <td
                  key={data.days[index]}
                  suppressHydrationWarning
                  className="px-2 py-2.5 text-right font-mono tabular-nums"
                >
                  {formatHours(ms)}
                </td>
              ))}
              <td
                suppressHydrationWarning
                className="text-fg px-4 py-2.5 text-right font-mono font-medium tabular-nums"
              >
                {formatHours(dayTotals.reduce((sum, ms) => sum + ms, 0))}
              </td>
            </tr>
          </tfoot>
        </table>
      </div>
    </>
  );
}
