import { Button, PageHeader } from "@soroi/ui";
import {
  useMutation,
  useQueryClient,
  useSuspenseQuery,
} from "@tanstack/react-query";
import { Globe, Laptop, Smartphone } from "lucide-react";
import { toast } from "sonner";
import { useTRPC } from "~/platform/trpc-client";
import { formatRelative } from "~/ui/format-relative";

const PLATFORMS = {
  linux: { label: "Linux", Icon: Laptop },
  macos: { label: "macOS", Icon: Laptop },
  windows: { label: "Windows", Icon: Laptop },
  ios: { label: "iPhone", Icon: Smartphone },
  android: { label: "Android", Icon: Smartphone },
  web: { label: "Browser", Icon: Globe },
};

export function DevicesPage() {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const {
    data: { devices, now },
  } = useSuspenseQuery(
    trpc.e2e.devices.list.queryOptions(),
  );
  const remove = useMutation(
    trpc.e2e.devices.revoke.mutationOptions({
      onSuccess: async () => {
        toast.success("Device removed");
        await queryClient.invalidateQueries({
          queryKey: trpc.e2e.devices.list.queryKey(),
        });
      },
      onError: (error) => toast.error(error.message),
    }),
  );

  return (
    <main className="mx-auto flex w-full max-w-5xl flex-col gap-6 px-4 py-8 sm:px-8">
      <PageHeader
        title="Devices"
        description="The desktop and phone apps that sync your vaults. Removing one ends its sign-in. What it already synced stays on it, encrypted."
      />
      {devices.length === 0 ? (
        <p className="bg-surface rounded-panel text-fg-muted px-4 py-6 text-sm">
          No apps yet. Sign in from the Soroi Secrets desktop or phone app to
          add one.
        </p>
      ) : (
        <ul className="bg-surface rounded-panel flex flex-col p-2">
          {devices.map((device) => {
            const { label, Icon } = PLATFORMS[device.platform];
            return (
              <li
                key={device.deviceId}
                className="flex items-center gap-3 px-2 py-2.5"
              >
                <span className="rounded-control bg-accent/10 text-accent grid size-8 shrink-0 place-items-center">
                  <Icon className="size-4" />
                </span>
                <div className="flex min-w-0 flex-1 flex-col">
                  <span className="truncate font-medium">{device.name}</span>
                  <span className="text-fg-muted text-caption">
                    {label} · last sync {formatRelative(device.lastSeenAt, now)}
                  </span>
                </div>
                <Button
                  size="sm"
                  variant="ghost"
                  disabled={remove.isPending}
                  onClick={() => remove.mutate({ deviceId: device.deviceId })}
                >
                  Remove
                </Button>
              </li>
            );
          })}
        </ul>
      )}
    </main>
  );
}
