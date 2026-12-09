import { useState } from "react";
import { revalidateLogic, useForm } from "@tanstack/react-form";
import { useQueryClient } from "@tanstack/react-query";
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
import { useT } from "~/features/i18n/use-t";
import { resourceNameSchema } from "~/features/networks/networks";
import { PlanConfirmDialog } from "~/features/operations/components/PlanConfirmDialog";
import { usePlannedChange } from "~/features/operations/components/use-planned-change";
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
  const t = useT();
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const change = usePlannedChange(trpc.firewalls, {
    onExecuted: async ({ result }) => {
      await queryClient.invalidateQueries({
        queryKey: trpc.firewalls.list.queryKey(),
      });
      const created = result as { id: string; name: string } | null;
      toast.success(t("firewalls.created", { name: created?.name ?? "" }));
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
            {t("firewalls.createFirewallDialog.createFirewall")}
          </Button>
        }
        title={t("firewalls.createFirewallDialog.createFirewall")}
        description={t(
          "firewalls.createFirewallDialog.inboundTrafficIsAllowed",
        )}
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
              <Field
                label={t("firewalls.createFirewallDialog.name")}
                error={field.state.meta.errors}
              >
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
              {t("firewalls.createFirewallDialog.cancel")}
            </Button>
            <form.Subscribe selector={(state) => state.isSubmitting}>
              {(submitting) => (
                <Button type="submit" variant="primary" loading={submitting}>
                  {t("firewalls.createFirewallDialog.createFirewall")}
                </Button>
              )}
            </form.Subscribe>
          </div>
        </form>
      </Dialog>
      <PlanConfirmDialog
        change={change}
        confirmLabel={t("firewalls.createFirewallDialog.createFirewall")}
      />
    </>
  );
}
