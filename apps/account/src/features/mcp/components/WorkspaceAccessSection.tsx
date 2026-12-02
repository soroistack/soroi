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
};

type App = { id: McpAppId; name: string };

export function WorkspaceAccessSection({
  workspaceId,
  workspaceName,
  levels,
  apps,
  showName,
}: {
  workspaceId: string;
  workspaceName: string;
  levels: Record<McpAppId, AccessLevel>;
  apps: App[];
  showName: boolean;
}) {
  const router = useRouter();
  const [shown, setShown] = useState(levels);
  const [saving, setSaving] = useState<McpAppId | null>(null);

  async function change(app: McpAppId, level: AccessLevel) {
    const before = shown[app];
    setShown((current) => ({ ...current, [app]: level }));
    setSaving(app);
    const result = await setAppAccess({ data: { workspaceId, app, level } });
    setSaving(null);
    if (!result.ok) {
      setShown((current) => ({ ...current, [app]: before }));
      return void toast.error("Could not save. Reload the page and try again.");
    }
    await router.invalidate();
  }

  return (
    <Section
      title={showName ? workspaceName : "What agents may do"}
      description={
        showName
          ? `What your agents may do in ${workspaceName}.`
          : "Per app. Changes apply to every connected agent at once."
      }
    >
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
              disabled={saving === app.id}
              onChange={(level) => void change(app.id, level)}
            />
          }
        />
      ))}
    </Section>
  );
}
