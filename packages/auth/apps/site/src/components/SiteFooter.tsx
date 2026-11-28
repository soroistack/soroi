import { Link } from "@tanstack/react-router";

export function SiteFooter() {
  return (
    <footer className="border-t border-rule">
      <div className="mx-auto flex max-w-6xl flex-col gap-4 px-4 py-8 text-sm text-muted sm:flex-row sm:items-center sm:justify-between sm:px-6">
        <p>
          @kaaarel/auth is MIT licensed. Made by{" "}
          <a href="https://kaarel.dev" className="link text-ink">
            Kaarel
          </a>
          .
        </p>
        <nav aria-label="Footer" className="flex flex-wrap gap-x-5 gap-y-2">
          <Link to="/docs/$slug" params={{ slug: "introduction" }} className="hover:text-ink">
            Docs
          </Link>
          <a href="/llms.txt" className="hover:text-ink">
            llms.txt
          </a>
          <a href="/llms-full.txt" className="hover:text-ink">
            llms-full.txt
          </a>
        </nav>
      </div>
    </footer>
  );
}
