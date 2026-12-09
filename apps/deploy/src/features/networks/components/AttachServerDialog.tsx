import type { NetworkDetailData } from "~/features/networks/network-types";
import { useState } from "react";
import { revalidateLogic, useForm } from "@tanstack/react-form";
import { Link2 } from "lucide-react";
import { z } from "zod/v4";
import { useT } from "~/features/i18n/use-t";
import { useFormat } from "~/features/i18n/use-t";
import { parseIpv4 } from "~/features/networks/ip-ranges";
import { Button } from "~/ui/Button";
import { Dialog } from "~/ui/Dialog";
import { Field } from "~/ui/Field";
import { Input } from "~/ui/Input";
import { Select } from "~/ui/Select";

interface AttachServerDialogProps {
  candidates: NetworkDetailData["candidates"];
  zones: string[];
  // Resolves true when the server was attached.
  onAttach: (input: { serverId: string; ip?: string }) => Promise<boolean>;
}

const schema = z.object({
  serverId: z.string().min(1, "Pick a server."),
  ip: z
    .string()
    .trim()
    .refine(
      (value) => value === "" || parseIpv4(value) !== null,
      "Enter an IPv4 address such as 10.0.0.5.",
    ),
});

export function AttachServerDialog({
  candidates,
  zones,
  onAttach,
}: AttachServerDialogProps) {
  const format = useFormat();
  const t = useT();
  const [open, setOpen] = useState(false);
  const firstAttachable =
    candidates.find((server) => server.canAttach)?.id ?? "";
  const form = useForm({
    defaultValues: { serverId: firstAttachable, ip: "" },
    validationLogic: revalidateLogic(),
    validators: { onDynamic: schema },
    onSubmit: async ({ value }) => {
      const ip = value.ip.trim();
      if (
        await onAttach({
          serverId: value.serverId,
          ip: ip === "" ? undefined : ip,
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
        if (next) form.reset({ serverId: firstAttachable, ip: "" });
      }}
      trigger={
        <Button size="sm" disabled={candidates.length === 0}>
          <Link2 />
          {t("networks.attachServerDialog.attachServer")}
        </Button>
      }
      title={t("networks.attachServerDialog.attachServer")}
      description={
        zones.length
          ? t("networks.attachServerDialog.description", {
              zones: format.list(zones),
            })
          : t("networks.attachServerDialog.descriptionNoZone")
      }
    >
      <form
        noValidate
        className="flex flex-col gap-4"
        onSubmit={(event) => {
          event.preventDefault();
          void form.handleSubmit();
        }}
      >
        <form.Field name="serverId">
          {(field) => (
            <Field
              label={t("networks.attachServerDialog.server")}
              error={field.state.meta.errors.map((issue) => issue?.message)}
            >
              <Select
                name={field.name}
                placeholder={t("networks.attachServerDialog.pickAServer")}
                items={candidates.map((server) => ({
                  value: server.id,
                  label: server.name,
                  detail: server.canAttach
                    ? server.location
                    : `${server.networkZone ?? server.location}: no subnet`,
                  disabled: !server.canAttach,
                }))}
                value={field.state.value || null}
                onValueChange={(next) => field.handleChange(next)}
              />
            </Field>
          )}
        </form.Field>
        <form.Field name="ip">
          {(field) => (
            <Field
              label={t("networks.attachServerDialog.privateIp")}
              hint={t("networks.attachServerDialog.optionalLeaveEmptyAnd")}
              error={field.state.meta.errors.map((issue) => issue?.message)}
            >
              <Input
                name={field.name}
                mono
                autoComplete="off"
                spellCheck={false}
                placeholder="10.0.0.5"
                value={field.state.value}
                onBlur={field.handleBlur}
                onChange={(event) => field.handleChange(event.target.value)}
              />
            </Field>
          )}
        </form.Field>
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button variant="ghost" onClick={() => setOpen(false)}>
            {t("networks.attachServerDialog.cancel")}
          </Button>
          <form.Subscribe selector={(state) => state.isSubmitting}>
            {(submitting) => (
              <Button type="submit" variant="primary" loading={submitting}>
                {t("networks.attachServerDialog.attachServer")}
              </Button>
            )}
          </form.Subscribe>
        </div>
      </form>
    </Dialog>
  );
}
