import { SHORT_ENTRY_MS } from "~/features/cleanup/problems";

// A minimum length per entry and a step to round up to, both in minutes. 0 turns a part off.
export type BillingRule = { minMinutes: number; roundMinutes: number };

export const NO_RULE: BillingRule = { minMinutes: 0, roundMinutes: 0 };

export const MAX_MIN_MINUTES = 480;
export const ROUND_STEPS = [0, 5, 6, 10, 15, 30, 60] as const;

export function hasRule(rule: BillingRule) {
  return rule.minMinutes > 0 || rule.roundMinutes > 0;
}

// The length after the rule. Entries under a minute stay as they are: they are clicks by mistake, and Clean up lists them.
export function ruledMs(ms: number, rule: BillingRule) {
  if (ms < SHORT_ENTRY_MS) return ms;
  let out = Math.max(ms, rule.minMinutes * 60_000);
  if (rule.roundMinutes > 0) {
    const step = rule.roundMinutes * 60_000;
    out = Math.ceil(out / step) * step;
  }
  return out;
}

// What the client pays for: the rule first, then the project's multiplier.
export function billedMs(ms: number, rule: BillingRule, billPercent: number) {
  return Math.round((ruledMs(ms, rule) * billPercent) / 100);
}

// 150 -> "1.5"
export function multiplierText(billPercent: number) {
  return String(billPercent / 100);
}

// "1.5" or "1,5" -> 150. Null when it is not a multiplier from 0.1 to 10.
export function parseMultiplier(text: string) {
  const value = Number(text.trim().replace(",", "."));
  if (!Number.isFinite(value) || value < 0.1 || value > 10) return null;
  return Math.round(value * 100);
}

// "At least 30 min per entry, rounded up to 15 min."
export function ruleText(rule: BillingRule) {
  const parts = [];
  if (rule.minMinutes > 0)
    parts.push(`at least ${rule.minMinutes} min per entry`);
  if (rule.roundMinutes > 0)
    parts.push(`rounded up to ${rule.roundMinutes} min`);
  if (!parts.length) return "Real length.";
  const text = parts.join(", ");
  return `${text[0]!.toUpperCase()}${text.slice(1)}.`;
}
