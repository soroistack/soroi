import { useState } from "react";
import { Plus } from "lucide-react";
import { homeDirectorySchema } from "~/features/storage-boxes/storage-boxes";
import { Button } from "~/ui/Button";
import { Dialog } from "~/ui/Dialog";
import { Field } from "~/ui/Field";
import { Input } from "~/ui/Input";
import { Switch } from "~/ui/Switch";

const DEFAULT_ACCESS = {
  ssh: true,
  samba: false,
  webdav: false,
  reachableExternally: false,
  readonly: false,
};

type SubaccountAccess = typeof DEFAULT_ACCESS;

const LABELS: Record<keyof SubaccountAccess, string> = {
  ssh: "SSH (SFTP, rsync)",
  samba: "Samba",
  webdav: "WebDAV",
  reachableExternally: "Reachable from outside the cloud",
  readonly: "Read only",
};

interface CreateSubaccountDialogProps {
  onCreate: (input: {
    homeDirectory: string;
    description?: string;
    access: SubaccountAccess;
  }) => Promise<boolean>;
}

export function CreateSubaccountDialog({
  onCreate,
}: CreateSubaccountDialogProps) {
  const [open, setOpen] = useState(false);
  const [homeDirectory, setHomeDirectory] = useState("");
  const [description, setDescription] = useState("");
  const [access, setAccess] = useState(DEFAULT_ACCESS);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  async function submit() {
    const parsed = homeDirectorySchema.safeParse(homeDirectory);
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? "Enter a folder.");
      return;
    }
    setError(null);
    setSaving(true);
    try {
      const done = await onCreate({
        homeDirectory: parsed.data,
        description: description.trim() || undefined,
        access,
      });
      if (done) setOpen(false);
    } finally {
      setSaving(false);
    }
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (next) {
          setHomeDirectory("");
          setDescription("");
          setAccess(DEFAULT_ACCESS);
          setError(null);
        }
      }}
      trigger={
        <Button variant="secondary">
          <Plus />
          Add sub-account
        </Button>
      }
      title="Add sub-account"
      description="A separate login that sees only its home folder, e.g. one per server. Orbit shows its password once. Free."
    >
      <form
        noValidate
        className="flex flex-col gap-4"
        onSubmit={(event) => {
          event.preventDefault();
          void submit();
        }}
      >
        <Field label="Home folder" error={error}>
          <Input
            mono
            autoComplete="off"
            spellCheck={false}
            placeholder="backups/web-1"
            value={homeDirectory}
            onChange={(event) => setHomeDirectory(event.target.value)}
          />
        </Field>
        <Field label="Description" hint="Optional.">
          <Input
            autoComplete="off"
            value={description}
            onChange={(event) => setDescription(event.target.value)}
          />
        </Field>
        <fieldset className="flex flex-col gap-2">
          <legend className="text-fg mb-1 text-sm font-medium">Access</legend>
          {(Object.keys(LABELS) as (keyof SubaccountAccess)[]).map((key) => (
            <Switch
              key={key}
              label={LABELS[key]}
              checked={access[key]}
              onCheckedChange={(checked) =>
                setAccess({ ...access, [key]: checked })
              }
            />
          ))}
        </fieldset>
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button variant="ghost" onClick={() => setOpen(false)}>
            Cancel
          </Button>
          <Button type="submit" variant="primary" loading={saving}>
            Add sub-account
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
