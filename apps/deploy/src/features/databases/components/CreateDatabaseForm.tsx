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
import { Link, useNavigate } from "@tanstack/react-router";
import { toast } from "sonner";
import { z } from "zod/v4";
import { formatCents } from "~/features/billing/format-money";
import { CidrListEditor } from "~/features/databases/components/CidrListEditor";
import { SizePicker } from "~/features/databases/components/SizePicker";
import {
  databaseNameSchema,
  POSTGRES_VERSIONS,
} from "~/features/databases/databases";
import { useT } from "~/features/i18n/use-t";
import { PlanConfirmDialog } from "~/features/operations/components/PlanConfirmDialog";
import { usePlannedChange } from "~/features/operations/components/use-planned-change";
import { useTRPC } from "~/platform/trpc-client";
import { Alert } from "~/ui/Alert";
import { Button } from "~/ui/Button";
import { buttonVariants } from "~/ui/button-variants";
import { Field } from "~/ui/Field";
import { GlassPanel } from "~/ui/GlassPanel";
import { Input } from "~/ui/Input";
import { PageHeader } from "~/ui/PageHeader";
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

// The create page. Sign-up from the database hosting page lands here.
export function CreateDatabaseForm() {
  const t = useT();
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  // Null until the person types. The default is the first free name.
  const [typed, setTyped] = useState<string | null>(null);
  const [nameError, setNameError] = useState<string | null>(null);
  const [size, setSize] = useState<DatabaseSize>("small");
  const [location, setLocation] = useState<LocationCode | null>(null);
  const [version, setVersion] = useState<PostgresVersion>("17");
  const [publicAccess, setPublicAccess] = useState(false);
  const [allowedCidrs, setAllowedCidrs] = useState<string[]>([]);
  // client-query: prices may be unavailable. The loader prefetches them; the page shows an
  // error line instead of failing.
  const options = useQuery(trpc.databases.options.queryOptions());
  const { data: taken } = useSuspenseQuery(trpc.databases.list.queryOptions());
  const name = typed ?? firstFreeName(taken.map((row) => row.name));
  const change = usePlannedChange(trpc.databases, {
    onExecuted: async ({ plan, result }) => {
      const created = z.object({ id: z.string() }).safeParse(result);
      await queryClient.invalidateQueries({
        queryKey: trpc.databases.list.queryKey(),
      });
      toast.success(
        t(
          "databases.createDatabaseForm.databaseCreatedSaveIts",
        ),
      );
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
      setNameError(
        parsed.error.issues[0]?.message ??
          t("databases.createDatabaseForm.enterAName"),
      );
      return;
    }
    if (publicAccess && allowedCidrs.length === 0) {
      toast.error(
        t(
          "databases.createDatabaseForm.addAtLeastOne",
        ),
      );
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
    <div className="flex max-w-2xl flex-col gap-6">
      <PageHeader
        title={t("databases.createDatabaseForm.createDatabase")}
        description={t("databases.createDatabaseForm.managedPostgres")}
      />
      <GlassPanel className="p-5 sm:p-6">
        {options.isError ? (
          <Alert tone="danger">{options.error.message}</Alert>
        ) : !data ? (
          <p className="text-fg-muted flex items-center gap-2 text-sm">
            <Spinner />{" "}
            {t("databases.createDatabaseForm.loadingSizesAndPrices")}
          </p>
        ) : data.locations.length === 0 ? (
          <Alert tone="info">
            {t("databases.createDatabaseForm.databasesAreNotAvailable")}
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
              label={t("databases.createDatabaseForm.name")}
              hint={t("databases.createDatabaseForm.lowercaseLettersDigitsAnd")}
              error={nameError}
            >
              <Input
                autoComplete="off"
                value={name}
                onChange={(event) => setTyped(event.target.value)}
              />
            </Field>
            <fieldset className="flex flex-col gap-2">
              <legend className="text-fg mb-2 text-sm font-medium">
                {t("databases.createDatabaseForm.size")}
              </legend>
              <SizePicker
                sizes={data.sizes}
                location={chosenLocation ?? ""}
                value={size}
                onChange={setSize}
              />
              <p className="text-fg-subtle text-caption">
                {t("databases.createDatabaseForm.youCanGrowIt")}
              </p>
            </fieldset>
            <Field
              label={t("databases.createDatabaseForm.location")}
              hint={
                chosenLocation && chosenLocation === data.defaultLocation
                  ? t(
                      "databases.createDatabaseForm.whereYourServersRun",
                    )
                  : t(
                      "databases.createDatabaseForm.yourServersReachIt",
                    )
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
                label={t(
                  "databases.createDatabaseForm.allowConnectionsFromThe",
                )}
                checked={publicAccess}
                onCheckedChange={setPublicAccess}
              />
              <p className="text-fg-muted text-caption">
                {t("databases.createDatabaseForm.offIsSafestOnly")}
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
                {t("databases.createDatabaseForm.moreOptions")}
              </summary>
              <div className="mt-3">
                <Field
                  label={t("databases.createDatabaseForm.postgresVersion")}
                >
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
                  {chosenPrice ? formatCents(chosenPrice.monthlyCents) : ""}
                </span>{" "}
                {t("databases.createDatabaseForm.perMonthExclVat")}
              </p>
              <div className="flex flex-col-reverse gap-2 sm:flex-row">
                <Link
                  to="/databases"
                  className={buttonVariants({ variant: "ghost" })}
                >
                  {t("databases.createDatabaseForm.cancel")}
                </Link>
                <Button
                  type="submit"
                  variant="primary"
                  loading={change.planning}
                  disabled={!chosenPrice}
                >
                  {t("databases.createDatabaseForm.reviewAndCreate")}
                </Button>
              </div>
            </div>
          </form>
        )}
      </GlassPanel>
      <PlanConfirmDialog
        change={change}
        confirmLabel={t("databases.createDatabaseForm.createDatabase")}
      />
    </div>
  );
}
