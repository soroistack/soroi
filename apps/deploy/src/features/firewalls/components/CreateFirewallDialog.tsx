import { useState } from "react";
import { revalidateLogic, useForm } from "@tanstack/react-form";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { Plus } from "lucide-react";
import { toast } from "sonner";
import { RuleEditor } from "~/features/firewalls/components/RuleEditor";
import { RULE_PRESETS } from "~/features/firewalls/firewalls";
import {
  draftToRule,
  firstDraftError,
  ruleToDraft,
} from "~/features/firewalls/rule-drafts";
import { PlanConfirmDialog } from "~/features/networks/components/PlanConfirmDialog";
import { usePlannedChange } from "~/features/networks/components/use-planned-change";
import { resourceNameSchema } from "~/features/networks/networks";
import { useTRPC } from "~/platform/trpc-client";
import { Button } from "~/ui/Button";
import { Dialog } from "~/ui/Dialog";
import { Field } from "~/ui/Field";
import { Input } from "~/ui/Input";

function sshRules() {
  return (RULE_PRESETS.find((preset) => preset.key === "ssh")?.rules ?? []).map(
    ruleToDraft,
  );
}

export function CreateFirewallDialog({
  variant = "primary",
}: {
  variant?: "primary" | "secondary";
}) {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const plan = useMutation(trpc.firewalls.plan.mutationOptions());
  const change = usePlannedChange({
    plan: plan.mutateAsync,
    onExecuted: async ({ result }) => {
      await queryClient.invalidateQueries({
        queryKey: trpc.firewalls.list.queryKey(),
      });
      const created = result as { id: string; name: string } | null;
      toast.success(`Firewall "${created?.name ?? ""}" created.`);
      setOpen(false);
      if (created) {
        await navigate({
          to: "/firewalls/$firewallId",
          params: { firewallId: created.id },
        });
      }
    },
  });
  const form = useForm({
    defaultValues: { name: "", rules: sshRules() },
    validationLogic: revalidateLogic(),
    onSubmit: async ({ value }) => {
      await change.start({
        operation: "firewall.create",
        input: { name: value.name.trim(), rules: value.rules.map(draftToRule) },
      });
    },
  });

  return (
    <>
      <Dialog
        open={open}
        size="lg"
        onOpenChange={(next) => {
          setOpen(next);
          if (next) form.reset({ name: "", rules: sshRules() });
        }}
        trigger={
          <Button variant={variant}>
            <Plus />
            Create firewall
          </Button>
        }
        title="Create firewall"
        description="Inbound traffic is allowed only where a rule allows it. Outbound mail ports 25 and 465 stay blocked. Free."
      >
        <form
          noValidate
          className="flex flex-col gap-4"
          onSubmit={(event) => {
            event.preventDefault();
            void form.handleSubmit();
          }}
        >
          <form.Field
            name="name"
            validators={{
              onDynamic: ({ value }) => {
                const parsed = resourceNameSchema.safeParse(value);
                return parsed.success
                  ? undefined
                  : parsed.error.issues[0]?.message;
              },
            }}
          >
            {(field) => (
              <Field label="Name" error={field.state.meta.errors}>
                <Input
                  name={field.name}
                  autoComplete="off"
                  placeholder="web"
                  value={field.state.value}
                  onBlur={field.handleBlur}
                  onChange={(event) => field.handleChange(event.target.value)}
                />
              </Field>
            )}
          </form.Field>
          <form.Field
            name="rules"
            validators={{ onDynamic: ({ value }) => firstDraftError(value) }}
          >
            {(field) => (
              <RuleEditor
                rules={field.state.value}
                onChange={(rules) => field.handleChange(rules)}
                showErrors={
                  field.state.meta.isTouched ||
                  form.state.submissionAttempts > 0
                }
              />
            )}
          </form.Field>
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <Button variant="ghost" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <form.Subscribe selector={(state) => state.isSubmitting}>
              {(submitting) => (
                <Button type="submit" variant="primary" loading={submitting}>
                  Create firewall
                </Button>
              )}
            </form.Subscribe>
          </div>
        </form>
      </Dialog>
      {change.planned ? (
        <PlanConfirmDialog
          plan={change.planned}
          confirmLabel="Create firewall"
          onConfirm={change.run}
          onClose={change.close}
        />
      ) : null}
    </>
  );
}
