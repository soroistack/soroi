import type { AccessLevel, AgentTarget } from "@soroi/mcp/apps";
import { LevelPicker } from "~/features/mcp/components/LevelPicker";
import { SettingRow } from "~/ui/SettingRow";

const APP_NOTES: Partial<Record<AgentTarget, string>> = {
  deploy:
    "Changes that cost money or delete something always wait for your approval in Deploy.",
  git: "Your own repository permissions still apply.",
  computer:
    "What you allowed on the computer itself, nothing more. Off until you turn it on here.",
  secrets:
    "Agents can reveal values of projects you have access to. Each reveal shows in the activity log.",
};

export type App = { id: AgentTarget; name: string };

export function AppAccessRows({
  name,
  apps,
  levels,
  disabled,
  onChange,
}: {
  name: string;
  apps: App[];
  levels: Record<AgentTarget, AccessLevel>;
  disabled?: boolean;
  onChange: (apps: AgentTarget[], level: AccessLevel) => void;
}) {
  // "All apps" never turns on the computer.
  const all = apps.filter((app) => app.id !== "computer");
  const first = all[0] ? levels[all[0].id] : null;
  const allLevel = all.every((app) => levels[app.id] === first) ? first : null;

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
                all.map((app) => app.id),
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
