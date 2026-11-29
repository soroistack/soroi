import type { ReactNode } from "react";
import type { Breadcrumb } from "./Breadcrumbs";
import { ArrowLeft } from "lucide-react";
import { AdminLink } from "../provider/AdminLink";
import { Breadcrumbs } from "./Breadcrumbs";

interface PageHeaderProps {
  title: ReactNode;
  breadcrumbs?: readonly Breadcrumb[];
  // A single "← Bookings" link instead of breadcrumbs.
  back?: { href: string; label: string };
  // Shown next to the title, usually a <Badge>.
  status?: ReactNode;
  description?: ReactNode;
  // Buttons at the right. Put the primary action last.
  actions?: ReactNode;
}

export function PageHeader({
  title,
  breadcrumbs,
  back,
  status,
  description,
  actions,
}: PageHeaderProps) {
  return (
    <header className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
      <div className="flex min-w-0 flex-col gap-1.5">
        {back ? (
          <AdminLink
            href={back.href}
            className="text-fg-subtle hover:text-fg flex w-fit items-center gap-1.5 text-sm transition-colors"
          >
            <ArrowLeft className="size-4" />
            {back.label}
          </AdminLink>
        ) : breadcrumbs?.length ? (
          <Breadcrumbs items={breadcrumbs} />
        ) : null}
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">
            {title}
          </h1>
          {status}
        </div>
        {description ? (
          <p className="text-fg-muted text-sm sm:text-base">{description}</p>
        ) : null}
      </div>
      {actions ? (
        <div className="flex flex-wrap items-center gap-2">{actions}</div>
      ) : null}
    </header>
  );
}
