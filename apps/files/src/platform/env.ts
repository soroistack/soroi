import type { ClientEnv, ServerEnv } from "~/platform/env-schema";
import { createIsomorphicFn } from "@tanstack/react-start";
import { clientEnvSchema, parseServerEnv } from "~/platform/env-schema";

type Env = ClientEnv & ServerEnv;

export const getEnv = createIsomorphicFn()
  .client(() => clientEnvSchema.parse(import.meta.env) as unknown as Env)
  .server(() => parseServerEnv(process.env) as unknown as Env);

export const env = getEnv();
