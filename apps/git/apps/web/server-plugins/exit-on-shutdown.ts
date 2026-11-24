import { definePlugin } from "nitro";
import { closeDatabase } from "~/platform/db";

export default definePlugin(() => {
  for (const signal of ["SIGINT", "SIGTERM"] as const) {
    process.once(signal, () => {
      void closeDatabase();
      setTimeout(() => process.exit(0), 7000).unref();
    });
  }
});
