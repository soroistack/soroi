import type { ReactNode } from "react";
import { PageHeader } from "@soroi/ui";

export function Page({
  title,
  description,
  actions,
  children,
}: {
  title: ReactNode;
  description?: ReactNode;
  actions?: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className="mx-auto flex max-w-4xl flex-col gap-6 px-4 py-8 sm:px-6">
      <PageHeader title={title} description={description} actions={actions} />
      {children}
    </div>
  );
}
