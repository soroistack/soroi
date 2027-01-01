import type { AccessLevel, McpAppId } from "@soroi/mcp/apps";
import type { App } from "~/features/mcp/components/AppAccessRows";
import { useState } from "react";
import { useRouter } from "@tanstack/react-router";
import { toast } from "sonner";
import { AppAccessRows } from "~/features/mcp/components/AppAccessRows";
import { WorkspaceSelect } from "~/features/mcp/components/WorkspaceSelect";
import {
  renameAgent,
  setAgentWorkspace,
  setAppAccess,
} from "~/features/mcp/functions";
import { Button } from "~/ui/Button";
import { cn } from "~/ui/class-names";
import { ConfirmButton } from "~/ui/ConfirmButton";
import { formatRelative } from "~/ui/format-relative";
import { inputClasses } from "~/ui/input-classes";
import { Section } from "~/ui/Section";
import { SettingRow } from "~/ui/SettingRow";

export type Agent = {
  id: string;
  clientName: string;
  label: string | null;
  workspaceId: string | null;
  createdAt: Date;
  lastUsedAt: Date | null;
  workspaces: {
    workspaceId: string;
    workspaceName: string;
    apps: Record<McpAppId, AccessLevel>;
  }[];
};

const SAVE_FAILED = "Could not save. Reload the page and try again.";

function saveFailed(result: { ok: false; confirm?: true }) {
  if (result.confirm) window.location.assign("/reauth?next=/agents");
  else toast.error(SAVE_FAILED);
}

const LEVEL_WORDS: Record<AccessLevel, string> = {
  write: "read and change",
  read: "read",
  off: "off",
};

// E.g. "Read and change in 16 apps, read in 1, off in 1".
function accessSummary(levels: Record<McpAppId, AccessLevel>, apps: App[]) {
  const parts = (["write", "read", "off"] as const)
    .map((level) => ({
      level,
      count: apps.filter((app) => levels[app.id] === level).length,
    }))
    .filter((part) => part.count > 0)
    .map(
      (part, index) =>
        `${LEVEL_WORDS[part.level]} in ${part.count}${index === 0 ? (part.count === 1 ? " app" : " apps") : ""}`,
    )
    .join(", ");
  return parts.charAt(0).toUpperCase() + parts.slice(1);
}

export function AgentSection({
  agent,
  apps,
  now,
  defaultOpen,
  onRevoke,
}: {
  agent: Agent;
  apps: App[];
  now: Date;
  defaultOpen: boolean;
  onRevoke: (id: string) => void;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(defaultOpen);
  const [label, setLabel] = useState(agent.label ?? "");
  const [workspaceId, setWorkspaceId] = useState(agent.workspaceId);
  const [levels, setLevels] = useState(() =>
    Object.fromEntries(
      agent.workspaces.map((workspace) => [
        workspace.workspaceId,
        workspace.apps,
      ]),
    ),
  );
  const [saving, setSaving] = useState(false);
  const shown = workspaceId ? levels[workspaceId] : undefined;
  const workspaceName = agent.workspaces.find(
    (workspace) => workspace.workspaceId === workspaceId,
  )?.workspaceName;

  async function rename() {
    if (label.trim() === (agent.label ?? "")) return;
    const result = await renameAgent({ data: { id: agent.id, label } });
    if (!result.ok) return void toast.error(SAVE_FAILED);
    await router.invalidate();
  }

  async function moveTo(next: string) {
    const before = workspaceId;
    setWorkspaceId(next);
    setSaving(true);
    const result = await setAgentWorkspace({
      data: { id: agent.id, workspaceId: next },
    });
    setSaving(false);
    if (!result.ok) {
      setWorkspaceId(before);
      return saveFailed(result);
    }
  }

  async function change(ids: McpAppId[], level: AccessLevel) {
    if (!workspaceId || !shown) return;
    const before = levels;
    setLevels({
      ...levels,
      [workspaceId]: {
        ...shown,
        ...Object.fromEntries(ids.map((id) => [id, level])),
      },
    });
    setSaving(true);
    const result = await setAppAccess({
      data: { connectionId: agent.id, workspaceId, apps: ids, level },
    });
    setSaving(false);
    if (!result.ok) {
      setLevels(before);
      return saveFailed(result);
    }
  }

  return (
    <Section
      title={agent.label ?? agent.clientName}
      description={`${agent.clientName} · connected ${formatRelative(agent.createdAt, now)} · ${
        agent.lastUsedAt
          ? `last used ${formatRelative(agent.lastUsedAt, now)}`
          : "not used yet"
      }`}
      actions={
        <>
          <Button
            size="sm"
            variant="ghost"
            aria-expanded={open}
            onClick={() => setOpen(!open)}
          >
            {open ? "Done" : "Change"}
          </Button>
          <ConfirmButton
            size="sm"
            confirmLabel="Disconnect now"
            onConfirm={() => onRevoke(agent.id)}
          >
            Disconnect
          </ConfirmButton>
        </>
      }
    >
      {open ? null : (
        <SettingRow
          label={workspaceName ?? "All workspaces"}
          value={
            shown
              ? accessSummary(shown, apps)
              : "Pick a workspace to limit what it reaches."
          }
        />
      )}
      {open ? (
        <>
          <SettingRow
            label="Name"
            value="Only you see it. It tells two logins of the same agent apart."
            action={
              <input
                aria-label="Name"
                value={label}
                maxLength={60}
                placeholder={agent.clientName}
                onChange={(event) => setLabel(event.target.value)}
                onBlur={() => void rename()}
                onKeyDown={(event) => {
                  if (event.key === "Enter") event.currentTarget.blur();
                }}
                className={cn(inputClasses, "h-8 w-56")}
              />
            }
          />
          <SettingRow
            label="Workspace"
            value={
              workspaceId
                ? "The agent works only here. A change applies on its next call."
                : "Connected before you could pick one, so it reaches every workspace with what you allowed there. Pick one to limit it."
            }
            action={
              <WorkspaceSelect
                workspaces={agent.workspaces}
                value={workspaceId}
                allWorkspaces={!workspaceId}
                disabled={saving}
                onChange={(next) => void moveTo(next)}
              />
            }
          />
          {workspaceId && shown ? (
            <AppAccessRows
              name={agent.id}
              apps={apps}
              levels={shown}
              disabled={saving}
              onChange={(ids, level) => void change(ids, level)}
            />
          ) : null}
        </>
      ) : null}
    </Section>
  );
}
