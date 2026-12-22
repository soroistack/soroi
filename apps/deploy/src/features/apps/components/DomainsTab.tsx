import type { AppDetailData } from "~/features/apps/components/app-detail-types";
import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { ExternalLink, Trash2 } from "lucide-react";
import { domainNameSchema } from "~/features/apps/apps";
import { DOMAIN_STATUS_VIEW } from "~/features/apps/components/app-status";
import { DnsInstructions } from "~/features/apps/components/DnsInstructions";
import { PlanConfirmDialog } from "~/features/operations/components/PlanConfirmDialog";
import { usePlannedChange } from "~/features/operations/components/use-planned-change";
import { ManagersOnly } from "~/features/workspaces/components/ManagersOnly";
import { useTRPC } from "~/platform/trpc-client";
import { Button } from "~/ui/Button";
import { Card } from "~/ui/Card";
import { ConfirmDialog } from "~/ui/ConfirmDialog";
import { Field } from "~/ui/Field";
import { Input } from "~/ui/Input";
import { StatusDot } from "~/ui/StatusDot";

export function DomainsTab({ app }: { app: AppDetailData }) {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const [domain, setDomain] = useState("");
  const [showErrors, setShowErrors] = useState(false);
  const refresh = () =>
    queryClient.invalidateQueries({ queryKey: trpc.apps.pathKey() });
  const add = usePlannedChange(trpc.apps, {
    onExecuted: async () => {
      setDomain("");
      setShowErrors(false);
      await refresh();
    },
  });
  const remove = usePlannedChange(trpc.apps, { onExecuted: refresh });
  const parsed = domainNameSchema.safeParse(domain);
  const error = parsed.error?.issues[0]?.message;
  const ipv4 = app.server?.ipv4 ?? null;

  return (
    <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_22rem]">
      <Card
        title="Domains"
        description="Each domain gets HTTPS on its own once DNS points at the server."
      >
        {app.domains.length === 0 ? (
          <p className="text-fg-muted text-sm">
            No domains yet.{" "}
            {ipv4
              ? `The app answers on its server's address ${ipv4} until you add one.`
              : null}
          </p>
        ) : (
          <ul className="flex flex-col gap-3">
            {app.domains.map((entry) => {
              const view = DOMAIN_STATUS_VIEW[entry.status];
              const needsRecords =
                entry.status !== "active" && entry.dnsMode === "external";
              const dokkrPending =
                entry.status === "pending_dns" && entry.dnsMode === "dokkr";
              return (
                <li
                  key={entry.id}
                  className="border-line bg-raised/30 rounded-control flex flex-col gap-3 border p-3"
                >
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex min-w-0 flex-col gap-1">
                      <a
                        href={`https://${entry.domain}`}
                        target="_blank"
                        rel="noreferrer"
                        className="text-fg hover:text-ion inline-flex items-center gap-1.5 font-mono text-sm"
                      >
                        {entry.domain}
                        <ExternalLink aria-hidden className="size-3.5" />
                      </a>
                      <span className="flex flex-wrap items-center gap-3 text-xs">
                        <StatusDot status={view.dot} label={view.label} />
                        <span className="text-fg-subtle">
                          {entry.dnsMode === "dokkr"
                            ? "DNS hosted by Soroi Deploy"
                            : "DNS at your provider"}
                        </span>
                      </span>
                    </div>
                    <ConfirmDialog
                      trigger={
                        <Button size="sm" variant="ghost">
                          <Trash2 />
                          Remove
                        </Button>
                      }
                      title={`Remove ${entry.domain}?`}
                      description={
                        entry.dnsMode === "dokkr"
                          ? "The app stops answering on it. Soroi Deploy deletes the records it made for it."
                          : "The app stops answering on it. Remove the record at your DNS host too."
                      }
                      confirmLabel="Remove domain"
                      tone="danger"
                      onConfirm={async () => {
                        await remove.start({
                          operation: "app.remove_domain",
                          input: { appId: app.id, domain: entry.domain },
                        });
                      }}
                    />
                  </div>
                  {entry.statusMessage ? (
                    <p className="text-fg-muted text-[0.8125rem]">
                      {entry.statusMessage}
                    </p>
                  ) : null}
                  {(needsRecords || dokkrPending) && ipv4 ? (
                    <DnsInstructions domain={entry.domain} ipv4={ipv4} />
                  ) : null}
                </li>
              );
            })}
          </ul>
        )}
      </Card>

      <ManagersOnly note="Only owners and admins can add domains.">
        <Card title="Add a domain">
          <form
            className="flex flex-col gap-4"
            onSubmit={(event) => {
              event.preventDefault();
              setShowErrors(true);
              if (!parsed.success) return;
              void add.start({
                operation: "app.add_domain",
                input: { appId: app.id, domain: parsed.data, dns: "external" },
              });
            }}
          >
            <Field label="Domain" error={showErrors ? error : undefined}>
              <Input
                mono
                placeholder="shop.example.com"
                value={domain}
                onChange={(event) => setDomain(event.target.value)}
              />
            </Field>
            <p className="text-fg-subtle text-[0.8125rem]">
              Your DNS stays where it is. After you add the domain, Soroi Deploy
              shows the A record to set at your DNS host and checks it.
            </p>
            <Button type="submit" variant="primary" loading={add.planning}>
              Add domain
            </Button>
          </form>
        </Card>
      </ManagersOnly>
      <PlanConfirmDialog change={add} confirmLabel="Add domain" />
      <PlanConfirmDialog change={remove} confirmLabel="Remove domain" />
    </div>
  );
}
