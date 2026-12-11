import type { SmartIdConfig } from "~/features/smart-id/server/client";
import { env } from "~/platform/env";

// SK's public demo relying party. It signs only with test accounts.
const DEMO: SmartIdConfig = {
  baseUrl: "https://sid.demo.sk.ee/smart-id-rp/v3/",
  relyingPartyUUID: "00000000-0000-4000-8000-000000000000",
  relyingPartyName: "DEMO",
};

const DEMO_TSA = "http://demo.sk.ee/tsa";

/** Null when Smart-ID is not set up: production needs its own relying party and time-stamp service. */
export function smartIdSetup(): {
  config: SmartIdConfig;
  tsaUrl: string;
  demo: boolean;
} | null {
  const production = env.APP_ENV === "production";
  if (env.SMART_ID_RP_UUID && env.SMART_ID_RP_NAME) {
    const tsaUrl = env.SIGN_TSA_URL ?? (production ? null : DEMO_TSA);
    if (!tsaUrl) return null;
    return {
      config: {
        baseUrl: env.SMART_ID_URL ?? "https://rp-api.smart-id.com/v3/",
        relyingPartyUUID: env.SMART_ID_RP_UUID,
        relyingPartyName: env.SMART_ID_RP_NAME,
      },
      tsaUrl,
      demo: false,
    };
  }
  if (production) return null;
  return { config: DEMO, tsaUrl: env.SIGN_TSA_URL ?? DEMO_TSA, demo: true };
}
