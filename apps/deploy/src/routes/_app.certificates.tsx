import { createFileRoute } from "@tanstack/react-router";
import { CertificateList } from "~/features/certificates/components/CertificateList";

export const Route = createFileRoute("/_app/certificates")({
  head: () => ({ meta: [{ title: "Certificates · Orbit" }] }),
  loader: async ({ context }) => {
    await context.queryClient.ensureQueryData(
      context.trpc.certificates.list.queryOptions(),
    );
  },
  component: RouteComponent,
});

function RouteComponent() {
  return (
    <main className="mx-auto flex w-full max-w-[1280px] flex-col gap-8 px-4 py-6 sm:px-8 lg:py-8">
      <CertificateList />
    </main>
  );
}
