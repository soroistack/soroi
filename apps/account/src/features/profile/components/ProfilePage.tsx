import { getRouteApi } from "@tanstack/react-router";
import { PinnedAppsRow } from "~/features/pinned-apps/components/PinnedAppsRow";
import { DeleteAccountRow } from "~/features/profile/components/DeleteAccountRow";
import { EmailsSection } from "~/features/profile/components/EmailsSection";
import { NameRow } from "~/features/profile/components/NameRow";
import { TimeFormatRow } from "~/features/profile/components/TimeFormatRow";
import { formatDate } from "~/ui/format-date";
import { Page } from "~/ui/Page";
import { PageHeader } from "~/ui/PageHeader";
import { Section } from "~/ui/Section";
import { SettingRow } from "~/ui/SettingRow";

const route = getRouteApi("/_app/profile/");

export function ProfilePage() {
  const profile = route.useLoaderData();
  const { error } = route.useSearch();
  return (
    <Page>
      <PageHeader
        title="Profile"
        description="Your name and e-mail show to the people in your workspaces. You can set another name and e-mail per workspace on the Workspace page."
      />
      <Section title="Your details">
        <NameRow name={profile.user.name} />
        <SettingRow
          label="Member since"
          value={formatDate(profile.user.createdAt)}
        />
      </Section>
      <EmailsSection
        emails={profile.emails}
        shownIn={profile.shownIn}
        hasPassword={profile.hasPassword}
        canAdd={profile.emailEnabled}
        linkError={error}
      />
      <Section title="Preferences">
        <TimeFormatRow timeFormat={profile.timeFormat} />
        <PinnedAppsRow />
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
