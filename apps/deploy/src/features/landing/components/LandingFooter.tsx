import { Link } from "@tanstack/react-router";
import { Wordmark } from "~/features/shell/components/Wordmark";
import { useT } from "~/features/i18n/use-t";

const linkClass =
  "text-fg-muted hover:text-fg rounded-control text-sm transition-colors duration-150";

export function LandingFooter() {
  const t = useT();
  return (
    <footer className="border-line border-t">
      <div className="mx-auto flex w-full max-w-[1200px] flex-col gap-8 px-4 py-10 sm:flex-row sm:items-start sm:justify-between sm:px-8">
        <div className="flex flex-col gap-3">
          <Wordmark />
          <p className="text-fg-muted text-sm">{t("landing.landingFooter.yourAppsOnYour")}</p>
        </div>
        <nav aria-label={t("landing.landingFooter.footer")} className="flex flex-wrap gap-x-6 gap-y-3">
          <Link to="/sign-in" className={linkClass}>
            {t("landing.landingFooter.signIn")}</Link>
          {/* Placeholders until the documents exist. */}
          <span className="text-fg-subtle text-sm">{t("landing.landingFooter.privacyComingSoon")}</span>
          <span className="text-fg-subtle text-sm">{t("landing.landingFooter.termsComingSoon")}</span>
        </nav>
      </div>
    </footer>
  );
}
