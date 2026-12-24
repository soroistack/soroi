import type { AuthError } from "@soroi/auth/errors";
import { AddEmail } from "~/features/profile/components/AddEmail";
import { EmailRow } from "~/features/profile/components/EmailRow";
import { linkMessage } from "~/features/profile/email-messages";
import { Badge } from "~/ui/Badge";
import { FormError } from "~/ui/FormError";
import { Section } from "~/ui/Section";
import { SettingRow } from "~/ui/SettingRow";

export function EmailsSection({
  emails,
  shownIn,
  hasPassword,
  canAdd,
  linkError,
}: {
  emails: { main: string; extra: string[]; pending: string | null };
  shownIn: { workspace: string; email: string }[];
  hasPassword: boolean;
  canAdd: boolean;
  linkError?: AuthError;
}) {
  const own = [emails.main, ...emails.extra];
  return (
    <div className="flex flex-col gap-3">
      <Section
        title="E-mail addresses"
        description="Sign in with any of them and see the workspaces of all of them. Keep a main e-mail that stays yours when you change jobs."
      >
        {linkError ? (
          <div className="px-4 py-4 sm:px-5">
            <FormError message={linkMessage(linkError)} />
          </div>
        ) : null}
        {own.map((email) => (
          <EmailRow
            key={email}
            email={email}
            isMain={email === emails.main}
            workspaces={shownIn
              .filter((row) => row.email === email)
              .map((row) => row.workspace)}
            hasPassword={hasPassword}
          />
        ))}
        {emails.pending ? (
          <SettingRow
            label={
              <span className="flex flex-wrap items-center gap-2">
                <span className="min-w-0 break-all">{emails.pending}</span>
                <Badge>Not confirmed</Badge>
              </span>
            }
            value="We sent a link to it. Open it in this browser within 24 hours. The e-mail does nothing until then."
          />
        ) : null}
      </Section>
      <AddEmail own={own} hasPassword={hasPassword} canAdd={canAdd} />
    </div>
  );
}
