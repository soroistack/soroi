import type { ApprovalCard } from "~/features/landing/claude-terminal-script";
import { formatCents } from "~/features/billing/format-money";
import { DEMO_TOTAL } from "~/features/landing/claude-terminal-script";
import { EXAMPLE_PRICES } from "~/features/landing/demo-plan";
import { cn } from "~/ui/class-names";
import { StatusDot } from "~/ui/StatusDot";

const LINES = [
  ["Small server, Falkenstein", formatCents(EXAMPLE_PRICES.smallServerCents)],
  ["Postgres database", formatCents(EXAMPLE_PRICES.smallDatabaseCents)],
  ["Domain combobulator.app", "Included"],
] as const;

// A picture of Orbit's approval page, as the terminal animation shows it.
export function ApprovalCardMock({ card }: { card: ApprovalCard }) {
  const approved = card === "approved";
  return (
    <div className="border-line-strong bg-surface-solid rounded-panel flex flex-col gap-3 border p-4 shadow-[0_24px_60px_-20px_oklch(0_0_0/0.7)]">
      <div className="flex items-center justify-between gap-3">
        <span className="font-display text-fg text-sm tracking-tight">
          Orbit approvals
        </span>
        <StatusDot
          status={approved ? "running" : "pending_approval"}
          label={approved ? "Approved" : "Awaiting approval"}
          className="text-xs"
        />
      </div>
      <p className="text-fg text-sm font-medium">Set up project combobulator</p>
      <dl className="flex flex-col gap-1.5 text-xs">
        {LINES.map(([label, price]) => (
          <div key={label} className="flex justify-between gap-3">
            <dt className="text-fg-muted">{label}</dt>
            <dd className="text-fg font-mono tabular-nums">{price}</dd>
          </div>
        ))}
        <div className="border-line flex justify-between gap-3 border-t pt-1.5">
          <dt className="text-fg">Monthly total, excl. VAT</dt>
          <dd className="text-fg font-mono tabular-nums">{DEMO_TOTAL}/mo</dd>
        </div>
      </dl>
      <span
        className={cn(
          "rounded-control grid h-9 place-items-center text-sm font-medium transition-[background-color,color,scale] duration-200",
          approved ? "bg-ion/15 text-ion scale-[0.97]" : "bg-ion text-ion-ink",
        )}
      >
        {approved ? "Approved" : "Approve and launch"}
      </span>
    </div>
  );
}
