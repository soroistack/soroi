import type { RecordSetRequest } from "~/features/dns/components/RecordTable";
import type { RecordSetRow } from "~/features/dns/dns-types";
import { useState } from "react";
import { Pencil, Trash2 } from "lucide-react";
import { fullRecordName, unquoteTxt } from "~/features/dns/dns";
import { Badge } from "~/ui/Badge";
import { Button } from "~/ui/Button";
import { IconButton } from "~/ui/IconButton";
import { Input } from "~/ui/Input";
import { Textarea } from "~/ui/Textarea";

interface RecordRowProps {
  record: RecordSetRow;
  zoneName: string;
  disabled: boolean;
  onSave: (input: RecordSetRequest) => Promise<boolean>;
  onDelete: () => void;
}

function editableValue(record: RecordSetRow, value: string) {
  return record.type === "TXT" ? unquoteTxt(value) : value;
}

// One record set. Edit opens the values and TTL in place; one value per line.
export function RecordRow({
  record,
  zoneName,
  disabled,
  onSave,
  onDelete,
}: RecordRowProps) {
  const [editing, setEditing] = useState(false);
  const [values, setValues] = useState("");
  const [ttl, setTtl] = useState("");
  const [saving, setSaving] = useState(false);
  const label = fullRecordName(record.name, zoneName);
  const editable = !record.managed && record.type !== "SOA";

  function startEdit() {
    setValues(
      record.values.map((value) => editableValue(record, value)).join("\n"),
    );
    setTtl(record.ttl === null ? "" : String(record.ttl));
    setEditing(true);
  }

  async function save() {
    setSaving(true);
    try {
      const done = await onSave({
        name: record.name,
        type: record.type as RecordSetRequest["type"],
        ttl: ttl.trim() === "" ? null : Number(ttl),
        values: values
          .split("\n")
          .map((value) => value.trim())
          .filter(Boolean),
      });
      if (done) setEditing(false);
    } finally {
      setSaving(false);
    }
  }

  return (
    <li className="flex flex-col gap-3 px-4 py-3 sm:px-5">
      <div className="flex flex-wrap items-start gap-x-6 gap-y-2">
        <span
          className="text-fg min-w-48 font-mono text-sm break-all"
          title={label}
        >
          {record.name}
        </span>
        <Badge mono>{record.type}</Badge>
        <span className="text-fg-muted w-20 font-mono text-sm tabular-nums">
          {record.ttl === null ? "default" : `${record.ttl} s`}
        </span>
        {editing ? null : (
          <ul className="flex min-w-0 flex-1 flex-col gap-0.5">
            {record.values.map((value) => (
              <li key={value} className="text-fg font-mono text-sm break-all">
                {value}
              </li>
            ))}
          </ul>
        )}
        {editable && !editing ? (
          <span className="ml-auto flex gap-1">
            <IconButton
              size="sm"
              label={`Edit ${record.type} record ${label}`}
              icon={<Pencil />}
              disabled={disabled}
              onClick={startEdit}
            />
            <IconButton
              size="sm"
              label={`Delete ${record.type} record ${label}`}
              icon={<Trash2 />}
              disabled={disabled}
              onClick={onDelete}
            />
          </span>
        ) : null}
        {record.managed ? (
          <span className="text-fg-subtle ml-auto text-xs">
            Managed by Orbit
          </span>
        ) : null}
      </div>
      {editing ? (
        <form
          className="flex flex-col gap-3"
          onSubmit={(event) => {
            event.preventDefault();
            void save();
          }}
        >
          <Textarea
            mono
            spellCheck={false}
            aria-label={`Values of ${record.type} record ${label}, one per line`}
            value={values}
            onChange={(event) => setValues(event.target.value)}
          />
          <div className="flex flex-wrap items-center gap-2">
            <Input
              mono
              inputMode="numeric"
              className="w-36"
              aria-label="TTL in seconds"
              placeholder="default TTL"
              value={ttl}
              onChange={(event) => setTtl(event.target.value)}
            />
            <span className="ml-auto flex gap-2">
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setEditing(false)}
              >
                Cancel
              </Button>
              <Button
                type="submit"
                variant="primary"
                size="sm"
                loading={saving}
              >
                Save record
              </Button>
            </span>
          </div>
        </form>
      ) : null}
    </li>
  );
}
