import { definePlugin } from "nitro";
import { initServerSentry } from "~/platform/sentry-server";

export default definePlugin(() => {
  initServerSentry();
});
