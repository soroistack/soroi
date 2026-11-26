import type { ReactNode } from "react";
import { Hydrated } from "@/components/forms";

export const metadata = { title: "@kaaarel/auth Next.js example" };

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body style={{ fontFamily: "system-ui, sans-serif", maxWidth: 640, margin: "2rem auto", padding: "0 1rem" }}>
        <nav style={{ display: "flex", gap: "1rem", marginBottom: "1rem" }}>
          <a href="/">Home</a>
          <a href="/login">Sign in</a>
          <a href="/signup">Sign up</a>
          <a href="/app">App</a>
          <a href="/settings">Settings</a>
        </nav>
        {children}
        <Hydrated />
      </body>
    </html>
  );
}
