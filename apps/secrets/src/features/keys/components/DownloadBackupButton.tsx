import { useState } from "react";
import { Button } from "@soroi/ui";
import { HardDriveDownload } from "lucide-react";
import { toast } from "sonner";
import { backupFile } from "~/features/keys/backup-file";
import { trpcClient } from "~/platform/trpc-client";
import { downloadText } from "~/ui/download-text";

export function DownloadBackupButton() {
  const [busy, setBusy] = useState(false);
  return (
    <Button
      variant="secondary"
      loading={busy}
      title="An encrypted copy of your vaults. Your master password and secret key open it without Soroi."
      onClick={async () => {
        setBusy(true);
        try {
          const [account, pull] = await Promise.all([
            trpcClient.e2e.account.get.query(),
            trpcClient.e2e.sync.pull.query({}),
          ]);
          if (!account) throw new Error("Set up your vault first.");
          const day = new Date().toISOString().slice(0, 10);
          downloadText(
            `secrets-backup-${day}.json`,
            JSON.stringify(backupFile(account, pull.vaults), null, 2),
            "application/json",
          );
        } catch (error) {
          toast.error(
            error instanceof Error ? error.message : "The backup failed.",
          );
        } finally {
          setBusy(false);
        }
      }}
    >
      <HardDriveDownload />
      Backup
    </Button>
  );
}
