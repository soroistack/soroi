import { Link } from "@tanstack/react-router";
import { Logo } from "./Logo";

export function SiteHeader({ wide = false }: { wide?: boolean }) {
  return (
    <header className="sticky top-0 z-40 border-b border-rule bg-bg">
      <a href="#content" className="skip-link">
        Skip to content
      </a>
      <div className={`mx-auto flex h-14 items-center justify-between gap-4 px-4 sm:px-6 ${wide ? "max-w-7xl" : "max-w-6xl"}`}>
        <Link to="/" className="flex items-center gap-2.5 font-mono text-sm font-medium">
          <Logo />
          @kaaarel/auth
        </Link>
        <nav aria-label="Main" className="flex items-center gap-5 text-sm">
          <Link
            to="/docs/$slug"
            params={{ slug: "introduction" }}
            className="text-muted hover:text-ink"
            activeOptions={{ exact: false }}
          >
            Docs
          </Link>
          <Link to="/install" className="text-muted hover:text-ink data-[status=active]:text-ink">
            Install
          </Link>
          <a href="/llms.txt" className="text-muted hover:text-ink">
            llms.txt
          </a>
        </nav>
      </div>
    </header>
  );
}
