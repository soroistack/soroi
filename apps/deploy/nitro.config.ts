import { defineConfig } from "nitro";

export default defineConfig({
  experimental: { tasks: true },
  plugins: [
    "./server-plugins/exit-on-shutdown.ts",
    "./server-plugins/background-jobs.ts",
  ],
  scanDirs: ["."],
  scheduledTasks: {},
});
