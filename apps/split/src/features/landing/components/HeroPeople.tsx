import type { TripPerson } from "~/features/landing/demo-trip";
import type { Transfer } from "~/features/money/settle";
import { Fragment } from "react";
import { Avatar } from "@soroi/ui";
import { NetLabel } from "~/features/balances/components/NetLabel";
import { MoneyArcs } from "~/features/landing/components/MoneyArcs";
import { nameOf } from "~/features/landing/demo-trip";
import { formatMoney } from "~/features/money/amount";

export function HeroPeople({
  rows,
  plan,
  made,
}: {
  rows: TripPerson[];
  plan: Transfer[];
  made: Transfer[];
}) {
  const widest = Math.max(1, ...rows.map((row) => Math.abs(row.net)));
  return (
    <div className="split-rows relative">
      <ul className="@container flex flex-col gap-2.5">
        {rows.map((row) => (
          <li
            key={row.personId}
            data-person={row.personId}
            className="bg-surface rounded-panel relative flex h-16 items-center gap-3 px-4"
          >
            <Avatar name={nameOf(row.personId)} email={null} />
            <div className="min-w-0 flex-1">
              <div className="flex items-baseline justify-between gap-3">
                <span className="truncate text-base font-medium">
                  {nameOf(row.personId)}
                </span>
                <NetLabel
                  net={row.net}
                  currency="EUR"
                  subject={nameOf(row.personId)}
                  className="text-sm sm:text-base"
                />
              </div>
              <div className="text-fg-muted text-caption flex justify-between gap-3 whitespace-nowrap tabular-nums">
                <span className="truncate">
                  {row.paidFor.length > 0 ? "Paid " : "Paid nothing yet"}
                  {row.paidFor.map(({ name, amount }, i) => (
                    <Fragment key={name}>
                      {i > 0 && ", "}
                      {name}
                      <span className="hidden @sm:inline">
                        {" "}
                        {formatMoney(amount, "EUR")}
                      </span>
                    </Fragment>
                  ))}
                </span>
                <span className="hidden shrink-0 @sm:inline">
                  share {formatMoney(row.share, "EUR")}
                </span>
              </div>
            </div>
            <span
              className={`split-bar ${row.net >= 0 ? "bg-add" : "bg-del"}`}
              style={{
                width: `calc(${Math.abs(row.net) / widest} * (100% - 2rem))`,
              }}
            />
          </li>
        ))}
      </ul>
      <MoneyArcs
        order={rows.map((row) => row.personId)}
        plan={plan}
        made={made}
      />
    </div>
  );
}
