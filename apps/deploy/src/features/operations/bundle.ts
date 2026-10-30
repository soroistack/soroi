import type { PlanCost, QuotaDelta } from "~/features/operations/operations";
import { isDedicatedCpuType } from "~/features/billing/billing";

// A plan bundle runs several operations in order under one approval.
// A later step's input may hold a reference to an earlier step's result:
//   { "$ref": "<step key>.result.<field>[.<field>…]" }, e.g. { "$ref": "server.result.ipv4" }.
// The engine swaps each reference for that value right before the step runs.

export const MAX_BUNDLE_STEPS = 12;

export const BUNDLE_STEP_STATUSES = [
  "pending",
  "running",
  "done",
  "failed",
  "skipped",
] as const;

export type BundleStepStatus = (typeof BUNDLE_STEP_STATUSES)[number];

const STEP_KEY = /^[a-z][a-z0-9_]{0,39}$/;
const REF =
  /^([a-z][a-z0-9_]{0,39})\.result((?:\.[A-Za-z][A-Za-z0-9_]{0,62})+)$/;

export interface BundleRef {
  $ref: string;
}

// The input type of a step, where any value may also be a reference.
export type WithRefs<T> = T extends readonly (infer U)[]
  ? WithRefs<U>[] | BundleRef
  : T extends object
    ? { [K in keyof T]: WithRefs<T[K]> } | BundleRef
    : T | BundleRef;

export function isStepKey(key: string) {
  return STEP_KEY.test(key);
}

export function isBundleRef(value: unknown): value is BundleRef {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    return false;
  }
  const keys = Object.keys(value);
  return (
    keys.length === 1 &&
    keys[0] === "$ref" &&
    typeof (value as { $ref: unknown }).$ref === "string"
  );
}

export function parseRef(ref: string) {
  const match = REF.exec(ref);
  if (!match?.[1] || !match[2]) return null;
  return { step: match[1], path: match[2].slice(1).split(".") };
}

// stepRef("server", "ipv4") is { $ref: "server.result.ipv4" }.
export function stepRef(step: string, ...path: [string, ...string[]]) {
  return { $ref: `${step}.result.${path.join(".")}` } satisfies BundleRef;
}

// Every reference inside a JSON value.
export function findRefs(value: unknown): BundleRef[] {
  if (isBundleRef(value)) return [value];
  if (Array.isArray(value)) return value.flatMap(findRefs);
  if (typeof value === "object" && value !== null) {
    return Object.values(value).flatMap(findRefs);
  }
  return [];
}

type Resolved = { ok: true; value: unknown } | { ok: false; message: string };

function readPath(result: unknown, path: string[]) {
  let current: unknown = result;
  for (const field of path) {
    // Own properties only, so "constructor" or "__proto__" never reach the prototype.
    if (
      typeof current !== "object" ||
      current === null ||
      Array.isArray(current) ||
      !Object.hasOwn(current, field)
    ) {
      return undefined;
    }
    current = (current as Record<string, unknown>)[field];
  }
  return current;
}

// Replaces every reference with the value from the results of earlier steps.
// A reference to a missing or empty value fails, so a step never runs with a hole in its input.
export function resolveRefs(
  value: unknown,
  results: ReadonlyMap<string, unknown>,
): Resolved {
  if (isBundleRef(value)) {
    const ref = parseRef(value.$ref);
    if (!ref)
      return { ok: false, message: `"${value.$ref}" is not a reference.` };
    if (!results.has(ref.step)) {
      return { ok: false, message: `Step "${ref.step}" has no result yet.` };
    }
    const found = readPath(results.get(ref.step), ref.path);
    if (found === undefined || found === null) {
      return {
        ok: false,
        message: `Step "${ref.step}" returned no ${ref.path.join(".")}.`,
      };
    }
    return { ok: true, value: found };
  }
  if (Array.isArray(value)) {
    const items: unknown[] = [];
    for (const item of value) {
      const resolved = resolveRefs(item, results);
      if (!resolved.ok) return resolved;
      items.push(resolved.value);
    }
    return { ok: true, value: items };
  }
  if (typeof value === "object" && value !== null) {
    const entries: [string, unknown][] = [];
    for (const [key, item] of Object.entries(value)) {
      const resolved = resolveRefs(item, results);
      if (!resolved.ok) return resolved;
      entries.push([key, resolved.value]);
    }
    return { ok: true, value: Object.fromEntries(entries) };
  }
  return { ok: true, value };
}

