import { accountUrl } from "~/features/accounts/accounts";
import { useT } from "~/features/i18n/use-t";
import { buttonVariants } from "~/ui/button-variants";
import { Card } from "~/ui/Card";

export function AccountSettings({
  name,
  email,
}: {
  name: string;
  email: string;
}) {
  const t = useT();
  return (
    <Card
      title={name}
      description={t("accounts.accountSettings.signedInAs", { email })}
    >
      <a
        href={accountUrl("/")}
        className={buttonVariants({ className: "self-start" })}
      >
        {t("accounts.accountSettings.openSoroiAccount")}
      </a>
    </Card>
  );
}
