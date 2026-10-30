import { notFound, redirect } from "@tanstack/react-router";
import { createServerFn } from "@tanstack/react-start";
import { getRequestHeaders } from "@tanstack/react-start/server";
import { auth } from "~/features/accounts/server/auth";
import { permissionMapOf } from "~/features/admin/permissions";
import { operatorAccessOf } from "~/features/admin/server/operator-role";
import { env } from "~/platform/env";

// Guard for the /admin route. Everyone but the superadmin gets a 404, so the console stays hidden.
// It lives outside server/ because the route imports it. The client bundle gets an RPC stub.
export const requireOperatorPage = createServerFn({ method: "GET" }).handler(
  async () => {
    const session = await auth.api.getSession({ headers: getRequestHeaders() });
    const { role, devBypass } = operatorAccessOf(session);
    if (!role) throw notFound();
    return { can: permissionMapOf(role), devBypass };
  },
);

// For /admin/sign-in. The superadmin goes straight to the console. Never returns the client ID.
export const getAdminSignIn = createServerFn({ method: "GET" }).handler(
  async () => {
    const session = await auth.api.getSession({ headers: getRequestHeaders() });
    if (operatorAccessOf(session).role) throw redirect({ to: "/admin" });
    return {
      google: Boolean(env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET),
      devBypass: env.APP_ENV === "development",
    };
  },
);
