import type { BucketRowView } from "~/features/buckets/bucket-types";
import { useState } from "react";
import { ListFilter, matchesText } from "@soroi/ui";
import { useSuspenseQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { Archive } from "lucide-react";
import {
  bucketLocationLabel,
  OBJECT_STORAGE_PRICING_URL,
} from "~/features/buckets/buckets";
import { CreateBucketDialog } from "~/features/buckets/components/CreateBucketDialog";
import { DeleteBucketButton } from "~/features/buckets/components/DeleteBucketButton";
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
    header: "Name",
    meta: { mono: true },
    cell: (info) => (
      <span className="inline-flex items-center gap-2">
        {info.getValue()}
        {info.row.original.exists === false ? (
          <Badge tone="danger">missing</Badge>
        ) : null}
      </span>
    ),
  }),
  column.accessor("location", {
    header: "Location",
    cell: (info) => bucketLocationLabel(info.getValue()),
  }),
  column.accessor((row) => row.apps.length, {
    id: "apps",
    header: "Apps",
    cell: (info) => {
      const apps = info.row.original.apps;
      if (apps.length === 0)
        return <span className="text-fg-subtle">None</span>;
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
                {app.prefix ?? "whole bucket"}
              </span>
            </li>
          ))}
        </ul>
      );
    },
  }),
  column.accessor("createdAt", {
    header: "Created",
    meta: { mono: true, hideOnMobile: true },
    cell: (info) => createdFormat.format(info.getValue()),
  }),
  column.display({
    id: "actions",
    header: () => <span className="sr-only">Actions</span>,
    meta: { align: "end" },
    cell: (info) => <DeleteBucketButton bucket={info.row.original} />,
  }),
]);

export function BucketList() {
  const trpc = useTRPC();
  const { data } = useSuspenseQuery(trpc.buckets.list.queryOptions());
  const { buckets, enabled, storageError } = data;
  const [query, setQuery] = useState("");
  const shown = buckets.filter((bucket) =>
    matchesText(query, bucket.name, bucket.location),
  );

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Buckets"
        description="S3 object storage for files your apps keep: uploads, images, exports. They survive losing a server."
        meta={`${buckets.length} ${buckets.length === 1 ? "bucket" : "buckets"}`}
        actions={
          buckets.length > 0 ? (
            <>
              <ListFilter
                value={query}
                onChange={setQuery}
                placeholder="Filter buckets"
              />
              {enabled ? <CreateBucketDialog /> : null}
            </>
          ) : undefined
        }
      />
      <p className="text-fg-subtle -mt-3 text-sm">
        Object Storage is billed separately.{" "}
        <a
          href={OBJECT_STORAGE_PRICING_URL}
          target="_blank"
          rel="noreferrer"
          className="text-fg-muted hover:text-fg underline underline-offset-4"
        >
          See Object Storage prices
        </a>
      </p>
      {enabled ? null : (
        <Alert tone="info">
          App storage is not set up on this Soroi Deploy yet. The operator sets
          APP_BUCKETS_S3_ACCESS_KEY and APP_BUCKETS_S3_SECRET_KEY, keys from a
          separate Object Storage project.
        </Alert>
      )}
      {storageError ? <Alert>{storageError}</Alert> : null}
      {buckets.length === 0 ? (
        <GlassPanel>
          <EmptyState
            icon={Archive}
            title="No buckets yet"
            description="Create a bucket, then attach it to an app in the app's settings. Soroi Deploy sets the S3 variables at deploy."
            action={enabled ? <CreateBucketDialog /> : undefined}
          />
        </GlassPanel>
      ) : (
        <DataTable
          caption="Buckets"
          columns={columns}
          data={shown}
          empty="No bucket matches the filter."
          getRowId={(bucket) => bucket.id}
          initialSorting={[{ id: "name", desc: false }]}
        />
      )}
    </div>
  );
}
