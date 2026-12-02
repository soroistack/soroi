import { isNotFound, isRedirect } from "@tanstack/react-router";
import { createMiddleware, createStart } from "@tanstack/react-start";

// The router turns a failed server function into an error page and logs nothing. This writes the
// error and its stack to the server log, so it shows in `docker logs`. Redirects are not errors.
const logServerErrors = createMiddleware({ type: "function" }).server(
  async ({ next }) => {
    try {
      return await next();
    } catch (error) {
      if (!isRedirect(error) && !isNotFound(error))
        console.error("plaingit: server function failed:", error);
      throw error;
    }
  },
);

export const startInstance = createStart(() => ({
  functionMiddleware: [logServerErrors],
}));
