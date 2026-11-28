import { createFileRoute } from "@tanstack/react-router";
import { RotationPage } from "~/features/rotation/components/RotationPage";

export const Route = createFileRoute("/_app/rotate")({
  loader: ({ context }) =>
    context.queryClient.ensureQueryData(
      context.trpc.rotation.queue.queryOptions(),
    ),
  head: () => ({ meta: [{ title: "Rotation · Soroi Secrets" }] }),
  component: RotationPage,
});
