import { useState } from "react";
import { revalidateLogic, useForm } from "@tanstack/react-form";
import { useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { Plus } from "lucide-react";
import { toast } from "sonner";
import { z } from "zod/v4";
import { LOCATIONS } from "~/features/locations/locations";
import { PlanConfirmDialog } from "~/features/operations/components/PlanConfirmDialog";
import { usePlannedChange } from "~/features/operations/components/use-planned-change";
import { VolumePrice } from "~/features/volumes/components/VolumePrice";
import {
  createVolumeInput,
  MAX_VOLUME_GB,
  MIN_VOLUME_GB,
  VOLUME_FORMATS,
} from "~/features/volumes/volumes";
import { useTRPC } from "~/platform/trpc-client";
import { Button } from "~/ui/Button";
import { Dialog } from "~/ui/Dialog";
import { Field } from "~/ui/Field";
import { Input } from "~/ui/Input";
import { Select } from "~/ui/Select";
import { Switch } from "~/ui/Switch";

// The server select uses "" for "no server".
const formSchema = createVolumeInput.extend({
  format: z.enum(VOLUME_FORMATS),
  automount: z.boolean(),
  serverId: z.string(),
});

const LOCATION_ITEMS = LOCATIONS.map((location) => ({
  value: location.code,
  label: location.city,
  detail: location.code,
}));

const FORMAT_ITEMS = [
  { value: "ext4", label: "ext4", detail: "Most Linux setups" },
  { value: "xfs", label: "xfs", detail: "Large files" },
  { value: "none", label: "Unformatted", detail: "Format it yourself" },
] as const;

export function CreateVolumeDialog() {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const { data: servers } = useSuspenseQuery(
    trpc.volumes.attachTargets.queryOptions(),
  );
  const [open, setOpen] = useState(false);
  const change = usePlannedChange(trpc.volumes, {
    onExecuted: async ({ result }) => {
      const created = z.object({ id: z.string() }).safeParse(result);
      setOpen(false);
      form.reset();
      await queryClient.invalidateQueries({
        queryKey: trpc.volumes.list.queryKey(),
      });
      toast.success("Volume created.");
      if (created.success) {
        await navigate({
          to: "/volumes/$volumeId",
          params: { volumeId: created.data.id },
        });
      }
    },
  });

  const form = useForm({
    defaultValues: {
      name: "",
      sizeGb: MIN_VOLUME_GB,
      location: "fsn1" as (typeof LOCATIONS)[number]["code"],
      format: "ext4" as (typeof FORMAT_ITEMS)[number]["value"],
      serverId: "",
      automount: true,
    },
    validationLogic: revalidateLogic(),
    validators: { onDynamic: formSchema },
    onSubmit: async ({ value }) => {
      await change.start({
        operation: "volume.create",
        input: {
          ...value,
          name: value.name.trim(),
          serverId: value.serverId === "" ? undefined : value.serverId,
        },
      });
    },
  });

  return (
    <>
      <Dialog
        open={open && !change.planned}
        onOpenChange={setOpen}
        trigger={
          <Button variant="primary">
            <Plus />
            Create volume
          </Button>
        }
        title="Create volume"
        description="Block storage that you attach to a server in the same location."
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
                  placeholder="data"
                  value={field.state.value}
                  onBlur={field.handleBlur}
                  onChange={(event) => field.handleChange(event.target.value)}
                />
              </Field>
            )}
          </form.Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <form.Field name="sizeGb">
              {(field) => (
                <Field
                  label="Size in GB"
                  hint={`${MIN_VOLUME_GB} to ${MAX_VOLUME_GB} GB. Volumes can grow later, not shrink.`}
                  error={field.state.meta.errors.map((issue) => issue?.message)}
                >
                  <Input
                    name={field.name}
                    type="number"
                    inputMode="numeric"
                    mono
                    min={MIN_VOLUME_GB}
                    max={MAX_VOLUME_GB}
                    step={1}
                    value={
                      Number.isNaN(field.state.value) ? "" : field.state.value
                    }
                    onBlur={field.handleBlur}
                    onChange={(event) =>
                      field.handleChange(event.target.valueAsNumber)
                    }
                  />
                </Field>
              )}
            </form.Field>
            <form.Field
              name="location"
              listeners={{
                onChange: () => form.setFieldValue("serverId", ""),
              }}
            >
              {(field) => (
                <Field label="Location">
                  <Select
                    name={field.name}
                    items={LOCATION_ITEMS}
                    value={field.state.value}
                    onValueChange={(value) => field.handleChange(value)}
                  />
                </Field>
              )}
            </form.Field>
          </div>
          <form.Field name="format">
            {(field) => (
              <Field label="File system">
                <Select
                  name={field.name}
                  items={FORMAT_ITEMS}
                  value={field.state.value}
                  onValueChange={(value) => field.handleChange(value)}
                />
              </Field>
            )}
          </form.Field>
          <form.Subscribe selector={(state) => state.values.location}>
            {(location) => {
              const local = servers.filter(
                (server) => server.location === location,
              );
              return (
                <form.Field name="serverId">
                  {(field) => (
                    <Field
                      label="Attach to server"
                      hint={
                        local.length === 0
                          ? "No servers in this location. You can attach the volume later."
                          : "Only servers in the volume's location can use it."
                      }
                    >
                      <Select
                        name={field.name}
                        disabled={local.length === 0}
                        items={[
                          { value: "", label: "Do not attach" },
                          ...local.map((server) => ({
                            value: server.id,
                            label: server.name,
                            detail: server.status,
                          })),
                        ]}
                        value={field.state.value}
                        onValueChange={(value) => field.handleChange(value)}
                      />
                    </Field>
                  )}
                </form.Field>
              );
            }}
          </form.Subscribe>
          <form.Subscribe selector={(state) => state.values.serverId}>
            {(serverId) =>
              serverId === "" ? null : (
                <form.Field name="automount">
                  {(field) => (
                    <Switch
                      label="Mount it on the server under /mnt"
                      checked={field.state.value}
                      onCheckedChange={(checked) => field.handleChange(checked)}
                    />
                  )}
                </form.Field>
              )
            }
          </form.Subscribe>
          <form.Subscribe
            selector={(state) => ({
              sizeGb: state.values.sizeGb,
              location: state.values.location,
            })}
          >
            {(values) => <VolumePrice {...values} />}
          </form.Subscribe>
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <Button variant="ghost" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <form.Subscribe selector={(state) => state.isSubmitting}>
              {(submitting) => (
                <Button type="submit" variant="primary" loading={submitting}>
                  Review volume
                </Button>
              )}
            </form.Subscribe>
          </div>
        </form>
      </Dialog>
      <PlanConfirmDialog change={change} confirmLabel="Create volume" />
    </>
  );
}
