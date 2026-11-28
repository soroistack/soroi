import { resolve } from "node:path";
import { getBaseUrl } from "~/platform/base-url";
import { createTRPCRouter, publicProcedure } from "~/platform/trpc";

export const docsRouter = createTRPCRouter({
  // The packages are not published yet. This server hands them out for local testing.
  localPackages: publicProcedure.query(() => {
    const baseUrl = getBaseUrl();
    return {
      baseUrl,
      js: `${baseUrl}/sdk/hibi-js-0.1.0.tgz`,
      python: `${baseUrl}/sdk/hibi-0.1.0.tar.gz`,
      phpPath: resolve("sdk/php"),
    };
  }),
});
