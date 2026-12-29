import { PageHeader } from "@soroi/ui";
import { BrandsSection } from "~/features/social/components/BrandsSection";
import { DailyForm } from "~/features/social/components/DailyForm";

export function SettingsPage() {
  return (
    <div className="mx-auto flex w-full max-w-5xl flex-col gap-10 px-4 py-6 sm:px-10 sm:py-10">
      <PageHeader title="Settings" />
      <BrandsSection />
      <DailyForm />
    </div>
  );
}
