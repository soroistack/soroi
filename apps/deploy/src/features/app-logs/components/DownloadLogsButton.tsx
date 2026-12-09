import type { LogFilters } from "~/features/app-logs/app-logs";
import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Download } from "lucide-react";
import { toast } from "sonner";
import { useT } from "~/features/i18n/use-t";
import { useTRPC } from "~/platform/trpc-client";
import { Button } from "~/ui/Button";

interface DownloadLogsButtonProps {
  appId: string;
  filters: LogFilters;
}

// Saves the matching lines as a text file. The newest 20,000 lines at most.
export function DownloadLogsButton({
  appId,
  filters,
}: DownloadLogsButtonProps) {
  const t = useT();
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const [busy, setBusy] = useState(false);

  async function download() {
    setBusy(true);
    try {
      const file = await queryClient.fetchQuery({
        ...trpc.appLogs.export.queryOptions({ appId, ...filters }),
        staleTime: 0,
      });
      const url = URL.createObjectURL(
        new Blob([file.text], { type: "text/plain;charset=utf-8" }),
      );
      const link = document.createElement("a");
      link.href = url;
      link.download = file.fileName;
      link.click();
      URL.revokeObjectURL(url);
      if (file.cut) toast(t("appLogs.download.cut", { count: file.lines }));
    } catch (error) {
      toast.error(
        error instanceof Error
          ? error.message
          : t("appLogs.download.couldNotSaveThe"),
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <Button size="sm" loading={busy} onClick={() => void download()}>
      <Download aria-hidden />
      {t("appLogs.downloadLogsButton.download")}
    </Button>
  );
}
