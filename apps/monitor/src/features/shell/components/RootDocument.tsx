import { HeadContent, Outlet, Scripts } from "@tanstack/react-router";
import { timeZoneScript } from "~/features/session/time-zone";
import { Toaster } from "~/ui/Toaster";

export function RootDocument() {
  return (
    <html lang="en">
      <head>
        <script dangerouslySetInnerHTML={{ __html: timeZoneScript }} />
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
