import type { CiTokensData } from "~/features/apps/components/app-detail-types";
import { Badge } from "~/ui/Badge";
import { Button } from "~/ui/Button";
import { Checkbox } from "~/ui/Checkbox";

export function CiTokenAppPicker({
  apps,
  value,
  onChange,
}: {
  apps: CiTokensData["apps"];
  value: string[];
  onChange: (appIds: string[]) => void;
}) {
  const selected = new Set(value);

  return (
    <fieldset className="flex flex-col gap-2">
      <div className="flex items-center justify-between gap-2">
        <legend className="text-fg text-sm font-medium">
          Apps this token may deploy
        </legend>
        <div className="flex gap-1">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() =>
              onChange(
                apps
                  .filter((app) => app.sourceMode === "image")
                  .map((app) => app.id),
              )
            }
          >
            Image apps
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => onChange([])}
          >
            None
          </Button>
        </div>
      </div>
      <ul className="border-line rounded-control divide-line flex max-h-72 flex-col divide-y overflow-auto border">
        {apps.map((app) => (
          <li key={app.id} className="px-3 py-2">
            <Checkbox
              className="w-full"
              checked={selected.has(app.id)}
              onCheckedChange={(checked) =>
                onChange(
                  checked
                    ? [...value, app.id]
                    : value.filter((id) => id !== app.id),
                )
              }
              label={
                <span className="flex min-w-0 flex-1 items-center gap-2">
                  <span className="truncate">{app.name}</span>
                  <code className="text-fg-muted font-mono text-xs">
                    {app.slug}
                  </code>
                  {app.sourceMode === "git" ? (
                    <Badge className="ml-auto">builds from git</Badge>
                  ) : null}
                </span>
              }
            />
          </li>
        ))}
      </ul>
    </fieldset>
  );
}
