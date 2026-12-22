import { createIsomorphicFn } from "@tanstack/react-start";
import { env } from "~/platform/env";

// Server-side rendering calls the app's own tRPC endpoint directly, not through the public domain.
// PORT is set in the image. Local dev has only BASE_URL.
export const getBaseUrl = createIsomorphicFn()
  .client(() => window.location.origin)
  .server(() => (env.PORT ? `http://127.0.0.1:${env.PORT}` : env.BASE_URL));
