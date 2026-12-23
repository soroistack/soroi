import { useSuspenseQuery } from "@tanstack/react-query";
import { getRouteApi } from "@tanstack/react-router";
import { DocView } from "~/features/documents/components/DocView";
import { Paper } from "~/features/documents/components/Paper";
import { documentTitle } from "~/features/documents/document-cache";
import { Logo } from "~/features/shell/components/Logo";
import { useTRPC } from "~/platform/trpc-client";

const route = getRouteApi("/s/$shareId");

const dateFormat = new Intl.DateTimeFormat("en-GB", {
  dateStyle: "long",
  timeZone: "UTC",
});

// The public view shows one long sheet of paper. Print still breaks it into pages.
export function SharedDocument() {
  const { shareId } = route.useParams();
  const trpc = useTRPC();
  const { data } = useSuspenseQuery(
    trpc.documents.shared.queryOptions({ shareId }),
  );
  return (
    <div className="paper-canvas flex min-h-dvh flex-col">
      <div className="text-fg-subtle text-caption mx-auto flex w-full max-w-4xl items-center justify-between gap-4 px-4 pt-5 print:hidden">
        <a
          href="https://soroi.dev"
          className="hover:text-fg flex items-center gap-2"
        >
          <Logo className="size-5" />
          Soroi Docs
        </a>
        <span>Updated {dateFormat.format(data.updatedAt)}</span>
      </div>
      <h1 className="sr-only">{documentTitle(data.title)}</h1>
      <Paper pageSize={data.pageSize} pages={0}>
        <DocView
          doc={data.body}
          imageSrc={(src) =>
            src.startsWith("/files/") ? `${src}?s=${shareId}` : src
          }
        />
      </Paper>
    </div>
  );
}
