import { createFileRoute } from "@tanstack/react-router";
import { DevicesPage } from "~/features/devices/components/DevicesPage";

export const Route = createFileRoute("/_app/devices")({
  loader: ({ context }) =>
    context.queryClient.ensureQueryData(
      context.trpc.e2e.devices.list.queryOptions(),
    ),
  head: () => ({ meta: [{ title: "Devices · Soroi Secrets" }] }),
  component: DevicesPage,
});
