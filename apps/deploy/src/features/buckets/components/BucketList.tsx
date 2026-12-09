import type { BucketRowView } from "~/features/buckets/bucket-types";
import { useSuspenseQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { Archive } from "lucide-react";
import {
  bucketLocationLabel,
  OBJECT_STORAGE_PRICING_URL,
} from "~/features/buckets/buckets";
import { CreateBucketDialog } from "~/features/buckets/components/CreateBucketDialog";
import { DeleteBucketButton } from "~/features/buckets/components/DeleteBucketButton";
import { Msg } from "~/features/i18n/components/Msg";
import { useT } from "~/features/i18n/use-t";
import { useTRPC } from "~/platform/trpc-client";
import { Alert } from "~/ui/Alert";
import { Badge } from "~/ui/Badge";
import { createDataTableColumns } from "~/ui/data-table-features";
import { DataTable } from "~/ui/DataTable";
import { EmptyState } from "~/ui/EmptyState";
import { GlassPanel } from "~/ui/GlassPanel";
import { PageHeader } from "~/ui/PageHeader";

const createdFormat = new Intl.DateTimeFormat("en-GB", {
  dateStyle: "medium",
  timeZone: "UTC",
});

const column = createDataTableColumns<BucketRowView>();

const columns = column.columns([
  column.accessor("name", {
    header: () => <Msg id="table.name" />,
    meta: { mono: true },
    cell: (info) => (
      <span className="inline-flex items-center gap-2">
        {info.getValue()}
        {info.row.original.exists === false ? (
          <Badge tone="danger">
            <Msg id="buckets.bucketList.missing" />
          </Badge>
        ) : null}
      </span>
    ),
  }),
  column.accessor("location", {
    header: () => <Msg id="table.location" />,
    cell: (info) => bucketLocationLabel(info.getValue()),
  }),
  column.accessor((row) => row.apps.length, {
    id: "apps",
    header: () => <Msg id="table.apps" />,
    cell: (info) => {
      const apps = info.row.original.apps;
      if (apps.length === 0)
        return (
          <span className="text-fg-subtle">
            <Msg id="buckets.bucketList.none" />
          </span>
        );
      return (
        <ul className="flex flex-col gap-0.5">
          {apps.map((app) => (
            <li key={app.id} className="flex flex-wrap items-center gap-2">
              <Link
                to="/apps/$appId"
                params={{ appId: app.id }}
                search={{ tab: "settings" }}
                className="text-fg hover:text-ion"
              >
                {app.name}
              </Link>
              <span className="text-fg-subtle font-mono text-xs">
                {app.prefix ?? <Msg id="buckets.bucketList.wholeBucket" />}
              </span>
            </li>
          ))}
        </ul>
      );
    },
  }),
  column.accessor("createdAt", {
    header: () => <Msg id="table.created" />,
    meta: { mono: true, hideOnMobile: true },
    cell: (info) => createdFormat.format(info.getValue()),
  }),
  column.display({
    id: "actions",
    header: () => (
      <span className="sr-only">
        <Msg id="buckets.bucketList.actions" />
      </span>
    ),
    meta: { align: "end" },
    cell: (info) => <DeleteBucketButton bucket={info.row.original} />,
  }),
]);

export function BucketList() {
  const t = useT();
  const trpc = useTRPC();
  const { data } = useSuspenseQuery(trpc.buckets.list.queryOptions());
  const { buckets, enabled, storageError } = data;

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title={t("buckets.bucketList.buckets")}
        description={t("buckets.bucketList.s3ObjectStorageFor")}
        meta={t("counts.buckets", { count: buckets.length })}
        actions={
          enabled && buckets.length > 0 ? <CreateBucketDialog /> : undefined
        }
      />
      <p className="text-fg-subtle -mt-3 text-sm">
        {t("buckets.bucketList.objectStorageIsBilled")}
        <a
          href={OBJECT_STORAGE_PRICING_URL}
          target="_blank"
          rel="noreferrer"
          className="text-fg-muted hover:text-fg underline underline-offset-4"
        >
          {t("buckets.bucketList.seeObjectStoragePrices")}
        </a>
      </p>
      {enabled ? null : (
        <Alert tone="info">{t("buckets.bucketList.appStorageIsNot")}</Alert>
      )}
      {storageError ? <Alert>{storageError}</Alert> : null}
      {buckets.length === 0 ? (
        <GlassPanel>
          <EmptyState
            icon={Archive}
            title={t("buckets.bucketList.noBucketsYet")}
            description={t("buckets.bucketList.createABucketThen")}
            action={enabled ? <CreateBucketDialog /> : undefined}
          />
        </GlassPanel>
      ) : (
        <DataTable
          caption={t("buckets.bucketList.buckets")}
          columns={columns}
          data={buckets}
          getRowId={(bucket) => bucket.id}
          initialSorting={[{ id: "name", desc: false }]}
        />
      )}
    </div>
  );
}
