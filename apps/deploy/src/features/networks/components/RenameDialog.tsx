import { useState } from "react";
import { revalidateLogic, useForm } from "@tanstack/react-form";
import { Pencil } from "lucide-react";
import { z } from "zod/v4";
import { useT } from "~/features/i18n/use-t";
import { resourceNameSchema } from "~/features/networks/networks";
import { Button } from "~/ui/Button";
import { Dialog } from "~/ui/Dialog";
import { Field } from "~/ui/Field";
import { Input } from "~/ui/Input";

interface RenameDialogProps {
  // What is renamed, e.g. "network". Used in the title and button.
  noun: string;
  currentName: string;
  // Resolves true when the rename ran.
  onRename: (name: string) => Promise<boolean>;
}

const schema = z.object({ name: resourceNameSchema });

export function RenameDialog({
  noun,
  currentName,
  onRename,
}: RenameDialogProps) {
  const t = useT();
  const [open, setOpen] = useState(false);
  const form = useForm({
    defaultValues: { name: currentName },
    validationLogic: revalidateLogic(),
    validators: { onDynamic: schema },
    onSubmit: async ({ value }) => {
      if (await onRename(value.name.trim())) setOpen(false);
    },
  });

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (next) form.reset({ name: currentName });
      }}
      trigger={
        <Button variant="ghost">
          <Pencil />
          {t("networks.renameDialog.rename")}
        </Button>
      }
      title={`Rename ${noun}`}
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
              label={t("networks.renameDialog.name")}
              error={field.state.meta.errors.map((issue) => issue?.message)}
            >
              <Input
                name={field.name}
                autoComplete="off"
                value={field.state.value}
                onBlur={field.handleBlur}
                onChange={(event) => field.handleChange(event.target.value)}
              />
            </Field>
          )}
        </form.Field>
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button variant="ghost" onClick={() => setOpen(false)}>
            {t("networks.renameDialog.cancel")}
          </Button>
          <form.Subscribe selector={(state) => state.isSubmitting}>
            {(submitting) => (
              <Button type="submit" variant="primary" loading={submitting}>
                {t("networks.renameDialog.rename2", { noun })}
              </Button>
            )}
          </form.Subscribe>
        </div>
      </form>
    </Dialog>
  );
}
