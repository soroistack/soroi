import type { ChargeGateway } from "~/features/billing/server/service";
import type { CloudDeps } from "~/features/cloud-resources/server/service";
import type { DomainPricing } from "~/features/domains/server/selling-price";
import type { DeployEmail } from "~/features/email/server/send-email";
import type { Clock } from "~/providers/hetzner/clock";
import type {
  Registrar,
  RegistrarId,
} from "~/providers/registrar/capabilities";
import { TRPCError } from "@trpc/server";
import { defaultCloudDeps } from "~/features/cloud-resources/server/service";

export type Registrars = Record<RegistrarId, Registrar | null>;

export interface DomainConfig {
  // Env defaults. Operators override the FX rate in domain_setting.
  pricing: DomainPricing;
  yearlyCapCents: number;
  lowBalanceEurCents: number;
  operatorEmails: string[];
  porkbunWebhookSecret: string;
  // Dokkr's public URL, for links in emails.
  baseUrl: string;
  cardPageUrl: string;
}

export type DomainEmail = DeployEmail & { to: string };

// What the domains feature reaches outside Dokkr. Tests pass fakes for all of it.
export interface DomainDeps {
  cloud: CloudDeps & { clock?: Clock };
  registrars: () => Promise<Registrars>;
  // Null when Dokkr cannot reach Soroi Account's billing.
  charges: () => Promise<ChargeGateway | null>;
  config: () => Promise<DomainConfig>;
  sendEmail: (email: DomainEmail) => Promise<void>;
  now: () => Date;
}

// Env-reading modules load on first use: the operations registry imports this file.
export const defaultDomainDeps: DomainDeps = {
  cloud: defaultCloudDeps,
  registrars: async () =>
    (
      await import("~/features/domains/server/registrars-from-env")
    ).registrarsFromEnv(),
  charges: async () =>
    (await import("~/features/billing/server/account-client")).accountCharges(),
  config: async () => {
    const { env } = await import("~/platform/env");
    const { accountBillingUrl } =
      await import("~/features/billing/server/service");
    return {
      pricing: {
        usdEurRate: env.USD_EUR_RATE,
        markupPct: env.DOMAIN_MARKUP_PCT,
        fixedCents: env.DOMAIN_MARKUP_FIXED_CENTS,
      },
      yearlyCapCents: env.DOMAIN_YEARLY_CAP_CENTS,
      lowBalanceEurCents: Math.round(env.REGISTRAR_LOW_BALANCE_EUR * 100),
      operatorEmails: env.OPERATOR_EMAILS,
      porkbunWebhookSecret: env.PORKBUN_WEBHOOK_SECRET,
      baseUrl: env.BASE_URL,
      cardPageUrl: accountBillingUrl(),
    };
  },
  sendEmail: async (email) =>
    (await import("~/features/email/server/send-email")).sendEmail(email),
  now: () => new Date(),
};

export const NOT_CONFIGURED = "Domain buying is not configured";

export function requireRegistrar(registrars: Registrars, id: RegistrarId) {
  const registrar = registrars[id];
  if (!registrar) {
    throw new TRPCError({
      code: "PRECONDITION_FAILED",
      message: `${NOT_CONFIGURED} on this Soroi Deploy server.`,
    });
  }
  return registrar;
}

export async function requireCharges(deps: DomainDeps) {
  const charges = await deps.charges();
  if (!charges) {
    throw new TRPCError({
      code: "PRECONDITION_FAILED",
      message: "Card payments are not set up on this Soroi Deploy server.",
    });
  }
  return charges;
}
