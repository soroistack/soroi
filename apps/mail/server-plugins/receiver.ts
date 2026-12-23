import type { SMTPServer } from "smtp-server";
import { definePlugin } from "nitro";

import { createReceiver } from "../src/features/inbound/server/receiver";
import { env } from "../src/platform/env";

// The state lives on globalThis, so a dev reload closes the old receiver first.
const store = globalThis as { mailReceiver?: SMTPServer };

export default definePlugin((nitroApp) => {
  store.mailReceiver?.close();
  if (!env.SMTP_PORT) return;
  const receiver = createReceiver();
  store.mailReceiver = receiver;
  receiver.listen(env.SMTP_PORT, env.SMTP_HOST, () =>
    console.info(`Mail receiver listens on port ${env.SMTP_PORT}.`),
  );
  nitroApp.hooks.hook("close", () => receiver.close());
});
