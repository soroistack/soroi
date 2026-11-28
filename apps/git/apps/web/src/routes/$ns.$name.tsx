import {
  createFileRoute,
  Outlet,
  useMatches,
  useLocation,
} from "@tanstack/react-router";
import { RepoLayout } from "~/features/browse/components/RepoLayout";
import { sectionOf } from "~/features/browse/repo-section";
import { useRepoHeader } from "~/features/browse/use-repo-header";
import { orNotFound } from "~/platform/not-found";

// Every repo page: the header and tabs, then the page. A repo the visitor cannot read is a 404.
export const Route = createFileRoute("/$ns/$name")({
  loader: async ({ context, params }) => {
    const repo = await orNotFound(
      context.queryClient.ensureQueryData(
        context.trpc.browse.repo.queryOptions({
          ns: params.ns,
          name: params.name,
        }),
      ),
    );
    return { description: repo.description };
  },
  head: ({ params, match, loaderData }) => {
    const title = `${params.ns}/${params.name} · ${match.context.instanceName}`;
    const description = loaderData?.description;
    return {
      meta: [
        { title },
        { property: "og:title", content: title },
        ...(description
          ? [
              { name: "description", content: description },
              { property: "og:description", content: description },
            ]
          : []),
      ],
    };
  },
  component: RouteComponent,
});

function RouteComponent() {
  const { ns, name } = Route.useParams();
  const repo = useRepoHeader(ns, name);
  const pathname = useLocation({ select: (l) => l.pathname });
  // The page's own loader names the ref it shows, so the Files and Commits tabs stay on it.
  const refName = useMatches({
    select: (matches) => {
      const data: unknown = matches.at(-1)?.loaderData;
      return data &&
        typeof data === "object" &&
        "ref" in data &&
        typeof data.ref === "string"
        ? data.ref
        : "";
    },
  });
  return (
    <RepoLayout repo={repo} section={sectionOf(pathname)} refName={refName}>
      <Outlet />
    </RepoLayout>
  );
}
