import { Link } from "@tanstack/react-router";
import { buttonClasses } from "~/ui/button-classes";

export function NotFound() {
  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col items-start justify-center gap-4 px-4">
      <h1 className="font-display text-title font-medium tracking-tight">
        Page not found
      </h1>
      <p className="text-fg-muted">
        This page does not exist yet. Accounts open together with the login
        service.
      </p>
      <Link to="/" className={buttonClasses("secondary")}>
        Back to the apps
      </Link>
    </main>
  );
}
