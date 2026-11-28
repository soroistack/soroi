import { AdminProvider, Toaster } from "@kaarel/admin-ui";
import { Outlet, useNavigate, useRouterState } from "@tanstack/react-router";
import { RouterLink } from "./RouterLink";

// Nav items for an app's home ("/", "/rehviekspress") match only that exact path.
const homePaths = new Set(["/", "/rehviekspress"]);

export function AdminRoot() {
  const pathname = useRouterState({ select: (state) => state.location.pathname });
  const navigate = useNavigate();

  return (
    <AdminProvider
      linkComponent={RouterLink}
      isActive={(href) =>
        homePaths.has(href)
          ? pathname === href
          : pathname === href || pathname.startsWith(`${href}/`)
      }
      navigate={(href) => void navigate({ to: href })}
    >
      <Outlet />
      <Toaster />
    </AdminProvider>
  );
}
