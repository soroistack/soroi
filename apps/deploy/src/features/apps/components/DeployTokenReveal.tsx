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
  return (
    <div className="flex flex-col gap-2">
      <Alert tone="info">
        Copy it now and store it as the CI secret {secretName}. Soroi Deploy
        keeps only a hash and cannot show it again.
      </Alert>
      <div className="bg-canvas/60 border-line rounded-control flex items-center gap-2 border px-3 py-2">
        <code className="text-fg min-w-0 flex-1 font-mono text-xs break-all">
          {token}
        </code>
        <CopyButton value={token} label="deploy token" />
      </div>
    </div>
  );
}
