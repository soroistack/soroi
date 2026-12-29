import { PageHeader } from "@soroi/ui";
import { BriefForm } from "~/features/social/components/BriefForm";
import { DailyForm } from "~/features/social/components/DailyForm";
import { ProfilesSection } from "~/features/social/components/ProfilesSection";

export function SettingsPage() {
  return (
    <div className="mx-auto flex w-full max-w-5xl flex-col gap-10 px-4 py-6 sm:px-10 sm:py-10">
      <PageHeader title="Settings" />
      <ProfilesSection />
      <BriefForm />
      <DailyForm />
    </div>
  );
}
