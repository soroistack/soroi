import type { RuleDraft } from "~/features/firewalls/rule-drafts";
import { useState } from "react";
import { useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { Link, useNavigate } from "@tanstack/react-router";
import { ShieldMinus, Trash2 } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { toast } from "sonner";
import { ApplyFirewallDialog } from "~/features/firewalls/components/ApplyFirewallDialog";
import { EgressGuardNote } from "~/features/firewalls/components/EgressGuardNote";
import { RuleEditor } from "~/features/firewalls/components/RuleEditor";
import {
  draftToRule,
  firstDraftError,
  ruleToDraft,
} from "~/features/firewalls/rule-drafts";
import { RenameDialog } from "~/features/networks/components/RenameDialog";
import { serverDotStatus } from "~/features/networks/server-status";
import { PlanConfirmDialog } from "~/features/operations/components/PlanConfirmDialog";
import { usePlannedChange } from "~/features/operations/components/use-planned-change";
import { useCanManage } from "~/features/workspaces/components/use-can-manage";
import { useTRPC } from "~/platform/trpc-client";
import { Alert } from "~/ui/Alert";
import { Button } from "~/ui/Button";
import { GlassPanel } from "~/ui/GlassPanel";
import { IconButton } from "~/ui/IconButton";
import { listItem } from "~/ui/motion-presets";
import { PageHeader } from "~/ui/PageHeader";
import { StatusDot } from "~/ui/StatusDot";

const CONFIRM_LABELS: Record<string, string> = {
  "firewall.delete": "Delete firewall",
  "firewall.remove": "Remove firewall",
  "firewall.setRules": "Save rules",
};

function sameRules(a: RuleDraft[], b: RuleDraft[]) {
  const plain = (drafts: RuleDraft[]) =>
    JSON.stringify(drafts.map(draftToRule));
  return plain(a) === plain(b);
}

export function FirewallDetail({ firewallId }: { firewallId: string }) {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const canManage = useCanManage();
  const navigate = useNavigate();
  const { data: firewall } = useSuspenseQuery(
    trpc.firewalls.get.queryOptions({ firewallId }),
  );
  const saved = firewall.rules.map(ruleToDraft);
  const [drafts, setDrafts] = useState<RuleDraft[]>(saved);
  const [touched, setTouched] = useState(false);
  const change = usePlannedChange(trpc.firewalls, {
    onExecuted: async ({ plan: done }) => {
      toast.success(`${done.summary}: done.`);
      if (done.operation === "firewall.delete") {
        await navigate({ to: "/firewalls" });
        queryClient.removeQueries({
          queryKey: trpc.firewalls.get.queryKey({ firewallId }),
        });
        await queryClient.invalidateQueries({
          queryKey: trpc.firewalls.list.queryKey(),
        });
        return;
      }
      await queryClient.invalidateQueries({
        queryKey: trpc.firewalls.pathKey(),
      });
      if (done.operation === "firewall.setRules") setTouched(false);
    },
  });

  // New rules on a server are a destructive change, so a member can ask for them.
  const mayEditRules = canManage || firewall.servers.length > 0;
  const dirty = !sameRules(drafts, saved);
  const draftError = firstDraftError(drafts);

  return (
    <div className="flex flex-col gap-8">
      <PageHeader
        title={firewall.name}
        description={`${firewall.rules.length} ${firewall.rules.length === 1 ? "rule" : "rules"}`}
        meta={`Protects ${firewall.servers.length} ${firewall.servers.length === 1 ? "server" : "servers"}`}
        actions={
          <>
            {canManage ? (
              <RenameDialog
                noun="firewall"
                currentName={firewall.name}
                onRename={(name) =>
                  change.start({
                    operation: "firewall.rename",
                    input: { firewallId, name },
                  })
                }
              />
            ) : null}
            <Button
              variant="danger"
              disabled={change.planning}
              onClick={() =>
                void change.start({
                  operation: "firewall.delete",
                  input: { firewallId },
                })
              }
            >
              <Trash2 />
              Delete firewall
            </Button>
          </>
        }
      />

      <GlassPanel brackets className="flex flex-col gap-4 p-4 sm:p-5">
        <div className="flex items-center justify-between gap-4">
          <h2 className="font-display text-lg font-medium tracking-tight">
            Rules
          </h2>
          <div className="flex gap-2">
            {dirty ? (
              <Button
                size="sm"
                variant="ghost"
                onClick={() => {
                  setDrafts(saved);
                  setTouched(false);
                }}
              >
                Discard changes
              </Button>
            ) : null}
            {mayEditRules ? (
              <Button
                size="sm"
                variant="primary"
                disabled={!dirty}
                loading={change.planning}
                onClick={() => {
                  setTouched(true);
                  if (draftError) return;
                  void change.start({
                    operation: "firewall.setRules",
                    input: { firewallId, rules: drafts.map(draftToRule) },
                  });
                }}
              >
                Save rules
              </Button>
            ) : null}
          </div>
        </div>
        <fieldset disabled={!mayEditRules}>
          <RuleEditor
            rules={drafts}
            onChange={(next) => {
              setDrafts(next);
              setTouched(true);
            }}
            showErrors={touched}
          />
        </fieldset>
      </GlassPanel>

      <section
        className="flex flex-col gap-3"
        aria-labelledby="servers-heading"
      >
        <div className="flex items-center justify-between gap-4">
          <h2
            id="servers-heading"
            className="font-display text-lg font-medium tracking-tight"
          >
            Applied to
          </h2>
          {canManage ? (
            <ApplyFirewallDialog
              candidates={firewall.candidates}
              onApply={(serverIds) =>
                change.start({
                  operation: "firewall.apply",
                  input: { firewallId, serverIds },
                })
              }
            />
          ) : null}
        </div>
        <GlassPanel>
          <ul className="divide-line divide-y">
            <AnimatePresence initial={false}>
              {firewall.servers.map((server) => (
                <motion.li
                  key={server.id}
                  layout
                  variants={listItem}
                  initial="hidden"
                  animate="visible"
                  exit="exit"
                  className="flex flex-wrap items-center gap-x-6 gap-y-1 px-4 py-3 sm:px-5"
                >
                  <span className="flex min-w-40 items-center gap-2">
                    <StatusDot status={serverDotStatus(server.status)} />
                    <Link
                      to="/servers/$serverId"
                      params={{ serverId: server.id }}
                      className="text-fg hover:text-ion text-sm transition-colors"
                    >
                      {server.name}
                    </Link>
                  </span>
                  <span className="text-fg-muted font-mono text-sm">
                    {server.location}
                  </span>
                  <span className="text-fg-muted text-sm">
                    {server.firewallCount}{" "}
                    {server.firewallCount === 1 ? "firewall" : "firewalls"}
                  </span>
                  <IconButton
                    size="sm"
                    className="ml-auto"
                    label={`Remove firewall from ${server.name}`}
                    icon={<ShieldMinus />}
                    disabled={change.planning}
                    onClick={() =>
                      void change.start({
                        operation: "firewall.remove",
                        input: { firewallId, serverIds: [server.id] },
                      })
                    }
                  />
                </motion.li>
              ))}
            </AnimatePresence>
            {firewall.servers.length === 0 ? (
              <li className="text-fg-muted px-5 py-4 text-sm">
                Not applied to any server yet.
              </li>
            ) : null}
          </ul>
          <div className="border-line border-t px-4 py-3 sm:px-5">
            <EgressGuardNote />
          </div>
        </GlassPanel>
        {firewall.servers.length > 0 && dirty ? (
          <Alert tone="info">
            Saved rules apply at once to every server listed here.
          </Alert>
        ) : null}
      </section>

      <PlanConfirmDialog
        change={change}
        confirmLabel={(plan) => CONFIRM_LABELS[plan.operation] ?? "Confirm"}
      />
    </div>
  );
}
