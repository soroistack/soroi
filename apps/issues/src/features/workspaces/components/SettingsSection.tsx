import type { ReactNode } from "react";
import { SectionHeader } from "~/ui/SectionHeader";

export function SettingsSection({
  title,
  description,
  children,
}: {
  title: string;
  description: string;
  children: ReactNode;
}) {
  return (
    <section className="flex flex-col gap-3">
      <SectionHeader title={title} description={description} />
      {children}
    </section>
  );
}
