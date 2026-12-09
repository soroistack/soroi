import { Link } from "@tanstack/react-router";
import { Wordmark } from "~/features/shell/components/Wordmark";
import { buttonVariants } from "~/ui/button-variants";
import { useT } from "~/features/i18n/use-t";

const SECTIONS = [
  { href: "#how-it-works", label: "landing.header.howItWorks" },
  { href: "#faq", label: "landing.header.questions" },
] as const;

export function LandingHeader() {
  const t = useT();
  return (
    <header className="mx-auto flex h-16 w-full max-w-[1200px] items-center gap-6 px-4 sm:px-8">
      <Wordmark />
      <nav aria-label={t("landing.landingHeader.sections")} className="hidden items-center gap-1 md:flex">
        {SECTIONS.map((section) => (
          <a
            key={section.href}
            href={section.href}
            className={buttonVariants({ variant: "ghost", size: "sm" })}
          >
            {t(section.label)}
          </a>
        ))}
      </nav>
      <div className="ml-auto flex items-center gap-2">
        <Link
          to="/sign-in"
          className={buttonVariants({ variant: "ghost", size: "sm" })}
        >
          {t("landing.landingHeader.signIn")}</Link>
      </div>
    </header>
  );
}
