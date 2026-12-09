import type { ReactNode } from "react";
import { formatCents } from "~/features/billing/format-money";
import { Switch } from "~/ui/Switch";
import { useFormat } from "~/features/i18n/use-t";

interface ExtraToggleProps {
  title: string;
  description: string;
  checked: boolean;
  onCheckedChange: (checked: boolean) => void;
  // Shown at the right. Null when the extra is not available here.
  monthlyCents: number | null;
  unavailable?: string;
  // Replaces the monthly price, e.g. "Yearly" for a bought domain.
  priceNote?: string;
  children?: ReactNode;
}

// One optional part of a project: a switch, a plain description, its price, and its settings when on.
export function ExtraToggle({
  title,
  description,
  checked,
  onCheckedChange,
  monthlyCents,
  unavailable,
  priceNote,
  children,
}: ExtraToggleProps) {
  const format = useFormat();
  const disabled = monthlyCents === null;
  return (
    <div className="border-line flex flex-col gap-3 border-t py-4 first:border-t-0">
      <div className="flex items-start gap-3">
        <Switch
          checked={checked && !disabled}
          disabled={disabled}
          onCheckedChange={onCheckedChange}
          aria-label={title}
          className="mt-0.5"
        />
        <div className="flex min-w-0 flex-1 flex-col gap-0.5">
          <span className="text-fg text-sm font-medium">{title}</span>
          <span className="text-fg-muted text-[0.8125rem]">
            {disabled && unavailable ? unavailable : description}
          </span>
        </div>
        <span className="text-fg-muted font-mono text-xs tabular-nums">
          {priceNote && monthlyCents !== null
            ? priceNote
            : monthlyCents === null
              ? "—"
              : monthlyCents === 0
                ? "Free"
                : `${format.money(monthlyCents)}/mo`}
        </span>
      </div>
      {checked && !disabled && children ? (
        <div className="pl-13">{children}</div>
      ) : null}
    </div>
  );
}
