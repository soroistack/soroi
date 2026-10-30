import { useMutation } from "@tanstack/react-query";
import { Download } from "lucide-react";
import { toast } from "sonner";
import { useTRPC } from "~/platform/trpc-client";
import { Button } from "~/ui/Button";

// Downloads the zone as a BIND zonefile.
export function ExportZoneButton({ zoneId }: { zoneId: string }) {
  const trpc = useTRPC();
  const exportZone = useMutation(
    trpc.dns.exportZonefile.mutationOptions({
      onSuccess: ({ name, zonefile }) => {
        const url = URL.createObjectURL(
          new Blob([zonefile], { type: "text/plain" }),
        );
        const link = document.createElement("a");
        link.href = url;
        link.download = `${name}.zone`;
        link.click();
        URL.revokeObjectURL(url);
      },
      onError: (error) => toast.error(error.message),
    }),
  );
  return (
    <Button
      variant="secondary"
      loading={exportZone.isPending}
      onClick={() => exportZone.mutate({ zoneId })}
    >
      <Download />
      Export zonefile
    </Button>
  );
}
