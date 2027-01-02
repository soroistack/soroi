import type { CiTokensData } from "~/features/apps/components/app-detail-types";
import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { useResumeAfterReauth } from "~/features/accounts/use-resume-after-reauth";
import { CiTokenAppPicker } from "~/features/apps/components/CiTokenAppPicker";
import { TimeAgo } from "~/features/databases/components/TimeAgo";
import { ManagersOnly } from "~/features/workspaces/components/ManagersOnly";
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
        toast.success("Token apps saved.");
        setEditing(false);
        await refresh();
      },
      onError: (error) => toast.error(error.message),
    }),
  );
  useResumeAfterReauth<{ tokenId: string; appIds: string[] }>(
    trpc.apps.setCiTokenApps.mutationKey(),
    setApps.mutate,
    (input) => input.tokenId === token.id,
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
          {names.length > 0 ? names.join(", ") : "No apps"}
        </span>
        <span className="text-fg-subtle text-xs">
          Created <TimeAgo at={token.createdAt} />
          {" · "}
          {token.lastUsedAt ? (
            <>
              last used <TimeAgo at={token.lastUsedAt} />
            </>
          ) : (
            "never used"
          )}
        </span>
      </div>
      <ManagersOnly>
        <div className="flex gap-2">
          <Dialog
            open={editing}
            onOpenChange={(open) => {
              setEditing(open);
              if (open) setAppIds(token.appIds);
            }}
            trigger={
              <Button variant="secondary" size="sm">
                Apps
              </Button>
            }
            title={`Apps for "${token.name}"`}
            description="The token deploys only these apps. Changes apply to the next CI call."
            footer={
              <Button
                variant="primary"
                loading={setApps.isPending}
                disabled={appIds.length === 0}
                onClick={() => setApps.mutate({ tokenId: token.id, appIds })}
              >
                Save apps
              </Button>
            }
          >
            <CiTokenAppPicker apps={apps} value={appIds} onChange={setAppIds} />
          </Dialog>
          <ConfirmDialog
            trigger={
              <Button variant="ghost" size="sm">
                Revoke
              </Button>
            }
            title={`Revoke "${token.name}"?`}
            description="CI calls with this token stop working at once. Apps keep running."
            confirmLabel="Revoke token"
            tone="danger"
            onConfirm={async () => {
              try {
                await revoke.mutateAsync({ tokenId: token.id });
                toast.success("Token revoked.");
              } catch (error) {
                toast.error(
                  error instanceof Error ? error.message : "Revoke failed.",
                );
              }
              await refresh();
            }}
          />
        </div>
      </ManagersOnly>
    </li>
  );
}
