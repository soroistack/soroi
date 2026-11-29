import { accountUrl } from "~/features/accounts/accounts";
import { ShellMessage } from "~/features/shell/components/ShellMessage";
import { buttonVariants } from "~/ui/button-variants";

export function NotEnabledPage({
  workspaceName,
  email,
}: {
  workspaceName: string;
  email: string;
}) {
  return (
    <ShellMessage
      code="403 · no launch pad"
      title="Deploy is not enabled for this workspace"
      tone="flare"
      actions={
        <a
          href={accountUrl("/")}
          className={buttonVariants({ variant: "primary" })}
        >
          Switch workspace
        </a>
      }
    >
      <p>
        {workspaceName} has no Deploy setup yet. Switch to a workspace that uses
        Deploy in Soroi Account, or ask its owner to enable Deploy for it.
      </p>
      <p className="text-fg-subtle text-sm">Signed in as {email}.</p>
    </ShellMessage>
  );
}
