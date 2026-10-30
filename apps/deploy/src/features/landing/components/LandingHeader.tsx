import { Link } from "@tanstack/react-router";
import { Wordmark } from "~/features/shell/components/Wordmark";
import { buttonVariants } from "~/ui/button-variants";

const SECTIONS = [
  { href: "#how-it-works", label: "How it works" },
  { href: "#pricing", label: "Pricing" },
  { href: "#faq", label: "Questions" },
] as const;

export function LandingHeader() {
  return (
    <header className="mx-auto flex h-16 w-full max-w-[1200px] items-center gap-6 px-4 sm:px-8">
      <Wordmark />
      <nav aria-label="Sections" className="hidden items-center gap-1 md:flex">
        {SECTIONS.map((section) => (
          <a
            key={section.href}
            href={section.href}
            className={buttonVariants({ variant: "ghost", size: "sm" })}
          >
            {section.label}
          </a>
        ))}
      </nav>
      <div className="ml-auto flex items-center gap-2">
        <Link
          to="/sign-in"
          className={buttonVariants({ variant: "ghost", size: "sm" })}
        >
          Sign in
        </Link>
        <Link
          to="/sign-up"
          className={buttonVariants({ variant: "secondary", size: "sm" })}
        >
          Sign up
        </Link>
      </div>
    </header>
  );
}
