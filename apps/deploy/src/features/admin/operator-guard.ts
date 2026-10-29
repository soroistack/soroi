import { notFound } from "@tanstack/react-router";
import { createServerFn } from "@tanstack/react-start";
import { getRequestHeaders } from "@tanstack/react-start/server";
import { auth } from "~/features/accounts/server/auth";
import { permissionMapOf } from "~/features/admin/permissions";
import { operatorRoleOf } from "~/features/admin/server/operator-role";

// Guard for the /admin route. Everyone who is not an operator gets a 404, so the console stays hidden.
// It lives outside server/ because the route imports it. The client bundle gets an RPC stub.
export const requireOperatorPage = createServerFn({ method: "GET" }).handler(
  async () => {
    const session = await auth.api.getSession({ headers: getRequestHeaders() });
    const role = session ? operatorRoleOf(session.user) : null;
    if (!role) throw notFound();
    return { can: permissionMapOf(role) };
  },
);
