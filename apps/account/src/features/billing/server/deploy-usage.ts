import type { BillingUsage } from "@soroi/suite/billing";
import { signBillingMessage } from "@soroi/suite/billing";
import { z } from "zod/v4";

const TIMEOUT_MS = 5000;

const billingUsage: z.ZodType<BillingUsage> = z.object({
  monthToDateCents: z.int(),
  projectedMonthCents: z.int(),
});
const notEnabled = z.object({ error: z.literal("not_enabled") });

export type DeployUsage =
  | { state: "ready"; usage: BillingUsage }
  | { state: "off" }
  | { state: "unavailable" };

export async function readDeployUsage(
  person: { userId: string; workspaceId: string },
  deps: { url: string; secret: string | undefined },
): Promise<DeployUsage> {
  if (!deps.secret) return { state: "unavailable" };
  try {
    const response = await fetch(deps.url, {
      method: "POST",
      body: signBillingMessage(deps.secret, "usage", "deploy", person),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    const body: unknown = await response.json();
    if (response.status === 404 && notEnabled.safeParse(body).success) {
      return { state: "off" };
    }
    if (response.status !== 200) {
      throw new Error(`Deploy answered ${response.status}`);
    }
    return { state: "ready", usage: billingUsage.parse(body) };
  } catch (error) {
    console.error("Reading costs from Deploy failed", error);
    return { state: "unavailable" };
  }
}
