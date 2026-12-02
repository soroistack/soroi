import type { AccessLevel, McpAppId } from "@soroi/mcp/apps";
import { useState } from "react";
import { useRouter } from "@tanstack/react-router";
import { toast } from "sonner";
import { LevelPicker } from "~/features/mcp/components/LevelPicker";
import { setAppAccess } from "~/features/mcp/functions";
import { Section } from "~/ui/Section";
import { SettingRow } from "~/ui/SettingRow";

const APP_NOTES: Partial<Record<McpAppId, string>> = {
  deploy:
    "Changes that cost money or delete something always wait for your approval in Deploy.",
  git: "Your own repository permissions still apply.",
  secrets:
    "Agents can reveal values of projects you have access to. Each reveal shows in the activity log.",
};

type App = { id: McpAppId; name: string };

export function WorkspaceAccessSection({
  workspaceId,
  workspaceName,
  levels,
  apps,
  description = "Applies to every connected agent at once.",
}: {
  workspaceId: string;
  workspaceName: string;
  levels: Record<McpAppId, AccessLevel>;
  apps: App[];
  description?: string;
}) {
  const router = useRouter();
  const [shown, setShown] = useState(levels);
  const [saving, setSaving] = useState(false);
  const first = apps[0] ? shown[apps[0].id] : null;
  const allLevel = apps.every((app) => shown[app.id] === first) ? first : null;

  async function change(ids: McpAppId[], level: AccessLevel) {
    const before = shown;
    setShown((current) => ({
      ...current,
      ...Object.fromEntries(ids.map((id) => [id, level])),
    }));
    setSaving(true);
    const result = await setAppAccess({
      data: { workspaceId, apps: ids, level },
    });
    setSaving(false);
    if (!result.ok) {
      setShown(before);
      return void toast.error("Could not save. Reload the page and try again.");
    }
    await router.invalidate();
  }

  return (
    <Section
      title={`What agents may do in ${workspaceName}`}
      description={description}
    >
      <SettingRow
        label="All apps"
        action={
          <LevelPicker
            name={`${workspaceId}-all`}
            label={`All apps in ${workspaceName}`}
            value={allLevel}
            disabled={saving}
            onChange={(level) =>
              void change(
                apps.map((app) => app.id),
                level,
              )
            }
          />
        }
      />
      {apps.map((app) => (
        <SettingRow
          key={app.id}
          label={app.name}
          value={APP_NOTES[app.id]}
          action={
            <LevelPicker
              name={`${workspaceId}-${app.id}`}
              label={`${app.name} in ${workspaceName}`}
              value={shown[app.id]}
              disabled={saving}
              onChange={(level) => void change([app.id], level)}
            />
          }
        />
      ))}
    </Section>
  );
}
