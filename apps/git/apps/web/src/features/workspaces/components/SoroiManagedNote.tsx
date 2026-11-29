import { accountHref } from "~/features/accounts/suite-links";
import { useSuite } from "~/features/accounts/use-suite";
import { buttonClasses } from "~/ui/button-classes";
import { panel } from "~/ui/panel";

export function SoroiManagedNote() {
  const suite = useSuite();
  if (!suite) return null;
  return (
    <div
      className={`${panel} mt-4 flex flex-wrap items-center gap-3 p-4 sm:p-5`}
    >
      <p className="text-fg-muted min-w-0 flex-1 text-sm">
        Members, the name and deletion of this workspace are managed in Soroi
        Account.
      </p>
      <a
        href={accountHref(suite, "/people")}
        className={buttonClasses("secondary", "sm")}
      >
        Manage in Soroi Account
      </a>
    </div>
  );
}
