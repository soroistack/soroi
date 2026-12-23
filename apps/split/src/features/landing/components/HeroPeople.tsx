import type { Balance, Transfer } from "~/features/money/settle";
import { Avatar } from "@soroi/ui";
import { NetLabel } from "~/features/balances/components/NetLabel";
import { MoneyArcs } from "~/features/landing/components/MoneyArcs";
import { nameOf } from "~/features/landing/demo-trip";

export function HeroPeople({
  balances,
  plan,
  made,
}: {
  balances: Balance[];
  plan: Transfer[];
  made: Transfer[];
}) {
  const widest = Math.max(1, ...balances.map((row) => Math.abs(row.net)));
  return (
    <div className="split-rows relative">
      <ul className="flex flex-col gap-3">
        {balances.map((row) => (
          <li
            key={row.personId}
            data-person={row.personId}
            className="bg-surface rounded-panel relative flex h-14 items-center gap-3 px-4"
          >
            <Avatar name={nameOf(row.personId)} email={null} />
            <span className="min-w-0 flex-1 truncate text-base font-medium">
              {nameOf(row.personId)}
            </span>
            <NetLabel
              net={row.net}
              currency="EUR"
              subject={nameOf(row.personId)}
              className="text-sm sm:text-base"
            />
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
        order={balances.map((row) => row.personId)}
        plan={plan}
        made={made}
      />
    </div>
  );
}
