import type { RedirectTarget } from "@soroi/auth";
import type { McpScope } from "~/features/operations/operations";
import { useState } from "react";
import { useMutation, useSuspenseQuery } from "@tanstack/react-query";
import { ConsentRedirect } from "~/features/mcp/components/ConsentRedirect";
import { MAX_AGENT_SPEND_CAP_CENTS, SCOPE_LABELS } from "~/features/mcp/mcp";
import { MCP_SCOPES } from "~/features/operations/operations";
import { useTRPC } from "~/platform/trpc-client";
import { Alert } from "~/ui/Alert";
import { Button } from "~/ui/Button";
import { Field } from "~/ui/Field";
import { Input } from "~/ui/Input";
import { Select } from "~/ui/Select";

const SCOPE_DETAILS: Record<McpScope, string> = {
  read: "Can look, cannot change",
  write: "Can plan changes",
};

function parseEuros(value: string) {
  const euros = Number(value.replace(",", ".").trim() || "0");
  if (!Number.isFinite(euros) || euros < 0) return null;
  const cents = Math.round(euros * 100);
  return cents <= MAX_AGENT_SPEND_CAP_CENTS ? cents : null;
}

interface ConsentFormProps {
  consentCode: string;
  clientName: string;
  redirect: RedirectTarget;
  justRegistered: boolean;
  current: {
    workspaceId: string;
    scope: McpScope;
    spendCapCents: number;
  } | null;
}

export function ConsentForm({
  consentCode,
  clientName,
  redirect,
  justRegistered,
  current,
}: ConsentFormProps) {
  const trpc = useTRPC();
  const { data: workspaces } = useSuspenseQuery(
    trpc.workspaces.me.queryOptions(),
  );
  const [workspaceId, setWorkspaceId] = useState(
    current?.workspaceId ?? workspaces.current.id,
  );
  const [scope, setScope] = useState<McpScope>(current?.scope ?? "read");
  const [capEuros, setCapEuros] = useState(
    String((current?.spendCapCents ?? 0) / 100),
  );
  const [error, setError] = useState<string | null>(null);
  const consent = useMutation(trpc.mcp.consent.mutationOptions());
  const deny = useMutation(trpc.mcp.deny.mutationOptions());
  const capCents = parseEuros(capEuros);
  const busy = consent.isPending || deny.isPending;

  async function allow() {
    if (capCents === null) return;
    setError(null);
    try {
      const { redirectUri } = await consent.mutateAsync({
        consentCode,
        workspaceId,
        scope,
        spendCapCents: scope === "write" ? capCents : 0,
      });
      window.location.assign(redirectUri);
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : "Soroi Deploy could not connect it.",
      );
    }
  }

  async function refuse() {
    setError(null);
    try {
      const { redirectUri } = await deny.mutateAsync({ consentCode });
      window.location.assign(redirectUri);
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : "Soroi Deploy could not deny it.",
      );
    }
  }

  return (
    <form
      noValidate
      className="flex flex-col gap-5"
      onSubmit={(event) => {
        event.preventDefault();
        void allow();
      }}
    >
      <p className="text-fg-muted text-sm">
        <span className="text-plasma font-medium">{clientName}</span> wants to
        use Soroi Deploy for you through MCP. Every change it plans lands in the
        audit log. It can never approve plans.
      </p>
      <p className="text-fg-muted text-sm">
        You return to <ConsentRedirect redirect={redirect} />.{" "}
        {justRegistered
          ? "This agent registered just now. Nobody verified its name."
          : "Nobody verified this agent's name."}
      </p>
      {redirect.kind === "web" ? (
        <Alert>
          This sends access to {redirect.label}, not to a program on your
          computer. Allow it only if you started this and know that site.
        </Alert>
      ) : null}
      {workspaces.workspaces.length > 1 ? (
        <Field label="Workspace">
          <Select
            items={workspaces.workspaces.map((workspace) => ({
              value: workspace.id,
              label: workspace.name,
              detail:
                workspace.status === "suspended" ? "suspended" : undefined,
            }))}
            value={workspaceId}
            onValueChange={setWorkspaceId}
          />
        </Field>
      ) : null}
      <Field
        label="Access"
        hint={
          scope === "write"
            ? "Free changes run at once. Paid changes need your approval unless they fit the cap below. Destructive changes always need your approval."
            : "The agent can read servers, plans and the audit log."
        }
      >
        <Select
          items={MCP_SCOPES.map((value) => ({
            value,
            label: SCOPE_LABELS[value],
            detail: SCOPE_DETAILS[value],
          }))}
          value={scope}
          onValueChange={setScope}
        />
      </Field>
      {scope === "write" ? (
        <Field
          label="Monthly auto-approve cap (€)"
          hint="Paid changes run without asking you until their monthly cost reaches this total. €0 means you approve every paid change."
          error={
            capCents === null
              ? `Enter an amount from 0 to ${MAX_AGENT_SPEND_CAP_CENTS / 100}.`
              : null
          }
        >
          <Input
            mono
            inputMode="decimal"
            value={capEuros}
            onChange={(event) => setCapEuros(event.currentTarget.value)}
          />
        </Field>
      ) : null}
      {error ? <Alert>{error}</Alert> : null}
      <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <Button
          variant="ghost"
          disabled={busy}
          loading={deny.isPending}
          onClick={() => void refuse()}
        >
          Deny
        </Button>
        <Button
          type="submit"
          variant="primary"
          disabled={busy || capCents === null}
          loading={consent.isPending}
        >
          Allow access
        </Button>
      </div>
    </form>
  );
}
