import { useState } from "react";
import { revalidateLogic, useForm } from "@tanstack/react-form";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Plus } from "lucide-react";
import { toast } from "sonner";
import { createSshKeyInput } from "~/features/ssh-keys/ssh-keys";
import { useTRPC } from "~/platform/trpc-client";
import { Alert } from "~/ui/Alert";
import { Button } from "~/ui/Button";
import { Dialog } from "~/ui/Dialog";
import { Field } from "~/ui/Field";
import { Input } from "~/ui/Input";
import { Textarea } from "~/ui/Textarea";

interface AddSshKeyDialogProps {
  variant?: "primary" | "secondary";
}

export function AddSshKeyDialog({ variant = "primary" }: AddSshKeyDialogProps) {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const plan = useMutation(trpc.sshKeys.plan.mutationOptions());
  const form = useForm({
    defaultValues: { name: "", publicKey: "" },
    validationLogic: revalidateLogic(),
    validators: { onDynamic: createSshKeyInput },
    onSubmit: async ({ value }) => {
      setFormError(null);
      try {
        const planned = await plan.mutateAsync({
          operation: "ssh_key.create",
          input: value,
        });
        if (planned.plan.status !== "executed") {
          setFormError(planned.plan.error ?? "Orbit could not add the key.");
          return;
        }
      } catch (error) {
        setFormError(
          error instanceof Error ? error.message : "Adding failed. Try again.",
        );
        return;
      }
      await queryClient.invalidateQueries({
        queryKey: trpc.sshKeys.list.queryKey(),
      });
      toast.success(`SSH key "${value.name.trim()}" added.`);
      form.reset();
      setOpen(false);
    },
  });

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (!next) setFormError(null);
      }}
      trigger={
        <Button variant={variant}>
          <Plus />
          Add SSH key
        </Button>
      }
      title="Add SSH key"
      description="Paste the public key from your .pub file. Orbit puts it on servers you launch."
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
              label="Name"
              hint="For example, the computer the key is on."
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
              label="Public key"
              hint="Starts with ssh-ed25519, ssh-rsa or ecdsa-sha2-."
              error={field.state.meta.errors.map((issue) => issue?.message)}
            >
              <Textarea
                name={field.name}
                mono
                rows={4}
                spellCheck={false}
                autoComplete="off"
                placeholder="ssh-ed25519 AAAA… you@laptop"
                value={field.state.value}
                onBlur={field.handleBlur}
                onChange={(event) => field.handleChange(event.target.value)}
              />
            </Field>
          )}
        </form.Field>
        {formError ? <Alert>{formError}</Alert> : null}
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button variant="ghost" onClick={() => setOpen(false)}>
            Cancel
          </Button>
          <form.Subscribe selector={(state) => state.isSubmitting}>
            {(submitting) => (
              <Button type="submit" variant="primary" loading={submitting}>
                Add SSH key
              </Button>
            )}
          </form.Subscribe>
        </div>
      </form>
    </Dialog>
  );
}
