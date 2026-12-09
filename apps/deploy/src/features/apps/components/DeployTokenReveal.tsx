import { useT } from "~/features/i18n/use-t";
import { Alert } from "~/ui/Alert";
import { CopyButton } from "~/ui/CopyButton";

// A new deploy token, shown this one time.
export function DeployTokenReveal({
  token,
  secretName = "SOROI_DEPLOY_TOKEN",
}: {
  token: string;
  secretName?: string;
}) {
  const t = useT();
  return (
    <div className="flex flex-col gap-2">
      <Alert tone="info">
        {t("apps.deployTokenReveal.copyItNowAnd", { secretName })}
      </Alert>
      <div className="bg-canvas/60 border-line rounded-control flex items-center gap-2 border px-3 py-2">
        <code className="text-fg min-w-0 flex-1 font-mono text-xs break-all">
          {token}
        </code>
        <CopyButton
          value={token}
          label={t("apps.deployTokenReveal.deployToken")}
        />
      </div>
    </div>
  );
}
