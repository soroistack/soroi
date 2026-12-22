import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod/v4";
import { LinkPage } from "~/features/shares/components/LinkPage";
import { notFoundOnMissing } from "~/platform/not-found-on-missing";

const search = z.object({
  folder: z.uuid().optional().catch(undefined),
  file: z.uuid().optional().catch(undefined),
});

export const Route = createFileRoute("/s/$token")({
  validateSearch: search,
  loaderDeps: ({ search }) => search,
  loader: ({ context, params, deps }) =>
    notFoundOnMissing(
      Promise.all([
        context.queryClient.ensureQueryData(
          context.trpc.shares.open.queryOptions({
            token: params.token,
            folderId: deps.folder,
          }),
        ),
        deps.file
          ? context.queryClient.ensureQueryData(
              context.trpc.shares.file.queryOptions({
                token: params.token,
                id: deps.file,
              }),
            )
          : undefined,
      ]),
    ),
  head: ({ loaderData }) => ({
    meta: [
      {
        title: `${loaderData?.[1]?.item.name ?? (loaderData?.[0].kind === "folder" ? loaderData[0].folder.folder.name : loaderData?.[0].root.name) ?? "Shared"} · Soroi Files`,
      },
      { name: "robots", content: "noindex" },
      { name: "referrer", content: "no-referrer" },
    ],
  }),
  component: LinkPage,
});
