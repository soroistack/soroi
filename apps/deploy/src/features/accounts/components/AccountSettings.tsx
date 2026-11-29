import { accountUrl } from "~/features/accounts/accounts";
import { buttonVariants } from "~/ui/button-variants";
import { Card } from "~/ui/Card";

export function AccountSettings({
  name,
  email,
}: {
  name: string;
  email: string;
}) {
  return (
    <Card
      title={name}
      description={`Signed in as ${email}. Your profile, password, two-factor and sessions are managed in Soroi Account.`}
    >
      <a
        href={accountUrl("/")}
        className={buttonVariants({ className: "self-start" })}
      >
        Open Soroi Account
      </a>
    </Card>
  );
}
