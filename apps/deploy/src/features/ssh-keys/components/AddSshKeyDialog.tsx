import { useState } from "react";
import { revalidateLogic, useForm } from "@tanstack/react-form";
import { useQueryClient } from "@tanstack/react-query";
import { Plus } from "lucide-react";
import { toast } from "sonner";
import { useT } from "~/features/i18n/use-t";
import { PlanConfirmDialog } from "~/features/operations/components/PlanConfirmDialog";
import { usePlannedChange } from "~/features/operations/components/use-planned-change";
import { createSshKeyInput } from "~/features/ssh-keys/ssh-keys";
import { useTRPC } from "~/platform/trpc-client";
import { Button } from "~/ui/Button";
import { Dialog } from "~/ui/Dialog";
import { Field } from "~/ui/Field";
import { Input } from "~/ui/Input";
import { Textarea } from "~/ui/Textarea";

interface AddSshKeyDialogProps {
  variant?: "primary" | "secondary";
  onAdded?: (id: string) => void;
}

export function AddSshKeyDialog({
  variant = "primary",
  onAdded,
}: AddSshKeyDialogProps) {
  const t = useT();
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);
  const change = usePlannedChange(trpc.sshKeys, {
    onExecuted: async ({ plan, result }) => {
      await queryClient.invalidateQueries({
        queryKey: trpc.sshKeys.list.queryKey(),
      });
      const added = result as { id?: string } | null;
      if (added?.id) onAdded?.(added.id);
      toast.success(t("sshKeys.added", { name: plan.subject.label }));
      form.reset();
      setOpen(false);
    },
  });
  const form = useForm({
    defaultValues: { name: "", publicKey: "" },
    validationLogic: revalidateLogic(),
    validators: { onDynamic: createSshKeyInput },
    onSubmit: async ({ value }) => {
      await change.start({ operation: "ssh_key.create", input: value });
    },
  });

  return (
    <>
      <Dialog
        open={open && !change.planned}
        onOpenChange={setOpen}
        trigger={
          <Button variant={variant}>
            <Plus />
            {t("sshKeys.addSshKeyDialog.addSshKey")}
          </Button>
        }
        title={t("sshKeys.addSshKeyDialog.addSshKey")}
        description={t("sshKeys.addSshKeyDialog.pasteThePublicKey")}
      >
        <form
          noValidate
          className="flex flex-col gap-4"
          onSubmit={(event) => {
            event.preventDefault();
            void form.handleSubmit();
          }}
        >
          <form.Field name="name">
            {(field) => (
              <Field
                label={t("sshKeys.addSshKeyDialog.name")}
                hint={t("sshKeys.addSshKeyDialog.forExampleTheComputer")}
                error={field.state.meta.errors.map((issue) => issue?.message)}
              >
                <Input
                  name={field.name}
                  autoComplete="off"
                  placeholder="laptop"
                  value={field.state.value}
                  onBlur={field.handleBlur}
                  onChange={(event) => field.handleChange(event.target.value)}
                />
              </Field>
            )}
          </form.Field>
          <form.Field name="publicKey">
            {(field) => (
              <Field
                label={t("sshKeys.addSshKeyDialog.publicKey")}
                hint={t("sshKeys.addSshKeyDialog.startsWithSshEd25519")}
                error={field.state.meta.errors.map((issue) => issue?.message)}
              >
                <Textarea
                  name={field.name}
                  mono
                  rows={4}
                  spellCheck={false}
                  autoComplete="off"
                  placeholder={t("sshKeys.addSshKeyDialog.sshEd25519AaaaYou")}
                  value={field.state.value}
                  onBlur={field.handleBlur}
                  onChange={(event) => field.handleChange(event.target.value)}
                />
              </Field>
            )}
          </form.Field>
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <Button variant="ghost" onClick={() => setOpen(false)}>
              {t("sshKeys.addSshKeyDialog.cancel")}
            </Button>
            <form.Subscribe selector={(state) => state.isSubmitting}>
              {(submitting) => (
                <Button type="submit" variant="primary" loading={submitting}>
                  {t("sshKeys.addSshKeyDialog.addSshKey")}
                </Button>
              )}
            </form.Subscribe>
          </div>
        </form>
      </Dialog>
      <PlanConfirmDialog
        change={change}
        confirmLabel={t("sshKeys.addSshKeyDialog.addSshKey")}
      />
    </>
  );
}
