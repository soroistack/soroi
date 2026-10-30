import type {
  DatabaseSize,
  PostgresVersion,
} from "~/features/databases/databases";
import type { LocationCode } from "~/features/locations/locations";
import { useState } from "react";
import {
  useQuery,
  useQueryClient,
  useSuspenseQuery,
} from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { Plus } from "lucide-react";
import { toast } from "sonner";
import { z } from "zod/v4";
import { formatCents } from "~/features/billing/format-money";
import { CidrListEditor } from "~/features/databases/components/CidrListEditor";
import { SizePicker } from "~/features/databases/components/SizePicker";
import {
  databaseNameSchema,
  POSTGRES_VERSIONS,
} from "~/features/databases/databases";
import { PlanConfirmDialog } from "~/features/operations/components/PlanConfirmDialog";
import { usePlannedChange } from "~/features/operations/components/use-planned-change";
import { useTRPC } from "~/platform/trpc-client";
import { Alert } from "~/ui/Alert";
import { Button } from "~/ui/Button";
import { Dialog } from "~/ui/Dialog";
import { Field } from "~/ui/Field";
import { Input } from "~/ui/Input";
import { Select } from "~/ui/Select";
import { Spinner } from "~/ui/Spinner";
import { Switch } from "~/ui/Switch";

function firstFreeName(taken: readonly string[]) {
  if (!taken.includes("main")) return "main";
  for (let index = 2; ; index += 1) {
    const name = `main-${index}`;
    if (!taken.includes(name)) return name;
  }
}

