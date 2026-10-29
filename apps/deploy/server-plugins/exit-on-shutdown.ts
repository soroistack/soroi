import { definePlugin } from "nitro";

export default definePlugin(() => {
  for (const signal of ["SIGINT", "SIGTERM"] as const) {
    process.once(signal, () => {
      setTimeout(() => process.exit(0), 7000).unref();
    });
  }
});
