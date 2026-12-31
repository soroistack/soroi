import { appLogos } from "@soroi/suite";
import { appUrl } from "@soroi/suite/urls";
import { Link, Outlet } from "@tanstack/react-router";
import { useSite } from "~/features/publishing/components/use-site";
import { ReferenceFrame } from "~/features/reference/components/ReferenceFrame";
import { SOROI_DOMAIN } from "~/platform/suite-domain";

// The public page has no app header: it belongs to the API, not to Soroi.
export function PublicLayout() {
  const { slug, preview, outline } = useSite();
  return (
    <div className="flex min-h-dvh flex-col">
      <header className="bg-canvas sticky top-0 z-30">
        <div className="mx-auto flex h-14 max-w-screen-2xl items-center justify-between gap-4 px-4 lg:px-7">
          <Link
            to="/$slug"
            params={{ slug }}
            className="font-display min-w-0 truncate text-base font-medium tracking-tight"
          >
            {outline.name}
          </Link>
          {preview ? (
            <span className="text-accent text-caption shrink-0 font-medium">
              Preview, only for your workspace
            </span>
          ) : null}
        </div>
      </header>
      <div className="flex-1">
        <ReferenceFrame base={{ kind: "public", slug }} outline={outline}>
          <Outlet />
        </ReferenceFrame>
      </div>
      <footer className="mx-auto w-full max-w-screen-2xl px-4 pb-8 sm:px-8 lg:pl-84">
        <a
          href={appUrl("apis", SOROI_DOMAIN)}
          className="text-fg-subtle hover:text-fg text-caption inline-flex min-h-11 items-center gap-2 transition-colors duration-150"
        >
          <img src={appLogos.apis} alt="" className="size-4 rounded" />
          Made with Soroi APIs
        </a>
      </footer>
    </div>
  );
}
