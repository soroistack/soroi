import { createIsomorphicFn } from "@tanstack/react-start";
import { env } from "~/platform/env";

// The browser calls its own origin. Server-side rendering calls the web process directly, not through gitd.
export const getBaseUrl = createIsomorphicFn()
  .client(() => window.location.origin)
  .server(() => `http://127.0.0.1:${env.PORT}`);
