import type { IpKind, IpPrices } from "~/features/ips/ip-types";
import type { IpType } from "~/features/ips/ips";
import type { LocationCode } from "~/features/locations/locations";
import { useState } from "react";
import { revalidateLogic, useForm } from "@tanstack/react-form";
import { Plus } from "lucide-react";
import { z } from "zod/v4";
import { formatCents } from "~/features/billing/format-money";
import { IP_TYPES, ipTypeLabel } from "~/features/ips/ips";
import { resourceNameSchema } from "~/features/networks/networks";
import { Button } from "~/ui/Button";
import { Dialog } from "~/ui/Dialog";
import { Field } from "~/ui/Field";
import { Input } from "~/ui/Input";
import { Select } from "~/ui/Select";
import { Switch } from "~/ui/Switch";

type PlanInput =
  | {
      operation: "primary_ip.create";
      input: {
        name: string;
        type: IpType;
        location: LocationCode;
        autoDelete: boolean;
      };
    }
  | {
      operation: "floating_ip.create";
      input: {
        name: string;
        type: IpType;
        homeLocation: LocationCode;
        description?: string;
      };
    };

interface CreateIpDialogProps {
  kind: IpKind;
  prices: IpPrices;
  variant?: "primary" | "secondary";
  // Starts the plan. Resolves true when it ran at once, which paid plans never do.
  onCreate: (input: PlanInput) => Promise<boolean>;
}

const schema = z.object({
  name: resourceNameSchema,
  type: z.enum(IP_TYPES),
  location: z.string().min(1, "Pick a location."),
  autoDelete: z.boolean(),
  description: z.string().max(255, "Use at most 255 characters."),
});

function priceLabel(cents: number | null) {
  return cents === null ? "no price" : `${formatCents(cents)}/mo`;
}

export function CreateIpDialog({
  kind,
  prices,
  variant = "secondary",
  onCreate,
}: CreateIpDialogProps) {
  const [open, setOpen] = useState(false);
  const noun = kind === "primary" ? "primary IP" : "floating IP";
  const form = useForm({
    defaultValues: {
      name: "",
      type: "ipv4" as IpType,
      location: "fsn1",
      autoDelete: false,
      description: "",
    },
    validationLogic: revalidateLogic(),
    validators: { onDynamic: schema },
    onSubmit: async ({ value }) => {
      const location = prices.find(
        (entry) => entry.location === value.location,
      )?.location;
      if (!location) return;
      const name = value.name.trim();
      setOpen(false);
      await onCreate(
        kind === "primary"
          ? {
              operation: "primary_ip.create",
              input: {
                name,
                type: value.type,
                location,
                autoDelete: value.autoDelete,
              },
            }
          : {
              operation: "floating_ip.create",
              input: {
                name,
                type: value.type,
                homeLocation: location,
                description: value.description.trim() || undefined,
              },
            },
      );
    },
  });

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (next) form.reset();
      }}
      trigger={
        <Button variant={variant}>
          <Plus />
          {kind === "primary" ? "Create primary IP" : "Create floating IP"}
        </Button>
      }
      title={`Create ${noun}`}
      description={
        kind === "primary"
          ? "A public address you can move to a powered-off server in the same location. Billed monthly, excl. VAT."
          : "A public address you can move between servers in one network zone at any time. Billed monthly, excl. VAT."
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
        <form.Field name="name">
          {(field) => (
            <Field
              label="Name"
              error={field.state.meta.errors.map((issue) => issue?.message)}
            >
              <Input
                name={field.name}
                autoComplete="off"
                placeholder={kind === "primary" ? "mail-ip" : "vip"}
                value={field.state.value}
                onBlur={field.handleBlur}
                onChange={(event) => field.handleChange(event.target.value)}
              />
            </Field>
          )}
        </form.Field>
        <form.Field name="type">
          {(field) => (
            <Field label="Type">
              <Select
                name={field.name}
                items={IP_TYPES.map((type) => ({
                  value: type,
                  label: ipTypeLabel(type),
                  detail: type === "ipv6" ? "/64 block" : "one address",
                }))}
                value={field.state.value}
                onValueChange={(next) => field.handleChange(next)}
              />
            </Field>
          )}
        </form.Field>
        <form.Subscribe selector={(state) => state.values.type}>
          {(type) => (
            <form.Field name="location">
              {(field) => (
                <Field
                  label={kind === "primary" ? "Location" : "Home location"}
                  error={field.state.meta.errors.map((issue) => issue?.message)}
                >
                  <Select
                    name={field.name}
                    items={prices.map((entry) => ({
                      value: entry.location,
                      label: `${entry.city} (${entry.location})`,
                      detail: priceLabel(entry[kind][type]),
                      disabled: entry[kind][type] === null,
                    }))}
                    value={field.state.value}
                    onValueChange={(next) => field.handleChange(next)}
                  />
                </Field>
              )}
            </form.Field>
          )}
        </form.Subscribe>
        {kind === "primary" ? (
          <form.Field name="autoDelete">
            {(field) => (
              <Switch
                label="Delete with its server"
                checked={field.state.value}
                onCheckedChange={(checked) => field.handleChange(checked)}
              />
            )}
          </form.Field>
        ) : (
          <form.Field name="description">
            {(field) => (
              <Field
                label="Description"
                hint="Optional."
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
        )}
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button variant="ghost" onClick={() => setOpen(false)}>
            Cancel
          </Button>
          <form.Subscribe selector={(state) => state.isSubmitting}>
            {(submitting) => (
              <Button type="submit" variant="primary" loading={submitting}>
                Review price
              </Button>
            )}
          </form.Subscribe>
        </div>
      </form>
    </Dialog>
  );
}
