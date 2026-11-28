import type { ServerEnv } from "~/platform/env-schema";
import { createIsomorphicFn } from "@tanstack/react-start";
import { parseServerEnv } from "~/platform/env-schema";

// The browser gets no env. Everything it needs comes from loaders.
export const getEnv = createIsomorphicFn()
  .client(() => ({}) as ServerEnv)
  .server(() => parseServerEnv(process.env));

export const env = getEnv();
