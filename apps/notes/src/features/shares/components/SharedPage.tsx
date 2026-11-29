import { useSuspenseQuery } from "@tanstack/react-query";
import { getRouteApi, Link } from "@tanstack/react-router";
import { DocView } from "~/features/pages/components/DocView";
import { pageTitle } from "~/features/pages/page-cache";
import { Logo } from "~/features/shell/components/Logo";
import { useTRPC } from "~/platform/trpc-client";
import { Sheet } from "~/ui/Sheet";

const route = getRouteApi("/s/$shareId");

const dateFormat = new Intl.DateTimeFormat("en-GB", {
  dateStyle: "long",
  timeZone: "UTC",
});

export function SharedPage() {
  const { shareId } = route.useParams();
  const trpc = useTRPC();
  const { data } = useSuspenseQuery(
    trpc.pages.shared.queryOptions({ shareId }),
  );
  return (
    <div className="mx-auto flex w-full max-w-5xl flex-col gap-4 px-3 py-6 sm:px-10 sm:py-10">
      <div className="text-fg-subtle text-caption flex items-center justify-between gap-4 px-1">
        <a
          href="https://soroi.dev"
          className="hover:text-fg flex items-center gap-2"
        >
          <Logo className="size-5" />
          Soroi Notes
        </a>
        <span>Updated {dateFormat.format(data.updatedAt)}</span>
      </div>
      <Sheet className="flex flex-col gap-7 px-5 py-8 sm:px-16 sm:py-14">
        <h1 className="font-display pr-8 text-3xl leading-tight font-medium tracking-tight sm:text-4xl">
          {pageTitle(data.title)}
        </h1>
        <DocView
          doc={data.doc}
          imageSrc={(src) =>
            src.startsWith("/files/") ? `${src}?s=${shareId}` : src
          }
          renderPageLink={(id) => {
            const target = data.links.find((row) => row.id === id);
            return target?.shareId ? (
              <Link
                to="/s/$shareId"
                params={{ shareId: target.shareId }}
                className="page-link"
              >
                {pageTitle(target.title)}
              </Link>
            ) : (
              <span className="page-link" data-missing="">
                Private page
              </span>
            );
          }}
        />
      </Sheet>
    </div>
  );
}
