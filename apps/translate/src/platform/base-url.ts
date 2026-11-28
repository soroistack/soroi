import { createIsomorphicFn } from "@tanstack/react-start";
import { env } from "~/platform/env";

export const getBaseUrl = createIsomorphicFn()
  .client(() => window.location.origin)
  .server(() => env.BASE_URL);
