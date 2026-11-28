import { Link } from "@tanstack/react-router";
import { SiteHeader } from "./SiteHeader";

export function NotFound() {
  return (
    <>
      <SiteHeader />
      <main id="content" className="mx-auto max-w-6xl px-4 py-24 sm:px-6">
        <h1 className="text-3xl font-semibold tracking-tight">Page not found</h1>
        <p className="mt-3 text-muted">This address has no page. The docs start at the introduction.</p>
        <p className="mt-6">
          <Link to="/docs/$slug" params={{ slug: "introduction" }} className="link font-medium">
            Open the introduction
          </Link>
        </p>
      </main>
    </>
  );
}
