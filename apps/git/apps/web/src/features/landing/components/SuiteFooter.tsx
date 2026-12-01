import type { SuiteLinks } from "~/features/accounts/suite-links";
import { DESKTOP_URL } from "@soroi/suite/urls";

export function SuiteFooter({ suite }: { suite: SuiteLinks }) {
  return (
    <footer className="border-line text-fg-subtle flex flex-wrap items-center justify-between gap-4 border-t pt-6 text-sm">
      <span>
        Soroi Git is a part of Soroi: all your dev tools, in one place.
      </span>
      <span className="flex gap-5">
        <a href={suite.site} className="hover:text-fg">
          All dev tools
        </a>
        <a href={DESKTOP_URL} className="hover:text-fg">
          Desktop apps
        </a>
      </span>
    </footer>
  );
}
