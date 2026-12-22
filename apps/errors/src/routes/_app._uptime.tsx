import { createFileRoute, Outlet } from "@tanstack/react-router";

// The monitor, incident and status page screens. The incident forms read the monitor list.
export const Route = createFileRoute("/_app/_uptime")({
  loader: ({ context }) =>
    context.queryClient.ensureQueryData(
      context.trpc.monitors.list.queryOptions(),
    ),
  component: RouteComponent,
});

function RouteComponent() {
  return (
    <main className="mx-auto flex w-full max-w-5xl min-w-0 flex-1 flex-col gap-8 px-4 py-8 sm:px-8">
      <Outlet />
    </main>
  );
}
