import type { PlanCost } from "~/features/operations/operations";
import { useState } from "react";
import { revalidateLogic, useForm } from "@tanstack/react-form";
import {
  useMutation,
  useQueryClient,
  useSuspenseQuery,
} from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { Plus } from "lucide-react";
import { toast } from "sonner";
import { z } from "zod/v4";
import { LOCATIONS } from "~/features/locations/locations";
import { PlanSummary } from "~/features/volumes/components/PlanSummary";
import { VolumePrice } from "~/features/volumes/components/VolumePrice";
import {
  createVolumeInput,
  MAX_VOLUME_GB,
  MIN_VOLUME_GB,
  VOLUME_FORMATS,
} from "~/features/volumes/volumes";
import { useTRPC } from "~/platform/trpc-client";
import { Alert } from "~/ui/Alert";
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

function messageOf(error: unknown, fallback: string) {
  return error instanceof Error ? error.message : fallback;
}

interface PendingPlan {
  id: string;
  effects: string[];
  cost: PlanCost;
}

export function CreateVolumeDialog() {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const { data: servers } = useSuspenseQuery(
    trpc.volumes.attachTargets.queryOptions(),
  );
  const [open, setOpen] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [pending, setPending] = useState<PendingPlan | null>(null);
  const plan = useMutation(trpc.volumes.plan.mutationOptions());
  const confirm = useMutation(trpc.volumes.confirm.mutationOptions());
  const reject = useMutation(trpc.operations.reject.mutationOptions());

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
      setFormError(null);
      try {
        const planned = await plan.mutateAsync({
          operation: "volume.create",
          input: {
            ...value,
            name: value.name.trim(),
            serverId: value.serverId === "" ? undefined : value.serverId,
          },
        });
        if (planned.decision.outcome === "reject") {
          setFormError(planned.decision.reason);
          return;
        }
        setPending({
          id: planned.plan.id,
          effects: planned.plan.effects,
          cost: planned.plan.cost,
        });
      } catch (error) {
        setFormError(messageOf(error, "Orbit could not plan the volume."));
      }
    },
  });

  function close() {
    if (pending) reject.mutate({ planId: pending.id });
    setPending(null);
    setFormError(null);
    setOpen(false);
  }

  async function runPlan(planId: string) {
    setFormError(null);
    let volumeId: string | null = null;
    try {
      const executed = await confirm.mutateAsync({ planId });
      const result = z.object({ id: z.string() }).safeParse(executed.result);
      volumeId = result.success ? result.data.id : null;
    } catch (error) {
      setFormError(messageOf(error, "Creating the volume failed."));
      return;
    }
    setPending(null);
    setOpen(false);
    form.reset();
    await queryClient.invalidateQueries({
      queryKey: trpc.volumes.list.queryKey(),
    });
    toast.success("Volume created.");
    if (volumeId) {
      await navigate({
        to: "/volumes/$volumeId",
        params: { volumeId },
      });
    }
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => (next ? setOpen(true) : close())}
      trigger={
        <Button variant="primary">
          <Plus />
          Create volume
        </Button>
      }
      title={pending ? "Confirm new volume" : "Create volume"}
      description={
        pending
          ? "This happens when you confirm:"
          : "Block storage that you attach to a server in the same location."
      }
    >
      {pending ? (
        <div className="flex flex-col gap-5">
          <PlanSummary effects={pending.effects} cost={pending.cost} />
          {formError ? <Alert>{formError}</Alert> : null}
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <Button
              variant="ghost"
              onClick={() => {
                reject.mutate({ planId: pending.id });
                setPending(null);
              }}
            >
              Back
            </Button>
            <Button
              variant="primary"
              loading={confirm.isPending}
              onClick={() => void runPlan(pending.id)}
            >
              Create volume
            </Button>
          </div>
        </div>
      ) : (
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
          {formError ? <Alert>{formError}</Alert> : null}
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <Button variant="ghost" onClick={close}>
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
      )}
    </Dialog>
  );
}
