import { useState } from "react";
import { Upload } from "lucide-react";
import { importZoneInput } from "~/features/dns/dns";
import { Button } from "~/ui/Button";
import { Dialog } from "~/ui/Dialog";
import { Field } from "~/ui/Field";
import { Textarea } from "~/ui/Textarea";

interface ImportZoneDialogProps {
  zoneId: string;
  // Starts the plan. The confirm dialog shows what the import replaces.
  onImport: (zonefile: string) => Promise<boolean>;
}

export function ImportZoneDialog({ zoneId, onImport }: ImportZoneDialogProps) {
  const [open, setOpen] = useState(false);
  const [zonefile, setZonefile] = useState("");
  const [error, setError] = useState<string | null>(null);

  async function submit() {
    const parsed = importZoneInput.safeParse({ zoneId, zonefile });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? "Check the zonefile.");
      return;
    }
    setError(null);
    setOpen(false);
    await onImport(zonefile);
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (next) {
          setZonefile("");
          setError(null);
        }
      }}
      trigger={
        <Button variant="secondary">
          <Upload />
          Import zonefile
        </Button>
      }
      title="Import zonefile"
      description="Replaces all records except SOA and the zone's own NS records. Records missing from the file are deleted."
      size="lg"
    >
      <form
        noValidate
        className="flex flex-col gap-4"
        onSubmit={(event) => {
          event.preventDefault();
          void submit();
        }}
      >
        <Field
          label="Zonefile"
          hint="BIND format, e.g. www 3600 IN A 192.0.2.1"
          error={error}
        >
          <Textarea
            mono
            spellCheck={false}
            rows={12}
            value={zonefile}
            onChange={(event) => setZonefile(event.target.value)}
          />
        </Field>
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button variant="ghost" onClick={() => setOpen(false)}>
            Cancel
          </Button>
          <Button type="submit" variant="primary">
            Review import
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
