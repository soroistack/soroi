/// <reference types="vite/client" />
import { createRootRoute, HeadContent, Link, Outlet, Scripts } from "@tanstack/react-router";
import { type ReactNode, useEffect } from "react";

export const Route = createRootRoute({
  head: () => ({
    meta: [{ charSet: "utf-8" }, { name: "viewport", content: "width=device-width, initial-scale=1" }, { title: "Auth example" }],
  }),
  component: () => (
    <Document>
      <nav style={{ display: "flex", gap: 12, marginBottom: 16 }}>
        <Link to="/">Home</Link>
        <Link to="/app">App</Link>
        <Link to="/settings">Settings</Link>
        <Link to="/login">Login</Link>
        <Link to="/signup">Sign up</Link>
        <Link to="/required">Required</Link>
        <form method="post" action="/auth/sign-out" style={{ display: "inline" }}>
          <button data-testid="sign-out">Sign out</button>
        </form>
      </nav>
      <Outlet />
    </Document>
  ),
});

function Document({ children }: { children: ReactNode }) {
  useEffect(() => {
    document.body.dataset.hydrated = "1";
  }, []);
  return (
    <html lang="en">
      <head>
        <HeadContent />
      </head>
      <body style={{ fontFamily: "system-ui, sans-serif", maxWidth: 760, margin: "24px auto", padding: "0 16px" }}>
        {children}
        <Scripts />
      </body>
    </html>
  );
}
