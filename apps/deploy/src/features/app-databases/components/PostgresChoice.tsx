import { formatCents } from "~/features/billing/format-money";
import { useT } from "~/features/i18n/use-t";
import { ChoiceGroup } from "~/features/projects/components/ChoiceGroup";
import { useFormat } from "~/features/i18n/use-t";

export type PostgresKind = "shared" | "dedicated";

interface PostgresChoiceProps {
  id: string;
  value: PostgresKind;
  onChange: (value: PostgresKind) => void;
  // Null when Dokkr cannot make a dedicated database here.
  dedicatedCents: number | null;
  // Why the dedicated option is off, e.g. on an existing server.
  dedicatedNote?: string;
  sharedNote?: string;
  // Why the shared option is off, e.g. a project without an app.
  sharedOff?: string;
}

// "Needs Postgres": a free database next to the apps, or a database server of its own.
export function PostgresChoice({
  id,
  value,
  onChange,
  dedicatedCents,
  dedicatedNote,
  sharedNote,
  sharedOff,
}: PostgresChoiceProps) {
  const format = useFormat();
  const t = useT();
  const dedicatedOff = dedicatedCents === null || dedicatedNote !== undefined;
  return (
    <div className="flex flex-col gap-2">
      <ChoiceGroup
        id={id}
        label={t("appDatabases.postgresChoice.wherePostgresRuns")}
        value={value}
        onChange={onChange}
        choices={[
          {
            value: "shared",
            label: "On this server",
            detail: "Free, shared",
            disabled: sharedOff !== undefined,
          },
          {
            value: "dedicated",
            label: "Dedicated database",
            detail:
              dedicatedCents === null
                ? "Not available here"
                : `${format.money(dedicatedCents)}/mo`,
            disabled: dedicatedOff,
          },
        ]}
      />
      <p className="text-fg-muted text-[0.8125rem]">
        {value === "shared"
          ? (sharedNote ??
            "Its own database and user on a Postgres next to your apps. Backed up, restore to any minute. Best for small apps.")
          : "A separate database server with its own memory and disk, in a private network with the server. For big or busy databases."}
      </p>
      {dedicatedNote && value === "shared" ? (
        <p className="text-fg-subtle text-xs">{dedicatedNote}</p>
      ) : null}
      {sharedOff ? <p className="text-fg-subtle text-xs">{sharedOff}</p> : null}
    </div>
  );
}
