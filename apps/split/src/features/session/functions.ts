import { viewerColor } from "@soroi/suite";
// Server functions. Pages import them. In the browser, the TanStack Start compiler turns each body into an RPC call.
import { createServerFn } from "@tanstack/react-start";
import { auth } from "~/platform/auth";

// The guard of every signed-in page. Null means signed out.
export const getSession = createServerFn().handler(async () => {
  const user = await auth.user();
  if (!user) return null;
  const current = await auth.workspaces.current();
  const color = await viewerColor(
    auth.workspaces,
    current?.workspace.id,
    user.id,
  );
  return {
    user: { id: user.id, email: user.email, name: user.name, color },
    workspace: current?.workspace ?? null,
  };
});

export type SessionData = NonNullable<Awaited<ReturnType<typeof getSession>>>;

export const signOut = createServerFn({ method: "POST" }).handler(() =>
  auth.signOut(),
);
