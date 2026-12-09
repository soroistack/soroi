import type { CiTokensData } from "~/features/apps/components/app-detail-types";
import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { CiTokenAppPicker } from "~/features/apps/components/CiTokenAppPicker";
import { TimeAgo } from "~/features/databases/components/TimeAgo";
import { useFormat, useT } from "~/features/i18n/use-t";
import { useTRPC } from "~/platform/trpc-client";
import { Button } from "~/ui/Button";
import { ConfirmDialog } from "~/ui/ConfirmDialog";
import { Dialog } from "~/ui/Dialog";

export function CiTokenRow({
  token,
  apps,
}: {
  token: CiTokensData["tokens"][number];
  apps: CiTokensData["apps"];
}) {
  const t = useT();
  const format = useFormat();
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const [editing, setEditing] = useState(false);
  const [appIds, setAppIds] = useState(token.appIds);
  const refresh = () =>
    queryClient.invalidateQueries({
      queryKey: trpc.apps.ciTokens.queryKey(),
    });
  const setApps = useMutation(
    trpc.apps.setCiTokenApps.mutationOptions({
      onSuccess: async () => {
        toast.success(t("apps.ciTokenRow.tokenAppsSaved"));
        setEditing(false);
        await refresh();
      },
      onError: (error) => toast.error(error.message),
    }),
  );
  const revoke = useMutation(trpc.apps.revokeCiToken.mutationOptions());
  const names = apps
    .filter((app) => token.appIds.includes(app.id))
    .map((app) => app.slug);

  return (
    <li className="flex flex-wrap items-start justify-between gap-3 py-3">
      <div className="flex min-w-0 flex-col gap-1">
        <span className="text-fg font-medium">{token.name}</span>
        <span className="text-fg-muted text-sm">
          {names.length > 0 ? format.list(names) : t("apps.ciTokenRow.noApps")}
        </span>
        <span className="text-fg-subtle text-xs">
          {t("apps.ciTokenRow.created")}
          <TimeAgo at={token.createdAt} />
          {" · "}
          {token.lastUsedAt ? (
            <>
              {t("apps.ciTokenRow.lastUsed")}
              <TimeAgo at={token.lastUsedAt} />
            </>
          ) : (
            "never used"
          )}
        </span>
      </div>
      <div className="flex gap-2">
        <Dialog
          open={editing}
          onOpenChange={(open) => {
            setEditing(open);
            if (open) setAppIds(token.appIds);
          }}
          trigger={
            <Button variant="secondary" size="sm">
              {t("apps.ciTokenRow.apps")}
            </Button>
          }
          title={t("apps.ciTokenRow.appsFor", { name: token.name })}
          description={t("apps.ciTokenRow.theTokenDeploysOnly")}
          footer={
            <Button
              variant="primary"
              loading={setApps.isPending}
              disabled={appIds.length === 0}
              onClick={() => setApps.mutate({ tokenId: token.id, appIds })}
            >
              {t("apps.ciTokenRow.saveApps")}
            </Button>
          }
        >
          <CiTokenAppPicker apps={apps} value={appIds} onChange={setAppIds} />
        </Dialog>
        <ConfirmDialog
          trigger={
            <Button variant="ghost" size="sm">
              {t("apps.ciTokenRow.revoke")}
            </Button>
          }
          title={t("apps.ciTokenRow.revokeTitle", { name: token.name })}
          description={t("apps.ciTokenRow.ciCallsWithThis")}
          confirmLabel={t("apps.ciTokenRow.revokeToken")}
          tone="danger"
          onConfirm={async () => {
            try {
              await revoke.mutateAsync({ tokenId: token.id });
              toast.success(t("apps.ciTokenRow.tokenRevoked"));
            } catch (error) {
              toast.error(
                error instanceof Error
                  ? error.message
                  : t("apps.ciTokenRow.revokeFailed"),
              );
            }
            await refresh();
          }}
        />
      </div>
    </li>
  );
}
