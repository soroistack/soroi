import { useState } from "react";
import { revalidateLogic, useForm } from "@tanstack/react-form";
import { useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { Plus } from "lucide-react";
import { toast } from "sonner";
import { z } from "zod/v4";
import { zoneNameSchema } from "~/features/dns/dns";
import { PlanConfirmDialog } from "~/features/operations/components/PlanConfirmDialog";
import { usePlannedChange } from "~/features/operations/components/use-planned-change";
import { useTRPC } from "~/platform/trpc-client";
import { Button } from "~/ui/Button";
import { Dialog } from "~/ui/Dialog";
import { Field } from "~/ui/Field";
import { Input } from "~/ui/Input";

const formSchema = z.object({ name: zoneNameSchema });

export function CreateZoneDialog({
  variant = "primary",
}: {
  variant?: "primary" | "secondary";
}) {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const change = usePlannedChange(trpc.dns, {
    onExecuted: async ({ result }) => {
      await queryClient.invalidateQueries({
        queryKey: trpc.dns.list.queryKey(),
      });
      const created = result as { id: string; name: string } | null;
      toast.success(`Zone ${created?.name ?? ""} created.`);
      setOpen(false);
      form.reset();
      if (created) {
        await navigate({
          to: "/domains/$zoneId",
          params: { zoneId: created.id },
        });
      }
    },
  });
  const form = useForm({
    defaultValues: { name: "" },
    validationLogic: revalidateLogic(),
    validators: { onDynamic: formSchema },
    onSubmit: async ({ value }) => {
      await change.start({
        operation: "zone.create",
        input: { name: value.name.trim() },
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
            Add a domain you own
          </Button>
        }
        title="Add a domain you own"
        description="Orbit hosts the DNS records of a domain you own. Free. Point the domain's nameservers to Orbit afterwards."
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
                label="Domain"
                hint="The registered domain, without www."
                error={field.state.meta.errors.map((issue) => issue?.message)}
              >
                <Input
                  name={field.name}
                  mono
                  autoComplete="off"
                  spellCheck={false}
                  placeholder="example.com"
                  value={field.state.value}
                  onBlur={field.handleBlur}
                  onChange={(event) => field.handleChange(event.target.value)}
                />
              </Field>
            )}
          </form.Field>
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <Button variant="ghost" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <form.Subscribe selector={(state) => state.isSubmitting}>
              {(submitting) => (
                <Button type="submit" variant="primary" loading={submitting}>
                  Add domain
                </Button>
              )}
            </form.Subscribe>
          </div>
        </form>
      </Dialog>
      <PlanConfirmDialog change={change} confirmLabel="Add domain" />
    </>
  );
}
