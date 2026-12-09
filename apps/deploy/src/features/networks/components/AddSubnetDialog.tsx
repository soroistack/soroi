import { useState } from "react";
import { revalidateLogic, useForm } from "@tanstack/react-form";
import { Plus } from "lucide-react";
import { z } from "zod/v4";
import { useT } from "~/features/i18n/use-t";
import { nextFreeSubnet } from "~/features/networks/ip-ranges";
import {
  NETWORK_ZONES,
  subnetOutsideReason,
  subnetRangeSchema,
} from "~/features/networks/networks";
import { Button } from "~/ui/Button";
import { Dialog } from "~/ui/Dialog";
import { Field } from "~/ui/Field";
import { Input } from "~/ui/Input";
import { Select } from "~/ui/Select";

type Zone = (typeof NETWORK_ZONES)[number];

interface AddSubnetDialogProps {
  networkRange: string;
  subnetRanges: string[];
  // Resolves true when the subnet was added.
  onAdd: (input: { networkZone: Zone; ipRange: string }) => Promise<boolean>;
}

export function AddSubnetDialog({
  networkRange,
  subnetRanges,
  onAdd,
}: AddSubnetDialogProps) {
  const t = useT();
  const [open, setOpen] = useState(false);
  const schema = z.object({
    networkZone: z.enum(NETWORK_ZONES),
    ipRange: subnetRangeSchema.superRefine((value, ctx) => {
      const reason = subnetOutsideReason(networkRange, value.trim());
      if (reason) ctx.addIssue({ code: "custom", message: reason });
    }),
  });
  const suggestion = () => nextFreeSubnet(networkRange, subnetRanges) ?? "";
  const form = useForm({
    defaultValues: { networkZone: "eu-central" as Zone, ipRange: suggestion() },
    validationLogic: revalidateLogic(),
    validators: { onDynamic: schema },
    onSubmit: async ({ value }) => {
      if (
        await onAdd({
          networkZone: value.networkZone,
          ipRange: value.ipRange.trim(),
        })
      ) {
        setOpen(false);
      }
    },
  });

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (next)
          form.reset({ networkZone: "eu-central", ipRange: suggestion() });
      }}
      trigger={
        <Button size="sm">
          <Plus />
          {t("networks.addSubnetDialog.addSubnet")}
        </Button>
      }
      title={t("networks.addSubnetDialog.addSubnet")}
      description={t("networks.addSubnetDialog.description", {
        range: networkRange,
      })}
    >
      <form
        noValidate
        className="flex flex-col gap-4"
        onSubmit={(event) => {
          event.preventDefault();
          void form.handleSubmit();
        }}
      >
        <form.Field name="networkZone">
          {(field) => (
            <Field label={t("networks.addSubnetDialog.networkZone")}>
              <Select
                name={field.name}
                items={NETWORK_ZONES.map((zone) => ({
                  value: zone,
                  label: zone,
                }))}
                value={field.state.value}
                onValueChange={(next) => field.handleChange(next)}
              />
            </Field>
          )}
        </form.Field>
        <form.Field name="ipRange">
          {(field) => (
            <Field
              label={t("networks.addSubnetDialog.ipRange")}
              hint={t("networks.addSubnetDialog.itMustNotOverlap")}
              error={field.state.meta.errors.map((issue) => issue?.message)}
            >
              <Input
                name={field.name}
                mono
                autoComplete="off"
                spellCheck={false}
                value={field.state.value}
                onBlur={field.handleBlur}
                onChange={(event) => field.handleChange(event.target.value)}
              />
            </Field>
          )}
        </form.Field>
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button variant="ghost" onClick={() => setOpen(false)}>
            {t("networks.addSubnetDialog.cancel")}
          </Button>
          <form.Subscribe selector={(state) => state.isSubmitting}>
            {(submitting) => (
              <Button type="submit" variant="primary" loading={submitting}>
                {t("networks.addSubnetDialog.addSubnet")}
              </Button>
            )}
          </form.Subscribe>
        </div>
      </form>
    </Dialog>
  );
}
