import type { ServerEnv } from "~/platform/env-schema";
import { createIsomorphicFn } from "@tanstack/react-start";
import { parseServerEnv } from "~/platform/env-schema";

// The browser gets no env. Everything it needs comes from loaders.
export const getEnv = createIsomorphicFn()
  .client(() => ({}) as ServerEnv)
  .server(() => parseServerEnv(process.env));

export const env = getEnv();

// Hidden suite mode (see env-schema.ts). Server only: the browser reads it from the shell loader.
export const suiteMode = env.SOROI_AUTH_DATABASE_URL !== "";
