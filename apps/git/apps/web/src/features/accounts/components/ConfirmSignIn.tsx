import { useLocation } from "@tanstack/react-router";
import { accountReauthHref } from "~/features/accounts/suite-links";
import { useSuite } from "~/features/accounts/use-suite";
import { buttonClasses } from "~/ui/button-classes";
import { panel } from "~/ui/panel";

export function ConfirmSignIn() {
  const suite = useSuite();
  const href = useLocation({ select: (l) => l.href });
  if (!suite) return null;
  return (
    <div
      className={`${panel} my-6 flex flex-wrap items-center justify-between gap-3 p-4 sm:p-5`}
    >
      <p className="text-fg-muted text-sm">
        Confirm that it is you to add new keys, tokens and runners.
      </p>
      <a
        href={accountReauthHref(suite, href)}
        className={buttonClasses("primary", "sm")}
      >
        Confirm
      </a>
    </div>
  );
}
