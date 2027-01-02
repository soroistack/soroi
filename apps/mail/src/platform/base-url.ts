import { createIsomorphicFn } from "@tanstack/react-start";
import { env } from "~/platform/env";

export const getBaseUrl = createIsomorphicFn()
  .client(() => window.location.origin)
  .server(() => (env.PORT ? `http://127.0.0.1:${env.PORT}` : env.BASE_URL));
