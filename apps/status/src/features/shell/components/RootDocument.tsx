import { Toaster } from "@soroi/ui";
import { HeadContent, Outlet, Scripts } from "@tanstack/react-router";
import { timeZoneScript } from "~/features/session/time-zone";

export function RootDocument() {
  return (
    <html lang="en">
      <head>
        <script dangerouslySetInnerHTML={{ __html: timeZoneScript }} />
        <HeadContent />
        <meta
          name="theme-color"
          content="#f2f8fc"
          media="(prefers-color-scheme: light)"
        />
        <meta
          name="theme-color"
          content="#040915"
          media="(prefers-color-scheme: dark)"
        />
      </head>
      <body>
        <Outlet />
        <Toaster />
        <Scripts />
      </body>
    </html>
  );
}
