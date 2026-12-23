import { env } from "~/platform/env";

import { startFakeMeta } from "./server";

if (!env.META_FAKE_URL || !env.META_APP_ID || !env.META_APP_SECRET)
  throw new Error("Set META_FAKE_URL, META_APP_ID and META_APP_SECRET first.");
await startFakeMeta({
  url: env.META_FAKE_URL,
  appId: env.META_APP_ID,
  appSecret: env.META_APP_SECRET,
  deliver: async (body, headers) => {
    const response = await fetch(`${env.BASE_URL}/api/meta/webhook`, {
      method: "POST",
      headers,
      body,
    });
    return response.status;
  },
  stateFile: process.env.FAKE_META_STATE,
});
console.info(`Test customers: ${env.META_FAKE_URL}`);
