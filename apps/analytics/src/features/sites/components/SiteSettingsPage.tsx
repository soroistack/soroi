import { useSuspenseQuery } from "@tanstack/react-query";
import { DeleteSiteSection } from "~/features/sites/components/DeleteSiteSection";
import { SiteDetailsSection } from "~/features/sites/components/SiteDetailsSection";
import { SnippetSection } from "~/features/sites/components/SnippetSection";
import { useTRPC } from "~/platform/trpc-client";
import { Icon } from "~/ui/Icon";
import { Link } from "~/ui/Link";

export function SiteSettingsPage({ siteId }: { siteId: string }) {
  const trpc = useTRPC();
  const { data: site } = useSuspenseQuery(
    trpc.sites.get.queryOptions({ siteId }),
  );
  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-6">
      <Link
        href={`/sites/${site.id}`}
        className="text-fg-muted hover:text-fg inline-flex w-fit items-center gap-1.5 text-sm"
      >
        <Icon name="back" className="size-3.5" />
        {site.name}
      </Link>
      <h1 className="font-display text-title font-medium tracking-tight">
        Settings
      </h1>
      <SnippetSection
        siteId={site.id}
        baseUrl={site.baseUrl}
        domain={site.domain}
      />
      <SiteDetailsSection site={site} />
      <DeleteSiteSection siteId={site.id} name={site.name} />
    </div>
  );
}
