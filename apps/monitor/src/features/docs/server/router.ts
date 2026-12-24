import { resolve } from "node:path";
import { env } from "~/platform/env";
import { createTRPCRouter, publicProcedure } from "~/platform/trpc";

export const docsRouter = createTRPCRouter({
  // The packages are not published yet. This server hands them out for local testing.
  localPackages: publicProcedure.query(() => {
    const baseUrl = env.BASE_URL;
    return {
      baseUrl,
      js: `${baseUrl}/sdk/soroi-sdk-0.2.0.tgz`,
      python: `${baseUrl}/sdk/soroi-monitor-0.1.0.tar.gz`,
      phpPath: resolve("sdk/php"),
    };
  }),
});
