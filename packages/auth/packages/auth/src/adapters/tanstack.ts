import { redirect } from "@tanstack/react-router";
import * as server from "@tanstack/react-start/server";
import type { FrameworkAdapter } from "../types.js";

type ServerModule = {
  getRequest?: () => Request;
  getWebRequest?: () => Request;
  setCookie: (name: string, value: string, options: Record<string, unknown>) => void;
  getRequestIP?: (options?: { xForwardedFor?: boolean }) => string | undefined;
};

/**
 * TanStack Start adapter. Works with 1.131+ (`getWebRequest`) and 1.160+ (`getRequest`).
 * Call auth functions only on the server: in server functions, server routes and `beforeLoad` via a server function.
 */
export function tanstackStart(): FrameworkAdapter {
  const module = server as unknown as ServerModule;
  const getRequest = module.getRequest ?? module.getWebRequest;
  if (!getRequest) throw new Error("@kaaarel/auth: this TanStack Start version has no getRequest or getWebRequest.");
  return {
    getRequest: () => getRequest(),
    setCookie: (name, value, options) => module.setCookie(name, value, { ...options }),
    redirect: (to) => {
      throw redirect({ href: to });
    },
    getIP: () => module.getRequestIP?.() ?? null,
  };
}
