import type { PublicApi } from "~/features/publishing/public-doc";
import type { ReferenceBase } from "~/features/reference/reference-base";
import { Toaster } from "@soroi/ui";
import { outlineOf, withSlugs } from "~/features/api-doc/outline";
import { ReferenceFrame } from "~/features/reference/components/ReferenceFrame";
import { targetOf } from "~/features/reference/site-address";
import { SiteArticle } from "~/site-page/SiteArticle";
import { useAddress } from "~/site-page/use-address";

export function SitePage({ api }: { api: PublicApi }) {
  const current = useAddress();
  const outline = outlineOf(api);
  const base: ReferenceBase = { kind: "site", current };
  return (
    <div className="flex min-h-dvh flex-col">
      <header className="bg-canvas sticky top-0 z-30">
        <div className="mx-auto flex h-14 max-w-screen-2xl items-center px-4 lg:px-7">
          <a
            href="#/"
            className="font-display min-w-0 truncate text-base font-medium tracking-tight"
          >
            {outline.name}
          </a>
        </div>
      </header>
      <div className="flex-1">
        <ReferenceFrame base={base} outline={outline}>
          <SiteArticle
            base={base}
            outline={outline}
            target={targetOf(current)}
            endpoints={withSlugs(api.endpoints)}
            flows={api.flows}
          />
        </ReferenceFrame>
      </div>
      <footer className="mx-auto w-full max-w-screen-2xl px-4 pb-8 sm:px-8 lg:pl-84">
        <a
          href="https://apis.soroi.dev"
          className="text-fg-subtle hover:text-fg text-caption inline-flex min-h-11 items-center transition-colors duration-150"
        >
          Made with Soroi APIs
        </a>
      </footer>
      <Toaster />
    </div>
  );
}
