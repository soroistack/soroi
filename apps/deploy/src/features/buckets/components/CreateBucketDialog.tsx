import { useState } from "react";
import { revalidateLogic, useForm } from "@tanstack/react-form";
import { useQueryClient } from "@tanstack/react-query";
import { Plus } from "lucide-react";
import { toast } from "sonner";
import {
  BUCKET_LOCATIONS,
  bucketLocationLabel,
  createBucketInput,
} from "~/features/buckets/buckets";
import { useT } from "~/features/i18n/use-t";
import { PlanConfirmDialog } from "~/features/operations/components/PlanConfirmDialog";
import { usePlannedChange } from "~/features/operations/components/use-planned-change";
import { useTRPC } from "~/platform/trpc-client";
import { Button } from "~/ui/Button";
import { Dialog } from "~/ui/Dialog";
import { Field } from "~/ui/Field";
import { Input } from "~/ui/Input";
import { Select } from "~/ui/Select";

const LOCATION_ITEMS = BUCKET_LOCATIONS.map((location) => ({
  value: location,
  label: bucketLocationLabel(location),
}));

export function CreateBucketDialog({
  variant = "primary",
}: {
  variant?: "primary" | "secondary";
}) {
  const t = useT();
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);
  const change = usePlannedChange(trpc.buckets, {
    onExecuted: async ({ plan }) => {
      await queryClient.invalidateQueries({ queryKey: trpc.buckets.pathKey() });
      toast.success(t("buckets.created", { name: plan.subject.label }));
      form.reset();
      setOpen(false);
    },
  });
  const form = useForm({
    defaultValues: {
      name: "",
      location: "fsn1" as (typeof BUCKET_LOCATIONS)[number],
    },
    validationLogic: revalidateLogic(),
    validators: { onDynamic: createBucketInput },
    onSubmit: async ({ value }) => {
      await change.start({ operation: "bucket.create", input: value });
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
            {t("buckets.createBucketDialog.createBucket")}
          </Button>
        }
        title={t("buckets.createBucketDialog.createBucket")}
        description={t("buckets.createBucketDialog.aPrivateS3Bucket")}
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
                label={t("buckets.createBucketDialog.name")}
                hint={t("buckets.createBucketDialog.n3To63Lowercase")}
                error={field.state.meta.errors.map((issue) => issue?.message)}
              >
                <Input
                  name={field.name}
                  mono
                  autoComplete="off"
                  spellCheck={false}
                  placeholder="acme-uploads"
                  value={field.state.value}
                  onBlur={field.handleBlur}
                  onChange={(event) => field.handleChange(event.target.value)}
                />
              </Field>
            )}
          </form.Field>
          <form.Field name="location">
            {(field) => (
              <Field
                label={t("buckets.createBucketDialog.location")}
                hint={t("buckets.createBucketDialog.pickTheOneNext")}
              >
                <Select
                  items={LOCATION_ITEMS}
                  value={field.state.value}
                  onValueChange={(location) => field.handleChange(location)}
                />
              </Field>
            )}
          </form.Field>
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <Button variant="ghost" onClick={() => setOpen(false)}>
              {t("buckets.createBucketDialog.cancel")}
            </Button>
            <form.Subscribe selector={(state) => state.isSubmitting}>
              {(submitting) => (
                <Button type="submit" variant="primary" loading={submitting}>
                  {t("buckets.createBucketDialog.createBucket")}
                </Button>
              )}
            </form.Subscribe>
          </div>
        </form>
      </Dialog>
      <PlanConfirmDialog
        change={change}
        confirmLabel={t("buckets.createBucketDialog.createBucket")}
      />
    </>
  );
}