// Step keys are unique, and each reference points to an earlier step.
export function checkStepOrder(
  steps: readonly { key: string; input: unknown }[],
): { ok: true } | { ok: false; message: string } {
  if (steps.length === 0)
    return { ok: false, message: "A bundle needs a step." };
  if (steps.length > MAX_BUNDLE_STEPS) {
    return {
      ok: false,
      message: `A bundle has at most ${MAX_BUNDLE_STEPS} steps.`,
    };
  }
  const earlier = new Set<string>();
  for (const step of steps) {
    if (!isStepKey(step.key)) {
      return { ok: false, message: `"${step.key}" is not a valid step key.` };
    }
    if (earlier.has(step.key)) {
      return { ok: false, message: `Step key "${step.key}" is used twice.` };
    }
    for (const ref of findRefs(step.input)) {
      const parsed = parseRef(ref.$ref);
      if (!parsed) {
        return { ok: false, message: `"${ref.$ref}" is not a reference.` };
      }
      if (!earlier.has(parsed.step)) {
        return {
          ok: false,
          message: `Step "${step.key}" refers to "${parsed.step}", which does not run before it.`,
        };
      }
    }
    earlier.add(step.key);
  }
  return { ok: true };
}

// One step of a bundle as the plan shows it.
export interface PlanStep {
  position: number;
  key: string;
  // Plain name of what the step makes, e.g. "Server" or "Domain".
  title: string;
  operation: string;
  summary: string;
  effects: string[];
  destructive: boolean;
  paid: boolean;
  cost: PlanCost;
  // Keys of earlier steps whose results this step's input uses.
  waitsFor: string[];
}

// Cost lines of all steps, each named after its step, and the sum of the step totals.
export function sumCosts(
  steps: readonly { title: string; cost: PlanCost }[],
): PlanCost {
  const oneOffCents = steps.reduce(
    (sum, step) => sum + (step.cost.oneOffCents ?? 0),
    0,
  );
  return {
    lines: steps.flatMap((step) =>
      step.cost.lines.map((line) => ({
        label: `${step.title}: ${line.label}`,
        monthlyCents: line.monthlyCents,
        ...(line.oneOffCents ? { oneOffCents: line.oneOffCents } : {}),
      })),
    ),
    monthlyCents: steps.reduce((sum, step) => sum + step.cost.monthlyCents, 0),
    ...(oneOffCents > 0 ? { oneOffCents } : {}),
  };
}

const QUOTA_COUNTERS = [
  "servers",
  "volumeGb",
  "managedDatabases",
  "primaryIpv4",
  "loadBalancers",
] as const;

// Adds the quota of all steps. A dedicated vCPU server type wins, so the guard checks the strictest one.
export function sumQuotas(
  quotas: readonly (QuotaDelta | undefined)[],
): QuotaDelta | undefined {
  const present = quotas.filter((quota) => quota !== undefined);
  if (present.length === 0) return undefined;
  const total: QuotaDelta = {};
  for (const counter of QUOTA_COUNTERS) {
    const sum = present.reduce((acc, quota) => acc + (quota[counter] ?? 0), 0);
    if (sum !== 0) total[counter] = sum;
  }
  const types = present.flatMap((quota) =>
    quota.serverType ? [quota.serverType] : [],
  );
  const serverType = types.find(isDedicatedCpuType) ?? types[0];
  if (serverType) total.serverType = serverType;
  return total;
}
