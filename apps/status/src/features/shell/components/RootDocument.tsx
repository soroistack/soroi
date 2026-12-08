import { Toaster } from "@soroi/ui";
import { HeadContent, Outlet, Scripts } from "@tanstack/react-router";
import { timeZoneScript } from "~/features/session/time-zone";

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
