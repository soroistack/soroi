import { useState } from "react";
import { Button, cn, inputClasses, TextField } from "@soroi/ui";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { ImportResult } from "~/features/contacts/components/ImportResult";
import { parseDate, splitTags } from "~/features/contacts/csv";
import { useTRPC } from "~/platform/trpc-client";

const COLUMNS = {
  address: { label: "E-mail", names: /mail|post|aadress/i },
  name: { label: "Name", names: /name|nimi/i },
  tags: { label: "Tags", names: /tag|sil[dt]|group|grupp|list|segment/i },
  consentAt: {
    label: "Date they agreed",
    names: /consent|agreed|nõusolek|opt.?in/i,
  },
} as const;
type Column = keyof typeof COLUMNS;

const CHUNK = 2_000;
const SAMPLE = 4;

type Consent = "everybody" | "column" | "nobody";

export function ImportForm({ table }: { table: string[][] }) {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const [header, ...lines] = table as [string[], ...string[][]];
  const [columns, setColumns] = useState<Record<Column, number>>(() => {
    const find = (column: Column) =>
      header.findIndex((title) => COLUMNS[column].names.test(title));
    return {
      address: find("address"),
      name: find("name"),
      tags: find("tags"),
      consentAt: find("consentAt"),
    };
  });
  const [extraTags, setExtraTags] = useState("");
  const [consent, setConsent] = useState<Consent | null>(
    columns.consentAt >= 0 ? "column" : null,
  );
  const [source, setSource] = useState("");

  const cell = (line: string[], column: Column) =>
    line[columns[column]]?.trim() ?? "";
  const rowOf = (line: string[], now: Date) => ({
    address: cell(line, "address").slice(0, 500),
    name: cell(line, "name").slice(0, 200),
    tags: [
      ...new Set([...splitTags(cell(line, "tags")), ...splitTags(extraTags)]),
    ].slice(0, 50),
    consentAt:
      consent === "everybody"
        ? now
        : consent === "column"
          ? parseDate(cell(line, "consentAt"))
          : null,
  });

  const add = useMutation(trpc.contacts.import.mutationOptions());
  const run = useMutation({
    mutationFn: async () => {
      const now = new Date();
      const rows = lines.map((line) => rowOf(line, now));
      const total = {
        added: 0,
        updated: 0,
        blocked: 0,
        noConsent: 0,
        invalid: [] as string[],
      };
      for (let at = 0; at < rows.length; at += CHUNK) {
        const part = await add.mutateAsync({
          rows: rows.slice(at, at + CHUNK),
          consentSource: source,
        });
        total.added += part.added;
        total.updated += part.updated;
        total.blocked += part.blocked;
        total.noConsent += part.noConsent;
        total.invalid.push(...part.invalid);
      }
      return total;
    },
    onError: (error) =>
      toast.error(`${error.message} You can import the same file again.`),
    onSettled: () => queryClient.invalidateQueries(trpc.contacts.pathFilter()),
  });

  if (run.data) return <ImportResult result={run.data} />;

  const choices: [Consent, string][] = [
    ["everybody", "Everybody in the file agreed"],
    ["column", "The file has a column with the date they agreed"],
    ["nobody", "I do not know. Save them, but send them nothing"],
  ];
  const ready =
    columns.address >= 0 &&
    consent !== null &&
    (consent !== "column" || columns.consentAt >= 0) &&
    (consent === "nobody" || Boolean(source.trim()));

  return (
    <form
      className="flex flex-col gap-8"
      onSubmit={(event) => {
        event.preventDefault();
        run.mutate();
      }}
    >
      <section className="flex flex-col gap-4">
        <h2 className="text-base font-semibold">
          {lines.length} {lines.length === 1 ? "person" : "people"} in the file
        </h2>
        <div className="grid gap-4 sm:grid-cols-2">
          {(Object.keys(COLUMNS) as Column[])
            .filter((column) => column !== "consentAt" || consent === "column")
            .map((column) => (
              <label key={column} className="flex flex-col gap-1.5">
                <span className="text-sm font-medium">
                  {COLUMNS[column].label}
                </span>
                <select
                  value={columns[column]}
                  onChange={(event) =>
                    setColumns({
                      ...columns,
                      [column]: Number(event.target.value),
                    })
                  }
                  className={cn(inputClasses, "h-10")}
                >
                  <option value={-1}>No such column</option>
                  {header.map((title, index) => (
                    <option key={index} value={index}>
                      {title || `Column ${index + 1}`}
                    </option>
                  ))}
                </select>
              </label>
            ))}
          <TextField
            label="Tags for everybody in the file"
            placeholder="shop, 2026"
            value={extraTags}
            onChange={(event) => setExtraTags(event.target.value)}
          />
        </div>
        <ul className="bg-surface/70 rounded-control flex flex-col gap-1 px-4 py-3 text-sm">
          {lines.slice(0, SAMPLE).map((line, index) => {
            const row = rowOf(line, new Date(0));
            return (
              <li key={index} className="grid gap-x-4 sm:grid-cols-3">
                <span className="truncate">{row.address || "No address"}</span>
                <span className="text-fg-muted truncate">{row.name}</span>
                <span className="text-fg-muted truncate">
                  {row.tags.join(", ")}
                </span>
              </li>
            );
          })}
        </ul>
      </section>
      <fieldset className="flex flex-col gap-3 text-sm">
        <legend className="mb-3 text-base font-semibold">
          Did they agree to get your mail?
        </legend>
        {choices.map(([id, label]) => (
          <label key={id} className="flex cursor-pointer items-center gap-2.5">
            <input
              type="radio"
              name="consent"
              checked={consent === id}
              onChange={() => setConsent(id)}
              className="accent-accent size-4"
            />
            {label}
          </label>
        ))}
        {consent && consent !== "nobody" ? (
          <TextField
            label="Where they agreed"
            placeholder="Sign-up form at the shop counter"
            className="max-w-md"
            value={source}
            maxLength={300}
            onChange={(event) => setSource(event.target.value)}
          />
        ) : null}
      </fieldset>
      <Button
        type="submit"
        variant="primary"
        className="self-start"
        disabled={!ready}
        loading={run.isPending}
      >
        Import
      </Button>
    </form>
  );
}
