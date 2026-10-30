import { Link } from "@tanstack/react-router";
import { Wordmark } from "~/features/shell/components/Wordmark";

const linkClass =
  "text-fg-muted hover:text-fg rounded-control text-sm transition-colors duration-150";

export function LandingFooter() {
  return (
    <footer className="border-line border-t">
      <div className="mx-auto flex w-full max-w-[1200px] flex-col gap-8 px-4 py-10 sm:flex-row sm:items-start sm:justify-between sm:px-8">
        <div className="flex flex-col gap-3">
          <Wordmark />
          <p className="text-fg-muted text-sm">
            Mission control for your apps.
          </p>
          <p className="text-fg-subtle text-xs">
            Runs on Hetzner Cloud. Not affiliated with Hetzner.
          </p>
        </div>
        <nav aria-label="Footer" className="flex flex-wrap gap-x-6 gap-y-3">
          <Link to="/sign-in" className={linkClass}>
            Sign in
          </Link>
          <Link to="/sign-up" className={linkClass}>
            Sign up
          </Link>
          {/* Placeholders until the documents exist. */}
          <span className="text-fg-subtle text-sm">Privacy (coming soon)</span>
          <span className="text-fg-subtle text-sm">Terms (coming soon)</span>
        </nav>
      </div>
    </footer>
  );
}
