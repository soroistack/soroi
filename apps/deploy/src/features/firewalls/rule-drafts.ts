import type { FirewallRuleInput } from "~/features/firewalls/firewalls";
import {
  firewallRuleSchema,
  firewallRulesSchema,
  protocolHasPorts,
} from "~/features/firewalls/firewalls";

// One editable row of the rule editor. ips is free text: CIDRs split by commas or spaces.
export interface RuleDraft {
  key: string;
  direction: FirewallRuleInput["direction"];
  protocol: FirewallRuleInput["protocol"];
  port: string;
  ips: string;
  description: string;
}

let lastKey = 0;

export function newRuleKey() {
  lastKey += 1;
  return `rule-${lastKey}`;
}

export function ruleToDraft(rule: {
  direction: RuleDraft["direction"];
  protocol: RuleDraft["protocol"];
  port?: string | null;
  ips: readonly string[];
  description?: string | null;
}): RuleDraft {
  return {
    key: newRuleKey(),
    direction: rule.direction,
    protocol: rule.protocol,
    port: rule.port ?? "",
    ips: rule.ips.join(", "),
    description: rule.description ?? "",
  };
}

export function draftToRule(draft: RuleDraft): FirewallRuleInput {
  return {
    direction: draft.direction,
    protocol: draft.protocol,
    port: protocolHasPorts(draft.protocol) ? draft.port.trim() : null,
    ips: draft.ips.split(/[\s,]+/).filter(Boolean),
    description: draft.description.trim() || null,
  };
}

// Per-row messages and one message for the whole list, e.g. a blocked outbound port.
export function checkDrafts(drafts: RuleDraft[]) {
  const rows = drafts.map((draft) => {
    const parsed = firewallRuleSchema.safeParse(draftToRule(draft));
    return parsed.success
      ? null
      : (parsed.error.issues[0]?.message ?? "Check this rule.");
  });
  const list = rows.every((row) => row === null)
    ? firewallRulesSchema.safeParse(drafts.map(draftToRule))
    : null;
  const listError =
    list && !list.success ? (list.error.issues[0]?.message ?? null) : null;
  return { rows, listError };
}

// The first problem, for the form validator. Undefined when every rule is valid.
export function firstDraftError(drafts: RuleDraft[]) {
  const { rows, listError } = checkDrafts(drafts);
  const index = rows.findIndex((row) => row !== null);
  if (index >= 0) return `Rule ${index + 1}: ${rows[index]}`;
  return listError ?? undefined;
}
