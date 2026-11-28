import { SuiteSwitcher } from "@soroi/suite";
import { HeadContent, Outlet, Scripts } from "@tanstack/react-router";
import { SOROI_DOMAIN } from "~/platform/suite-domain";
import { Toaster } from "~/ui/Toaster";

export function RootDocument() {
  return (
    <html lang="en">
      <head>
        <HeadContent />
      </head>
      <body>
        <Outlet />
        <SuiteSwitcher current="translate" domain={SOROI_DOMAIN} />
        <Toaster />
        <Scripts />
      </body>
    </html>
  );
}
