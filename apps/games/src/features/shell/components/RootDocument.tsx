import { HeadContent, Outlet, Scripts } from "@tanstack/react-router";

export function RootDocument() {
  return (
    <html lang="en">
      <head>
        <HeadContent />
      </head>
      <body className="bg-canvas text-fg font-sans antialiased">
        <Outlet />
        <Scripts />
      </body>
    </html>
  );
}
