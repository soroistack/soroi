import { existsSync, statSync } from "node:fs";
import { createServerFn } from "@tanstack/react-start";
import { env } from "~/platform/env";
import { platformName } from "~/platform/platform-name";

// What the MCP and CLI tab needs: this server's URL and whether it offers pgit for download.
export const getCliInfo = createServerFn({ method: "GET" }).handler(() => {
  const pgit = env.PLAINGIT_PGIT_BINARY;
  return {
    baseUrl: env.PLAINGIT_URL,
    pgitAvailable: !!pgit && existsSync(pgit) && statSync(pgit).isFile(),
    platform: platformName(),
    sourceUrl: env.PLAINGIT_SOURCE_URL,
  };
});
