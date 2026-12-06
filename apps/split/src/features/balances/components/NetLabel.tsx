import { cn } from "@soroi/ui";
import { formatMoney } from "~/features/money/amount";

// "you are owed €12.00" in green, "you owe €4.50" in red, or "even".
export function NetLabel({
  net,
  currency,
  subject = "you",
  className,
}: {
  net: number;
  currency: string;
  subject?: string;
  className?: string;
}) {
  const you = subject === "you";
  if (net === 0)
    return (
      <span className={cn("text-fg-subtle", className)}>
        {you ? "you are even" : "even"}
      </span>
    );
  const amount = formatMoney(Math.abs(net), currency);
  return net > 0 ? (
    <span className={cn("text-add", className)}>
      {you ? "you are owed" : "is owed"}{" "}
      <span className="font-medium tabular-nums">{amount}</span>
    </span>
  ) : (
    <span className={cn("text-del", className)}>
      {you ? "you owe" : "owes"}{" "}
      <span className="font-medium tabular-nums">{amount}</span>
    </span>
  );
}
