import { useState } from "react";
import { revalidateLogic, useForm } from "@tanstack/react-form";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { Plus } from "lucide-react";
import { toast } from "sonner";
import { z } from "zod/v4";
import { PlanConfirmDialog } from "~/features/networks/components/PlanConfirmDialog";
import { usePlannedChange } from "~/features/networks/components/use-planned-change";
import { firstSubnet } from "~/features/networks/ip-ranges";
import {
  NETWORK_ZONES,
  networkRangeSchema,
  resourceNameSchema,
  subnetRangeSchema,
} from "~/features/networks/networks";
import { useTRPC } from "~/platform/trpc-client";
import { Button } from "~/ui/Button";
import { Dialog } from "~/ui/Dialog";
import { Field } from "~/ui/Field";
import { Input } from "~/ui/Input";
import { Select } from "~/ui/Select";

const formSchema = z.object({
  name: resourceNameSchema,
  ipRange: networkRangeSchema,
  networkZone: z.enum(NETWORK_ZONES),
  subnetIpRange: z.literal("").or(subnetRangeSchema),
});

export function CreateNetworkDialog({
  variant = "primary",
}: {
  variant?: "primary" | "secondary";
}) {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const plan = useMutation(trpc.networks.plan.mutationOptions());
  const change = usePlannedChange({
    plan: plan.mutateAsync,
    onExecuted: async ({ result }) => {
      await queryClient.invalidateQueries({
        queryKey: trpc.networks.list.queryKey(),
      });
      const created = result as { id: string; name: string } | null;
      toast.success(`Network "${created?.name ?? ""}" created.`);
      setOpen(false);
      form.reset();
      if (created) {
        await navigate({
          to: "/networks/$networkId",
          params: { networkId: created.id },
        });
      }
    },
  });
  const form = useForm({
    defaultValues: {
      name: "",
      ipRange: "10.0.0.0/16",
      networkZone: "eu-central" as (typeof NETWORK_ZONES)[number],
      subnetIpRange: "",
    },
    validationLogic: revalidateLogic(),
    validators: { onDynamic: formSchema },
    onSubmit: async ({ value }) => {
      await change.start({
        operation: "network.create",
        input: {
          name: value.name.trim(),
          ipRange: value.ipRange.trim(),
          networkZone: value.networkZone,
          subnetIpRange: value.subnetIpRange.trim() || undefined,
        },
      });
    },
  });

  return (
    <>
      <Dialog
        open={open}
        onOpenChange={setOpen}
        trigger={
          <Button variant={variant}>
            <Plus />
            Create network
          </Button>
        }
        title="Create network"
        description="A private network lets your servers talk to each other without the public internet. Free."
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
                  placeholder="backend"
                  value={field.state.value}
                  onBlur={field.handleBlur}
                  onChange={(event) => field.handleChange(event.target.value)}
                />
              </Field>
            )}
          </form.Field>
          <form.Field name="ipRange">
            {(field) => (
              <Field
                label="IP range"
                hint="A private range from /8 to /24, inside 10.0.0.0/8, 172.16.0.0/12 or 192.168.0.0/16."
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
          <form.Field name="networkZone">
            {(field) => (
              <Field
                label="Network zone"
                hint="Servers in this zone can join the first subnet."
              >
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
          <form.Subscribe selector={(state) => state.values.ipRange}>
            {(ipRange) => (
              <form.Field name="subnetIpRange">
                {(field) => (
                  <Field
                    label="First subnet"
                    hint="Optional. Defaults to the first /24 of the range."
                    error={field.state.meta.errors.map(
                      (issue) => issue?.message,
                    )}
                  >
                    <Input
                      name={field.name}
                      mono
                      autoComplete="off"
                      spellCheck={false}
                      placeholder={firstSubnet(ipRange.trim()) ?? "10.0.0.0/24"}
                      value={field.state.value}
                      onBlur={field.handleBlur}
                      onChange={(event) =>
                        field.handleChange(event.target.value)
                      }
                    />
                  </Field>
                )}
              </form.Field>
            )}
          </form.Subscribe>
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <Button variant="ghost" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <form.Subscribe selector={(state) => state.isSubmitting}>
              {(submitting) => (
                <Button type="submit" variant="primary" loading={submitting}>
                  Create network
                </Button>
              )}
            </form.Subscribe>
          </div>
        </form>
      </Dialog>
      {change.planned ? (
        <PlanConfirmDialog
          plan={change.planned}
          confirmLabel="Create network"
          onConfirm={change.run}
          onClose={change.close}
        />
      ) : null}
    </>
  );
}
