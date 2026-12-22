import { SuiteSwitcher } from "@soroi/ui";
import { HeadContent, Outlet, Scripts, useMatch } from "@tanstack/react-router";
import { SOROI_DOMAIN } from "~/platform/suite-domain";
import { Toaster } from "~/ui/Toaster";

export function RootDocument() {
  // The shell can also show the landing page, where the context has no user.
  const pinnedApps = useMatch({
    from: "/_app",
    shouldThrow: false,
    select: (match) => match.context.user?.pinnedApps,
  });
  return (
    <html lang="en">
      <head>
        <HeadContent />
      </head>
      <body>
        <Outlet />
        <SuiteSwitcher
          current="translate"
          domain={SOROI_DOMAIN}
          pinnedApps={pinnedApps}
        />
        <Toaster />
        <Scripts />
      </body>
    </html>
  );
}
