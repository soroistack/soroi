import { HeadContent, Outlet, Scripts } from "@tanstack/react-router";
import { Toaster } from "~/ui/Toaster";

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
