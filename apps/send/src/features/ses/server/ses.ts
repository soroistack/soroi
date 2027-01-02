import type { Ses } from "~/features/ses/server/ses-contract";
import { awsSes, awsSesReady } from "~/features/ses/server/ses-aws";
import { localSes } from "~/features/ses/server/ses-local";
import { env } from "~/platform/env";

// Only production reaches AWS, even when a developer has SES keys in .env.
export const ses: Ses = env.APP_ENV === "production" ? awsSes : localSes;

export const sesReady = env.APP_ENV !== "production" || awsSesReady;

export const receivingReady =
  env.APP_ENV !== "production" ||
  (awsSesReady && Boolean(env.SES_INBOUND_BUCKET));
