import type { ContactProblems } from "~/features/domains/domains";
import { useState } from "react";
import {
  useMutation,
  useQueryClient,
  useSuspenseQuery,
} from "@tanstack/react-query";
import { toast } from "sonner";
import { DomainContactFields } from "~/features/domains/components/DomainContactFields";
import {
  contactFormValues,
  validateContactForm,
} from "~/features/domains/domains";
import { useTRPC } from "~/platform/trpc-client";
import { Alert } from "~/ui/Alert";
import { Button } from "~/ui/Button";
import { Dialog } from "~/ui/Dialog";

// Edits the workspace's domain owner details outside the buy dialog, e.g. from "Set up a project".
export function DomainContactDialog({ tlds }: { tlds: readonly string[] }) {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const { data: saved } = useSuspenseQuery(trpc.domains.contact.queryOptions());
  const save = useMutation(trpc.domains.saveContact.mutationOptions());
  const [open, setOpen] = useState(false);
  const [values, setValues] = useState(() => contactFormValues(saved));
  const [problems, setProblems] = useState<ContactProblems>({});

  async function submit() {
    const checked = validateContactForm(values, tlds);
    if (!checked.ok) {
      setProblems(checked.problems);
      return;
    }
    setProblems({});
    await save.mutateAsync(checked.contact);
    await queryClient.invalidateQueries({
      queryKey: trpc.domains.contact.queryKey(),
    });
    toast.success("Owner details saved.");
    setOpen(false);
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (next) setValues(contactFormValues(saved));
      }}
      size="lg"
      trigger={
        <Button size="sm" variant={saved ? "ghost" : "secondary"}>
          {saved
            ? `Owner: ${saved.organisation ?? saved.name}`
            : "Add owner details"}
        </Button>
      }
      title="Domain owner"
      description="Domains are registered in this name."
    >
      <form
        noValidate
        className="flex flex-col gap-5"
        onSubmit={(event) => {
          event.preventDefault();
          void submit().catch(() => undefined);
        }}
      >
        <DomainContactFields
          values={values}
          onChange={setValues}
          problems={problems}
          tlds={tlds}
        />
        {save.error ? <Alert>{save.error.message}</Alert> : null}
        <div className="flex justify-end gap-2">
          <Button variant="ghost" onClick={() => setOpen(false)}>
            Cancel
          </Button>
          <Button type="submit" variant="primary" loading={save.isPending}>
            Save
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
