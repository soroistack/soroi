import type { ComponentProps } from "react";
import { useState } from "react";
import { TextInput } from "./TextInput";

type MoneyInputProps = Omit<
  ComponentProps<typeof TextInput>,
  "value" | "defaultValue" | "onChange" | "type" | "prefix" | "suffix"
> & {
  // Amount in cents. null means empty.
  value: number | null;
  onValueChange: (cents: number | null) => void;
  currency?: string;
};

function formatCents(cents: number | null) {
  return cents === null ? "" : (cents / 100).toFixed(2);
}

// Parses "12,5" and "12.50" alike, because Estonian keyboards type a comma.
function parseCents(text: string) {
  const normalized = text.replace(/\s/g, "").replace(",", ".");
  if (normalized === "") return null;
  const amount = Number(normalized);
  return Number.isFinite(amount) ? Math.round(amount * 100) : undefined;
}

export function MoneyInput({
  value,
  onValueChange,
  currency = "€",
  onBlur,
  ...props
}: MoneyInputProps) {
  const [draft, setDraft] = useState<string | null>(null);

  return (
    <TextInput
      {...props}
      inputMode="decimal"
      suffix={currency}
      className="text-right tabular-nums"
      value={draft ?? formatCents(value)}
      onChange={(event) => {
        setDraft(event.target.value);
        const cents = parseCents(event.target.value);
        if (cents !== undefined) onValueChange(cents);
      }}
      onBlur={(event) => {
        setDraft(null);
        onBlur?.(event);
      }}
    />
  );
}
