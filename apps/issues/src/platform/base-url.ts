import { createIsomorphicFn } from "@tanstack/react-start";
import { env } from "~/platform/env";

// Server-side rendering calls the app's own tRPC endpoint directly, not through the public domain.
export const getBaseUrl = createIsomorphicFn()
  .client(() => window.location.origin)
  .server(() => `http://localhost:${env.PORT}`);
