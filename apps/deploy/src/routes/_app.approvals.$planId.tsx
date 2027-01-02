import { createFileRoute, notFound } from "@tanstack/react-router";
import { TRPCClientError } from "@trpc/client";
import { approvalSearch } from "~/features/approvals/approvals";
import { ApprovalDetail } from "~/features/approvals/components/ApprovalDetail";

export const Route = createFileRoute("/_app/approvals/$planId")({
  head: () => ({ meta: [{ title: "Approval · Soroi Deploy" }] }),
  validateSearch: approvalSearch,
  loader: async ({ context, params }) => {
    const plan = context.queryClient
      .fetchQuery(
        context.trpc.operations.get.queryOptions(params, { staleTime: 0 }),
      )
      .catch((error: unknown) => {
        // A plan of another workspace, or a malformed ID, is a 404 page.
        const code =
          error instanceof TRPCClientError
            ? (error.data as { code?: string } | undefined)?.code
            : undefined;
        throw code === "NOT_FOUND" || code === "BAD_REQUEST"
          ? notFound()
          : error;
      });
    await Promise.all([
      plan,
      context.queryClient.ensureQueryData(
        context.trpc.mcp.agentNames.queryOptions(),
      ),
    ]);
  },
  component: RouteComponent,
});

function RouteComponent() {
  const { planId } = Route.useParams();
  return (
    <main className="mx-auto flex w-full max-w-3xl flex-col px-4 py-10 sm:px-8">
      <ApprovalDetail planId={planId} />
    </main>
  );
}
