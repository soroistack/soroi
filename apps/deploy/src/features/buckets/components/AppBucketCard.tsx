import { useState } from "react";
import { useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { toast } from "sonner";
import { bucketEnvKeys, bucketLocationLabel } from "~/features/buckets/buckets";
import { PlanConfirmDialog } from "~/features/operations/components/PlanConfirmDialog";
import { usePlannedChange } from "~/features/operations/components/use-planned-change";
import { useCanManage } from "~/features/workspaces/components/use-can-manage";
import { useTRPC } from "~/platform/trpc-client";
import { Badge } from "~/ui/Badge";
import { Button } from "~/ui/Button";
import { Card } from "~/ui/Card";
import { Combobox } from "~/ui/Combobox";
import { Field } from "~/ui/Field";
import { Switch } from "~/ui/Switch";

interface AppBucketCardProps {
  appId: string;
  appName: string;
  // The app's own env var names. They win over the bucket's.
  ownEnvKeys: readonly string[];
}

// Renders nothing for anyone but the platform owner: app buckets serve only that workspace.
export function AppBucketCard(props: AppBucketCardProps) {
  const trpc = useTRPC();
  const { data: access } = useSuspenseQuery(trpc.buckets.access.queryOptions());
  return access.allowed ? <AppBucketCardBody {...props} /> : null;
}

function EnvNames({
  keys,
  ownEnvKeys,
}: {
  keys: readonly string[];
  ownEnvKeys: readonly string[];
}) {
  const own = new Set(ownEnvKeys);
  return (
    <ul className="flex flex-wrap gap-1.5">
      {keys.map((key) => (
        <li key={key}>
          <Badge mono tone={own.has(key) ? "flare" : "neutral"}>
            {own.has(key) ? `${key} (yours)` : key}
          </Badge>
        </li>
      ))}
    </ul>
  );
}

function AppBucketCardBody({ appId, appName, ownEnvKeys }: AppBucketCardProps) {
  const trpc = useTRPC();
  const canManage = useCanManage();
  const queryClient = useQueryClient();
  const { data: view } = useSuspenseQuery(
    trpc.buckets.forApp.queryOptions({ appId }),
  );
  const [bucketId, setBucketId] = useState<string | null>(null);
  const [ownFolder, setOwnFolder] = useState(true);
  const change = usePlannedChange(trpc.buckets, {
    onExecuted: async ({ plan }) => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: trpc.buckets.pathKey() }),
        queryClient.invalidateQueries({ queryKey: trpc.apps.pathKey() }),
      ]);
      toast.success(
        plan.operation === "app.bucket_attach"
          ? `Bucket attached to ${appName}.`
          : `Bucket detached from ${appName}.`,
      );
      setBucketId(null);
    },
  });
  const hint =
    "Soroi Deploy sets these at each deploy. Your own variables with the same names win.";

  if (view.attachment) {
    const { attachment } = view;
    return (
      <Card
        title="Bucket"
        description={`Files in ${attachment.name} survive deploys and losing the server.`}
        actions={
          canManage ? (
            <Button
              variant="ghost"
              loading={change.planning}
              onClick={() =>
                void change.start({
                  operation: "app.bucket_detach",
                  input: { appId },
                })
              }
            >
              Detach
            </Button>
          ) : undefined
        }
      >
        <dl className="grid gap-3 text-sm sm:grid-cols-3">
          <div className="flex flex-col gap-0.5">
            <dt className="text-fg-subtle">Bucket</dt>
            <dd className="text-fg font-mono">{attachment.name}</dd>
          </div>
          <div className="flex flex-col gap-0.5">
            <dt className="text-fg-subtle">Location</dt>
            <dd className="text-fg">
              {bucketLocationLabel(attachment.location)}
            </dd>
          </div>
          <div className="flex flex-col gap-0.5">
            <dt className="text-fg-subtle">Folder</dt>
            <dd className="text-fg font-mono">
              {attachment.prefix ?? "Whole bucket"}
            </dd>
          </div>
        </dl>
        <div className="flex flex-col gap-2">
          <EnvNames keys={attachment.envKeys} ownEnvKeys={ownEnvKeys} />
          <p className="text-fg-subtle text-[0.8125rem]">{hint}</p>
        </div>
        <PlanConfirmDialog change={change} confirmLabel="Detach bucket" />
      </Card>
    );
  }

  if (!canManage) {
    return (
      <Card
        title="Bucket"
        description="No bucket yet. An owner or admin can attach one, so uploads survive losing the server."
      />
    );
  }

  if (!view.enabled) {
    return (
      <Card
        title="Bucket"
        description="App storage is not set up on this Soroi Deploy yet. The operator sets APP_BUCKETS_S3_ACCESS_KEY and APP_BUCKETS_S3_SECRET_KEY."
      />
    );
  }

  if (view.buckets.length === 0) {
    return (
      <Card
        title="Bucket"
        description="Keep uploads in a bucket, so they survive losing the server."
      >
        <p className="text-fg-muted text-sm">
          No buckets yet.{" "}
          <Link to="/buckets" className="text-ion hover:underline">
            Create one in Buckets
          </Link>
          , then attach it here.
        </p>
      </Card>
    );
  }

  const prefix = ownFolder ? view.ownFolderPrefix : null;
  return (
    <Card
      title="Bucket"
      description="Keep uploads in a bucket, so they survive losing the server. Many apps can share one bucket."
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Bucket">
          <Combobox
            items={view.buckets.map((bucket) => ({
              value: bucket.id,
              label: bucket.name,
              detail: bucket.location,
            }))}
            value={bucketId}
            onValueChange={setBucketId}
            placeholder="Search buckets…"
          />
        </Field>
        <div className="flex flex-col justify-end gap-1.5 pb-1">
          <Switch
            checked={ownFolder}
            onCheckedChange={setOwnFolder}
            label="Own folder in the bucket"
          />
          <p className="text-fg-subtle text-[0.8125rem]">
            {ownFolder
              ? `The app gets ${view.ownFolderPrefix} as S3_PREFIX, so it does not overwrite other apps.`
              : "The app gets the whole bucket."}
          </p>
        </div>
      </div>
      <div className="flex flex-col gap-2">
        <EnvNames keys={bucketEnvKeys(prefix)} ownEnvKeys={ownEnvKeys} />
        <p className="text-fg-subtle text-[0.8125rem]">{hint}</p>
      </div>
      <div className="flex justify-end">
        <Button
          variant="primary"
          disabled={!bucketId}
          loading={change.planning}
          onClick={() => {
            if (!bucketId) return;
            void change.start({
              operation: "app.bucket_attach",
              input: { appId, bucketId, ownFolder },
            });
          }}
        >
          Attach bucket
        </Button>
      </div>
      <PlanConfirmDialog change={change} confirmLabel="Attach bucket" />
    </Card>
  );
}
