import { useState } from "react";
import { useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { toast } from "sonner";
import { bucketEnvKeys, bucketLocationLabel } from "~/features/buckets/buckets";
import { useT } from "~/features/i18n/use-t";
import { PlanConfirmDialog } from "~/features/operations/components/PlanConfirmDialog";
import { usePlannedChange } from "~/features/operations/components/use-planned-change";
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
  const t = useT();
  const trpc = useTRPC();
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
          ? t("buckets.appBucketCard.attached", { app: appName })
          : t("buckets.appBucketCard.detached", { app: appName }),
      );
      setBucketId(null);
    },
  });
  const hint = t("buckets.appBucketCard.soroiDeploySetsThese");

  if (view.attachment) {
    const { attachment } = view;
    return (
      <Card
        title={t("buckets.appBucketCard.bucket")}
        description={t("buckets.appBucketCard.filesSurvive", {
          bucket: attachment.name,
        })}
        actions={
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
            {t("buckets.appBucketCard.detach")}
          </Button>
        }
      >
        <dl className="grid gap-3 text-sm sm:grid-cols-3">
          <div className="flex flex-col gap-0.5">
            <dt className="text-fg-subtle">
              {t("buckets.appBucketCard.bucket")}
            </dt>
            <dd className="text-fg font-mono">{attachment.name}</dd>
          </div>
          <div className="flex flex-col gap-0.5">
            <dt className="text-fg-subtle">
              {t("buckets.appBucketCard.location")}
            </dt>
            <dd className="text-fg">
              {bucketLocationLabel(attachment.location)}
            </dd>
          </div>
          <div className="flex flex-col gap-0.5">
            <dt className="text-fg-subtle">
              {t("buckets.appBucketCard.folder")}
            </dt>
            <dd className="text-fg font-mono">
              {attachment.prefix ?? t("buckets.appBucketCard.wholeBucket")}
            </dd>
          </div>
        </dl>
        <div className="flex flex-col gap-2">
          <EnvNames keys={attachment.envKeys} ownEnvKeys={ownEnvKeys} />
          <p className="text-fg-subtle text-[0.8125rem]">{hint}</p>
        </div>
        <PlanConfirmDialog
          change={change}
          confirmLabel={t("buckets.appBucketCard.detachBucket")}
        />
      </Card>
    );
  }

  if (!view.enabled) {
    return (
      <Card
        title={t("buckets.appBucketCard.bucket")}
        description={t("buckets.appBucketCard.appStorageIsNot")}
      />
    );
  }

  if (view.buckets.length === 0) {
    return (
      <Card
        title={t("buckets.appBucketCard.bucket")}
        description={t("buckets.appBucketCard.keepUploadsInA")}
      >
        <p className="text-fg-muted text-sm">
          {t("buckets.appBucketCard.noBucketsYet")}
          <Link to="/buckets" className="text-ion hover:underline">
            {t("buckets.appBucketCard.createOneInBuckets")}
          </Link>
          {t("buckets.appBucketCard.thenAttachItHere")}
        </p>
      </Card>
    );
  }

  const prefix = ownFolder ? view.ownFolderPrefix : null;
  return (
    <Card
      title={t("buckets.appBucketCard.bucket")}
      description={t("buckets.appBucketCard.keepUploadsInA2")}
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label={t("buckets.appBucketCard.bucket")}>
          <Combobox
            items={view.buckets.map((bucket) => ({
              value: bucket.id,
              label: bucket.name,
              detail: bucket.location,
            }))}
            value={bucketId}
            onValueChange={setBucketId}
            placeholder={t("buckets.appBucketCard.searchBuckets")}
          />
        </Field>
        <div className="flex flex-col justify-end gap-1.5 pb-1">
          <Switch
            checked={ownFolder}
            onCheckedChange={setOwnFolder}
            label={t("buckets.appBucketCard.ownFolderInThe")}
          />
          <p className="text-fg-subtle text-[0.8125rem]">
            {ownFolder
              ? t("buckets.appBucketCard.ownFolder", {
                  prefix: view.ownFolderPrefix,
                })
              : t("buckets.appBucketCard.theAppGetsThe")}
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
          {t("buckets.appBucketCard.attachBucket")}
        </Button>
      </div>
      <PlanConfirmDialog
        change={change}
        confirmLabel={t("buckets.appBucketCard.attachBucket")}
      />
    </Card>
  );
}