export function CreateDatabaseDialog() {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  // Null until the person types. The default is the first free name.
  const [typed, setTyped] = useState<string | null>(null);
  const [nameError, setNameError] = useState<string | null>(null);
  const [size, setSize] = useState<DatabaseSize>("small");
  const [location, setLocation] = useState<LocationCode | null>(null);
  const [version, setVersion] = useState<PostgresVersion>("17");
  const [publicAccess, setPublicAccess] = useState(false);
  const [allowedCidrs, setAllowedCidrs] = useState<string[]>([]);
  // client-query: Hetzner prices may be unavailable. The loader prefetches them; the dialog
  // shows an error line instead of failing the page.
  const options = useQuery({
    ...trpc.databases.options.queryOptions(),
    enabled: open,
  });
  const { data: taken } = useSuspenseQuery(trpc.databases.list.queryOptions());
  const name = typed ?? firstFreeName(taken.map((row) => row.name));
  const change = usePlannedChange(trpc.databases, {
    onExecuted: async ({ plan, result }) => {
      const created = z.object({ id: z.string() }).safeParse(result);
      setOpen(false);
      await queryClient.invalidateQueries({
        queryKey: trpc.databases.list.queryKey(),
      });
      toast.success("Database created. Save its password on the next page.");
      if (created.success) {
        await navigate({
          to: "/databases/$databaseId",
          params: { databaseId: created.data.id },
          search: { plan: plan.id },
        });
      }
    },
  });

  const data = options.data;
  const chosenLocation =
    location ?? data?.defaultLocation ?? data?.locations[0]?.code ?? null;
  const chosenPrice = data?.sizes
    .find((entry) => entry.name === size)
    ?.prices.find((price) => price.location === chosenLocation);

  async function submit() {
    const parsed = databaseNameSchema.safeParse(name);
    if (!parsed.success) {
      setNameError(parsed.error.issues[0]?.message ?? "Enter a name.");
      return;
    }
    if (publicAccess && allowedCidrs.length === 0) {
      toast.error("Add at least one IP range, or turn off internet access.");
      return;
    }
    if (!chosenLocation) return;
    setNameError(null);
    await change.start({
      operation: "database.create",
      input: {
        name: parsed.data,
        size,
        version,
        location: chosenLocation as LocationCode,
        publicAccess,
        allowedCidrs: publicAccess ? allowedCidrs : [],
        backupRetentionDays: 14,
      },
    });
  }

  return (
    <>
      <Dialog
        open={open && !change.planned}
        onOpenChange={(next) => {
          setOpen(next);
          if (next) {
            setTyped(null);
            setNameError(null);
            setPublicAccess(false);
            setAllowedCidrs([]);
          }
        }}
        trigger={
          <Button variant="primary">
            <Plus />
            Create database
          </Button>
        }
        size="lg"
        title="Create database"
        description="Postgres on its own server, with backups and restore to any minute. Orbit shows the password once."
      >
        {options.isError ? (
          <Alert tone="danger">{options.error.message}</Alert>
        ) : !data ? (
          <p className="text-fg-muted flex items-center gap-2 text-sm">
            <Spinner /> Loading sizes and prices
          </p>
        ) : data.locations.length === 0 ? (
          <Alert tone="info">
            Databases are not available on this Orbit server yet. The operator
            has not set up backup storage.
          </Alert>
        ) : (
          <form
            noValidate
            className="flex flex-col gap-5"
            onSubmit={(event) => {
              event.preventDefault();
              void submit();
            }}
          >
            <Field
              label="Name"
              hint="Lowercase letters, digits and hyphens."
              error={nameError}
            >
              <Input
                autoComplete="off"
                value={name}
                onChange={(event) => setTyped(event.target.value)}
              />
            </Field>
            <fieldset className="flex flex-col gap-2">
              <legend className="text-fg mb-2 text-sm font-medium">Size</legend>
              <SizePicker
                sizes={data.sizes}
                location={chosenLocation ?? ""}
                value={size}
                onChange={setSize}
              />
              <p className="text-fg-subtle text-[0.8125rem]">
                You can grow it later in Settings.
              </p>
            </fieldset>
            <Field
              label="Location"
              hint={
                chosenLocation && chosenLocation === data.defaultLocation
                  ? "Where your servers run, so they connect over the private network."
                  : "Your servers reach it over the private network in the same region."
              }
            >
              <Select
                items={data.locations.map((entry) => ({
                  value: entry.code,
                  label: entry.city,
                  detail: entry.code,
                }))}
                value={chosenLocation}
                onValueChange={(value) => setLocation(value as LocationCode)}
              />
            </Field>
            <div className="flex flex-col gap-2">
              <Switch
                label="Allow connections from the internet"
                checked={publicAccess}
                onCheckedChange={setPublicAccess}
              />
              <p className="text-fg-muted text-[0.8125rem]">
                Off is safest: only your servers can connect. Turn it on to
                connect from your laptop or another cloud. Only the IP ranges
                you list get in, and always over TLS.
              </p>
              {publicAccess ? (
                <CidrListEditor
                  value={allowedCidrs}
                  onChange={setAllowedCidrs}
                />
              ) : null}
            </div>
            <details className="group">
              <summary className="text-fg-muted hover:text-fg cursor-pointer text-sm">
                More options
              </summary>
              <div className="mt-3">
                <Field label="Postgres version">
                  <Select
                    items={POSTGRES_VERSIONS.map((entry) => ({
                      value: entry,
                      label: `Postgres ${entry}`,
                    }))}
                    value={version}
                    onValueChange={setVersion}
                  />
                </Field>
              </div>
            </details>
            <div className="border-line flex flex-col gap-3 border-t pt-4 sm:flex-row sm:items-center sm:justify-between">
              <p className="text-fg-muted text-sm">
                <span className="text-fg font-mono text-base tabular-nums">
                  {chosenPrice ? formatCents(chosenPrice.monthlyCents) : "—"}
                </span>{" "}
                per month, excl. VAT. Backups included.
              </p>
              <div className="flex flex-col-reverse gap-2 sm:flex-row">
                <Button variant="ghost" onClick={() => setOpen(false)}>
                  Cancel
                </Button>
                <Button
                  type="submit"
                  variant="primary"
                  loading={change.planning}
                  disabled={!chosenPrice}
                >
                  Review and create
                </Button>
              </div>
            </div>
          </form>
        )}
      </Dialog>
      <PlanConfirmDialog change={change} confirmLabel="Create database" />
    </>
  );
}
