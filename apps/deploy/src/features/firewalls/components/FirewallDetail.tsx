import type { RuleDraft } from "~/features/firewalls/rule-drafts";
import type { MessageKey } from "~/features/i18n/messages";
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
import { useT } from "~/features/i18n/use-t";
import { RenameDialog } from "~/features/networks/components/RenameDialog";
import { serverDotStatus } from "~/features/networks/server-status";
import { PlanConfirmDialog } from "~/features/operations/components/PlanConfirmDialog";
import { usePlannedChange } from "~/features/operations/components/use-planned-change";
import { useTRPC } from "~/platform/trpc-client";
import { Alert } from "~/ui/Alert";
import { Button } from "~/ui/Button";
import { GlassPanel } from "~/ui/GlassPanel";
import { IconButton } from "~/ui/IconButton";
import { listItem } from "~/ui/motion-presets";
import { PageHeader } from "~/ui/PageHeader";
import { StatusDot } from "~/ui/StatusDot";

const CONFIRM_LABELS: Record<string, MessageKey> = {
  "firewall.delete": "firewalls.firewallDetail.deleteFirewall",
  "firewall.remove": "firewalls.firewallDetail.removeFirewall",
  "firewall.setRules": "firewalls.firewallDetail.saveRules",
};

function sameRules(a: RuleDraft[], b: RuleDraft[]) {
  const plain = (drafts: RuleDraft[]) =>
    JSON.stringify(drafts.map(draftToRule));
  return plain(a) === plain(b);
}

export function FirewallDetail({ firewallId }: { firewallId: string }) {
  const t = useT();
  const trpc = useTRPC();
  const queryClient = useQueryClient();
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

  const dirty = !sameRules(drafts, saved);
  const draftError = firstDraftError(drafts);

  return (
    <div className="flex flex-col gap-8">
      <PageHeader
        title={firewall.name}
        description={t("counts.rules", { count: firewall.rules.length })}
        meta={t("firewalls.firewallDetail.protects", {
          count: firewall.servers.length,
        })}
        actions={
          <>
            <RenameDialog
              title={t("firewalls.firewallDetail.renameFirewall")}
              currentName={firewall.name}
              onRename={(name) =>
                change.start({
                  operation: "firewall.rename",
                  input: { firewallId, name },
                })
              }
            />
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
              {t("firewalls.firewallDetail.deleteFirewall")}
            </Button>
          </>
        }
      />

      <GlassPanel brackets className="flex flex-col gap-4 p-4 sm:p-5">
        <div className="flex items-center justify-between gap-4">
          <h2 className="font-display text-lg font-medium tracking-tight">
            {t("firewalls.firewallDetail.rules")}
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
                {t("firewalls.firewallDetail.discardChanges")}
              </Button>
            ) : null}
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
              {t("firewalls.firewallDetail.saveRules")}
            </Button>
          </div>
        </div>
        <RuleEditor
          rules={drafts}
          onChange={(next) => {
            setDrafts(next);
            setTouched(true);
          }}
          showErrors={touched}
        />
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
            {t("firewalls.firewallDetail.appliedTo")}
          </h2>
          <ApplyFirewallDialog
            candidates={firewall.candidates}
            onApply={(serverIds) =>
              change.start({
                operation: "firewall.apply",
                input: { firewallId, serverIds },
              })
            }
          />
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
                    label={t("firewalls.firewallDetail.removeFrom", {
                      server: server.name,
                    })}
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
                {t("firewalls.firewallDetail.notAppliedToAny")}
              </li>
            ) : null}
          </ul>
          <div className="border-line border-t px-4 py-3 sm:px-5">
            <EgressGuardNote />
          </div>
        </GlassPanel>
        {firewall.servers.length > 0 && dirty ? (
          <Alert tone="info">
            {t("firewalls.firewallDetail.savedRulesApplyAt")}
          </Alert>
        ) : null}
      </section>

      <PlanConfirmDialog
        change={change}
        confirmLabel={(plan) => {
          const key = CONFIRM_LABELS[plan.operation];
          return key ? t(key) : t("common.confirm");
        }}
      />
    </div>
  );
}
