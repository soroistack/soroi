import { PageHeader } from "@soroi/ui";
import { AccountsSection } from "~/features/accounts/components/AccountsSection";
import { PagesSection } from "~/features/pages/components/PagesSection";
import { ProfilesSection } from "~/features/social/components/ProfilesSection";

export function AccountsPage() {
  return (
    <>
      <PageHeader title="Accounts" />
      <AccountsSection />
      <PagesSection />
      <ProfilesSection />
    </>
  );
}
