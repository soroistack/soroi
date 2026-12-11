import type { Currency } from "~/features/projects/money";
import type { ClientRow, ProjectRow } from "~/features/projects/server/service";
import { useState } from "react";
import { Button, cn, inputClasses } from "@soroi/ui";
import { useMutation } from "@tanstack/react-query";
import { Archive, ArchiveRestore, Pencil } from "lucide-react";
import { toast } from "sonner";
import { useRefresh } from "~/features/entries/components/use-refresh";
import { ProjectItem } from "~/features/projects/components/ProjectItem";
import {
  CURRENCIES,
  formatMoney,
  parseAmount,
} from "~/features/projects/money";
import { useTRPC } from "~/platform/trpc-client";

// One client and its projects. "Internal" is the group of projects without a client.
export function ClientSection({
  client,
  projects,
  canEdit,
}: {
  client: ClientRow | null;
  projects: ProjectRow[];
  canEdit: boolean;
}) {
  const trpc = useTRPC();
  const refresh = useRefresh();
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState(client?.name ?? "");
  const [rate, setRate] = useState(
    client?.hourlyRate === null || client?.hourlyRate === undefined
      ? ""
      : (client.hourlyRate / 100).toFixed(2),
  );
  const [currency, setCurrency] = useState(
    (client?.currency ?? "EUR") as Currency,
  );
  const update = useMutation(
    trpc.projects.updateClient.mutationOptions({
      onSuccess: async () => {
        setEditing(false);
        await refresh();
      },
      onError: (error) => toast.error(error.message),
    }),
  );
  return (
    <section className="rounded-panel border-line bg-surface overflow-hidden border">
      <header className="border-line bg-raised/30 group flex min-h-11 items-center gap-2 border-b px-4 py-1.5">
        {editing && client ? (
          <form
            className="flex flex-1 flex-wrap gap-2"
            onSubmit={(event) => {
              event.preventDefault();
              const hourlyRate = parseAmount(rate);
              if (hourlyRate === undefined) {
                toast.error("Write the hourly rate as a number, like 85.50.");
                return;
              }
              update.mutate({
                clientId: client.id,
                name,
                hourlyRate,
                currency,
              });
            }}
          >
            <input
              autoFocus
              required
              value={name}
              maxLength={120}
              onChange={(event) => setName(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Escape") setEditing(false);
              }}
              aria-label="Client name"
              className={cn(inputClasses, "h-8 min-w-40 flex-1")}
            />
            <input
              value={rate}
              inputMode="decimal"
              placeholder="No price"
              onChange={(event) => setRate(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Escape") setEditing(false);
              }}
              aria-label="Hourly rate"
              title="Hourly rate"
              className={cn(inputClasses, "h-8 w-28 text-right")}
            />
            <select
              value={currency}
              onChange={(event) => setCurrency(event.target.value as Currency)}
              aria-label="Currency"
              title="Currency"
              className={cn(inputClasses, "h-8 w-24 cursor-pointer")}
            >
              {CURRENCIES.map((code) => (
                <option key={code} value={code}>
                  {code}
                </option>
              ))}
            </select>
            <span className="text-fg-muted self-center text-sm">per hour</span>
            <Button size="sm" type="submit" variant="primary">
              Save
            </Button>
          </form>
        ) : (
          <h2
            className={cn(
              "flex-1 text-sm font-medium",
              client?.archived && "text-fg-subtle line-through",
            )}
          >
            {client ? client.name : "Internal"}
          </h2>
        )}
        {client && canEdit && !editing && client.hourlyRate !== null ? (
          <span className="text-fg-muted font-mono text-sm tabular-nums">
            {formatMoney(client.hourlyRate, client.currency)} / h
          </span>
        ) : null}
        {client && canEdit && !editing ? (
          <div className="flex gap-1 opacity-70 group-hover:opacity-100">
            {!client.archived ? (
              <Button
                size="icon"
                variant="ghost"
                title="Name and hourly rate"
                aria-label={`Edit ${client.name}`}
                onClick={() => setEditing(true)}
              >
                <Pencil />
              </Button>
            ) : null}
            <Button
              size="icon"
              variant="ghost"
              title={client.archived ? "Restore" : "Archive"}
              aria-label={
                client.archived
                  ? `Restore ${client.name}`
                  : `Archive ${client.name}`
              }
              onClick={() =>
                update.mutate({
                  clientId: client.id,
                  archived: !client.archived,
                })
              }
            >
              {client.archived ? <ArchiveRestore /> : <Archive />}
            </Button>
          </div>
        ) : null}
      </header>
      {projects.length ? (
        <ul className="divide-line divide-y">
          {projects.map((project) => (
            <ProjectItem key={project.id} project={project} canEdit={canEdit} />
          ))}
        </ul>
      ) : (
        <p className="text-fg-subtle px-4 py-3 text-sm">No projects yet.</p>
      )}
    </section>
  );
}
