import type { AccessLevel, McpAppId } from "@soroi/mcp/apps";
import { LevelPicker } from "~/features/mcp/components/LevelPicker";
import { SettingRow } from "~/ui/SettingRow";

const APP_NOTES: Partial<Record<McpAppId, string>> = {
  deploy:
    "Changes that cost money or delete something always wait for your approval in Deploy.",
  git: "Your own repository permissions still apply.",
  ads: "Agents only propose campaign changes. Each one waits for your approval in Ads.",
  secrets:
    "Agents can reveal values of projects you have access to. Each reveal shows in the activity log.",
};

export type App = { id: McpAppId; name: string };

export function AppAccessRows({
  name,
  apps,
  levels,
  disabled,
  onChange,
}: {
  name: string;
  apps: App[];
  levels: Record<McpAppId, AccessLevel>;
  disabled?: boolean;
  onChange: (apps: McpAppId[], level: AccessLevel) => void;
}) {
  const first = apps[0] ? levels[apps[0].id] : null;
  const allLevel = apps.every((app) => levels[app.id] === first) ? first : null;

  return (
    <>
      <SettingRow
        label="All apps"
        action={
          <LevelPicker
            name={`${name}-all`}
            label="All apps"
            value={allLevel}
            disabled={disabled}
            onChange={(level) =>
              onChange(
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
              name={`${name}-${app.id}`}
              label={app.name}
              value={levels[app.id]}
              disabled={disabled}
              onChange={(level) => onChange([app.id], level)}
            />
          }
        />
      ))}
    </>
  );
}
