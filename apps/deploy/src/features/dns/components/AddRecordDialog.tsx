import type { RecordSetRequest } from "~/features/dns/components/RecordTable";
import type { DnsRecordType } from "~/features/dns/dns";
import { useState } from "react";
import { Plus } from "lucide-react";
import {
  DNS_RECORD_TYPES,
  normalizeRecordValue,
  recordNameSchema,
} from "~/features/dns/dns";
import {
  buildRecordValue,
  RECORD_FIELDS,
  RECORD_HINTS,
} from "~/features/dns/record-fields";
import { Button } from "~/ui/Button";
import { Dialog } from "~/ui/Dialog";
import { Field } from "~/ui/Field";
import { Input } from "~/ui/Input";
import { Select } from "~/ui/Select";
import { Textarea } from "~/ui/Textarea";

interface AddRecordDialogProps {
  zoneName: string;
  // Resolves true when the record was saved.
  onAdd: (input: RecordSetRequest) => Promise<boolean>;
}

export function AddRecordDialog({ zoneName, onAdd }: AddRecordDialogProps) {
  const [open, setOpen] = useState(false);
  const [type, setType] = useState<DnsRecordType>("A");
  const [name, setName] = useState("@");
  const [ttl, setTtl] = useState("");
  const [fields, setFields] = useState<Record<string, string>>({});
  const [error, setError] = useState<{ field: string; message: string } | null>(
    null,
  );
  const [saving, setSaving] = useState(false);

  function reset() {
    setType("A");
    setName("@");
    setTtl("");
    setFields({});
    setError(null);
  }

  async function submit() {
    const parsedName = recordNameSchema.safeParse(name);
    if (!parsedName.success) {
      setError({
        field: "name",
        message: parsedName.error.issues[0]?.message ?? "",
      });
      return;
    }
    const value = buildRecordValue(type, fields);
    const checked = normalizeRecordValue(type, value);
    if (!checked.ok) {
      setError({ field: "value", message: checked.message });
      return;
    }
    const seconds = ttl.trim() === "" ? null : Number(ttl);
    if (
      seconds !== null &&
      (!Number.isInteger(seconds) || seconds < 60 || seconds > 86_400)
    ) {
      setError({
        field: "ttl",
        message: "Use 60 to 86400 seconds, or leave it empty.",
      });
      return;
    }
    setError(null);
    setSaving(true);
    try {
      const done = await onAdd({
        name: parsedName.data,
        type,
        ttl: seconds,
        values: [value],
      });
      if (done) {
        setOpen(false);
        reset();
      }
    } finally {
      setSaving(false);
    }
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (next) reset();
      }}
      trigger={
        <Button variant="primary">
          <Plus />
          Add record
        </Button>
      }
      title="Add record"
      description={RECORD_HINTS[type]}
    >
      <form
        noValidate
        className="flex flex-col gap-4"
        onSubmit={(event) => {
          event.preventDefault();
          void submit();
        }}
      >
        <div className="grid gap-4 sm:grid-cols-[8rem_1fr]">
          <Field label="Type">
            <Select
              items={DNS_RECORD_TYPES.map((entry) => ({
                value: entry,
                label: entry,
              }))}
              value={type}
              onValueChange={(next) => {
                setType(next);
                setFields({});
                setError(null);
              }}
            />
          </Field>
          <Field
            label="Name"
            hint={`"@" is ${zoneName} itself. "www" is www.${zoneName}.`}
            error={error?.field === "name" ? error.message : null}
          >
            <Input
              mono
              autoComplete="off"
              spellCheck={false}
              value={name}
              onChange={(event) => setName(event.target.value)}
            />
          </Field>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          {RECORD_FIELDS[type].map((field) => (
            <Field
              key={`${type}-${field.key}`}
              label={field.label}
              className={
                field.multiline || RECORD_FIELDS[type].length === 1
                  ? "sm:col-span-2"
                  : undefined
              }
            >
              {field.options ? (
                <Select
                  items={field.options.map((option) => ({
                    value: option,
                    label: option,
                  }))}
                  value={fields[field.key] ?? field.options[0] ?? ""}
                  onValueChange={(next) =>
                    setFields({ ...fields, [field.key]: next })
                  }
                />
              ) : field.multiline ? (
                <Textarea
                  mono
                  spellCheck={false}
                  placeholder={field.placeholder}
                  value={fields[field.key] ?? ""}
                  onChange={(event) =>
                    setFields({ ...fields, [field.key]: event.target.value })
                  }
                />
              ) : (
                <Input
                  mono
                  autoComplete="off"
                  spellCheck={false}
                  placeholder={field.placeholder}
                  value={fields[field.key] ?? ""}
                  onChange={(event) =>
                    setFields({ ...fields, [field.key]: event.target.value })
                  }
                />
              )}
            </Field>
          ))}
        </div>
        {error?.field === "value" ? (
          <p className="text-danger text-sm" role="alert">
            {error.message}
          </p>
        ) : null}
        <Field
          label="TTL in seconds"
          hint="Leave empty for the zone's default."
          error={error?.field === "ttl" ? error.message : null}
        >
          <Input
            mono
            inputMode="numeric"
            placeholder="3600"
            value={ttl}
            onChange={(event) => setTtl(event.target.value)}
          />
        </Field>
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button variant="ghost" onClick={() => setOpen(false)}>
            Cancel
          </Button>
          <Button type="submit" variant="primary" loading={saving}>
            Add record
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
