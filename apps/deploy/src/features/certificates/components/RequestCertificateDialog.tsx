import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { BadgeCheck } from "lucide-react";
import { createManagedCertificateInput } from "~/features/certificates/certificates";
import { prefetchOnIntent } from "~/platform/prefetch-on-intent";
import { useTRPC } from "~/platform/trpc-client";
import { Button } from "~/ui/Button";
import { Dialog } from "~/ui/Dialog";
import { Field } from "~/ui/Field";
import { Input } from "~/ui/Input";
import { Textarea } from "~/ui/Textarea";

interface RequestCertificateDialogProps {
  variant?: "primary" | "secondary";
  onRequest: (input: {
    name: string;
    domainNames: string[];
  }) => Promise<boolean>;
}

export function RequestCertificateDialog({
  variant = "primary",
  onRequest,
}: RequestCertificateDialogProps) {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [domains, setDomains] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  // client-query: dialog data. The trigger prefetches it on intent, so the dialog opens
  // filled. It loads here only when the click comes first.
  const zones = useQuery({ ...trpc.dns.list.queryOptions(), enabled: open });

  async function submit() {
    const parsed = createManagedCertificateInput.safeParse({
      name,
      domainNames: domains.split(/[\s,]+/).filter(Boolean),
    });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? "Check the domains.");
      return;
    }
    setError(null);
    setSaving(true);
    try {
      if (await onRequest(parsed.data)) setOpen(false);
    } finally {
      setSaving(false);
    }
  }

  const zoneNames = zones.data?.map((zone) => zone.name) ?? [];

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (next) {
          setName("");
          setDomains("");
          setError(null);
        }
      }}
      trigger={
        <Button
          variant={variant}
          {...prefetchOnIntent(
            () => void queryClient.prefetchQuery(trpc.dns.list.queryOptions()),
          )}
        >
          <BadgeCheck />
          Request certificate
        </Button>
      }
      title="Request a Let's Encrypt certificate"
      description="Free, and it renews by itself. Each domain must be in one of your DNS zones, and the zone must be delegated to Orbit."
    >
      <form
        noValidate
        className="flex flex-col gap-4"
        onSubmit={(event) => {
          event.preventDefault();
          void submit();
        }}
      >
        <Field label="Name">
          <Input
            autoComplete="off"
            placeholder="shop"
            value={name}
            onChange={(event) => setName(event.target.value)}
          />
        </Field>
        <Field
          label="Domains"
          hint={
            zoneNames.length > 0
              ? `One per line. Your zones: ${zoneNames.join(", ")}.`
              : "One per line. Add a DNS zone for the domain first."
          }
          error={error}
        >
          <Textarea
            mono
            spellCheck={false}
            placeholder={"example.com\n*.example.com"}
            value={domains}
            onChange={(event) => setDomains(event.target.value)}
          />
        </Field>
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button variant="ghost" onClick={() => setOpen(false)}>
            Cancel
          </Button>
          <Button type="submit" variant="primary" loading={saving}>
            Request certificate
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
