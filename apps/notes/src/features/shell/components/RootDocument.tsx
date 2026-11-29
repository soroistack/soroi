import { Toaster } from "@soroi/ui";
import { HeadContent, Outlet, Scripts } from "@tanstack/react-router";

export function RootDocument() {
  return (
    <html lang="en">
      <head>
        <HeadContent />
      </head>
      <body>
        <Outlet />
        <Toaster />
        <Scripts />
      </body>
    </html>
  );
}
