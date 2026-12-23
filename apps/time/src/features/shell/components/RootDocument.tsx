import { Toaster } from "@soroi/ui";
import { HeadContent, Outlet, Scripts } from "@tanstack/react-router";
import { timeZoneScript } from "~/features/people/time-zone-cookie";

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
