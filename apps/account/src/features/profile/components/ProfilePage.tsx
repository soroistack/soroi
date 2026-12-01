import { getRouteApi } from "@tanstack/react-router";
import { DeleteAccountRow } from "~/features/profile/components/DeleteAccountRow";
import { EmailRow } from "~/features/profile/components/EmailRow";
import { GoogleRow } from "~/features/profile/components/GoogleRow";
import { NameRow } from "~/features/profile/components/NameRow";
import { PasswordRow } from "~/features/profile/components/PasswordRow";
import { authMessage } from "~/ui/auth-message";
import { formatDate } from "~/ui/format-date";
import { FormError } from "~/ui/FormError";
import { Page } from "~/ui/Page";
import { PageHeader } from "~/ui/PageHeader";
import { Section } from "~/ui/Section";
import { SettingRow } from "~/ui/SettingRow";

const route = getRouteApi("/_app/profile/");

export function ProfilePage() {
  const profile = route.useLoaderData();
  const { error } = route.useSearch();
  const google =
    profile.accounts.find((account) => account.provider === "google") ?? null;
  return (
    <Page>
      <PageHeader
        title="Profile"
        description="Your name and e-mail show to the people in your workspaces."
      />
      {error ? (
        <div className="rounded-panel border-danger/30 bg-danger/5 border px-4 py-3">
          <FormError message={authMessage(error, profile.hasPassword)} />
        </div>
      ) : null}
      <Section title="Your details">
        <NameRow name={profile.user.name} />
        <EmailRow
          email={profile.user.email}
          hasPassword={profile.hasPassword}
          canChange={profile.emailEnabled}
        />
        <SettingRow
          label="Member since"
          value={formatDate(profile.user.createdAt)}
        />
      </Section>
      <Section
        title="Sign-in methods"
        description="The ways you can sign in to every Soroi app."
      >
        <PasswordRow hasPassword={profile.hasPassword} />
        {profile.googleEnabled || google ? (
          <GoogleRow account={google} hasPassword={profile.hasPassword} />
        ) : null}
      </Section>
      <Section title="Delete account" tone="danger">
        <DeleteAccountRow
          email={profile.user.email}
          hasPassword={profile.hasPassword}
        />
      </Section>
    </Page>
  );
}
