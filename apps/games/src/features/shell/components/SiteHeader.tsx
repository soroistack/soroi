import { Link } from "@tanstack/react-router";
import { source } from "~/features/games/games";

const LINK =
  "hover:text-accent rounded-md px-3 py-2 text-sm transition-colors duration-150";

export function SiteHeader() {
  return (
    <header className="from-canvas/80 absolute inset-x-0 top-0 z-20 flex items-center justify-between bg-linear-to-b to-transparent px-4 pt-4 pb-12 sm:px-10 sm:pt-6">
      <Link to="/" className="text-lg font-semibold tracking-tight">
        Soroi Games
      </Link>
      <nav className="-mr-3 flex">
        <a href={source} className={LINK}>
          Source code
        </a>
        <a href="https://soroi.dev" className={LINK}>
          All of Soroi
        </a>
      </nav>
    </header>
  );
}
