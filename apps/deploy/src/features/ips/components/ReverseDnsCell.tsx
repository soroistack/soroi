import { useState } from "react";
import { Check, Pencil, X } from "lucide-react";
import { reverseDnsSchema } from "~/features/ips/ips";
import { IconButton } from "~/ui/IconButton";
import { Input } from "~/ui/Input";

interface ReverseDnsCellProps {
  value: string | null;
  address: string;
  // Resolves true when the change ran. An empty value resets the entry.
  onSave: (dnsPtr: string | null) => Promise<boolean>;
}

// Reverse DNS shown inline. Enter saves, Escape cancels.
export function ReverseDnsCell({
  value,
  address,
  onSave,
}: ReverseDnsCellProps) {
  const [editing, setEditing] = useState(false);
  const [text, setText] = useState(value ?? "");
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  async function save() {
    const trimmed = text.trim();
    if (trimmed !== "") {
      const parsed = reverseDnsSchema.safeParse(trimmed);
      if (!parsed.success) {
        setError(parsed.error.issues[0]?.message ?? "Enter a host name.");
        return;
      }
    }
    setSaving(true);
    try {
      if (await onSave(trimmed === "" ? null : trimmed)) setEditing(false);
    } finally {
      setSaving(false);
    }
  }

  if (!editing) {
    return (
      <span className="flex items-center gap-1">
        <span className={value ? "text-fg font-mono" : "text-fg-subtle"}>
          {value ?? "Default"}
        </span>
        <IconButton
          size="sm"
          label={`Edit reverse DNS of ${address}`}
          icon={<Pencil />}
          onClick={() => {
            setText(value ?? "");
            setError(null);
            setEditing(true);
          }}
        />
      </span>
    );
  }

  return (
    <span className="flex flex-col gap-1">
      <span className="flex items-center gap-1">
        <Input
          autoFocus
          mono
          aria-label={`Reverse DNS of ${address}`}
          aria-invalid={error ? true : undefined}
          className="h-8 min-w-48"
          placeholder="mail.example.com"
          value={text}
          disabled={saving}
          onChange={(event) => {
            setText(event.target.value);
            setError(null);
          }}
          onKeyDown={(event) => {
            if (event.key === "Enter") void save();
            if (event.key === "Escape") setEditing(false);
          }}
        />
        <IconButton
          size="sm"
          label="Save reverse DNS"
          icon={<Check />}
          disabled={saving}
          onClick={() => void save()}
        />
        <IconButton
          size="sm"
          label="Cancel"
          icon={<X />}
          disabled={saving}
          onClick={() => setEditing(false)}
        />
      </span>
      {error ? (
        <span className="text-danger text-xs" role="alert">
          {error}
        </span>
      ) : null}
    </span>
  );
}
