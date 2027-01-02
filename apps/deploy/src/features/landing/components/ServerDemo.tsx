import type { FormEvent } from "react";
import { useEffect, useState } from "react";
import { Database, Server } from "lucide-react";
import { databaseNameFor } from "~/features/app-databases/app-databases";
import { appNameSchema } from "~/features/apps/apps";
import { APP_STATUS_VIEW } from "~/features/apps/components/app-status";
import { DEMO_SERVER } from "~/features/landing/demo-deploys";
import { Button } from "~/ui/Button";
import { Field } from "~/ui/Field";
import { Input } from "~/ui/Input";
import { StatusDot } from "~/ui/StatusDot";
import { Switch } from "~/ui/Switch";

const DEPLOY_MS = 1600;
const NEXT_NAMES = ["mesilased", "tellimused", "ilmajaam"];

interface DemoApp {
  name: string;
  status: "live" | "deploying";
  postgres: boolean;
}

const farmApps: DemoApp[] = [
  { name: "pood", status: "live", postgres: true },
  { name: "saun", status: "live", postgres: true },
  { name: "koduleht", status: "live", postgres: false },
];

export function ServerDemo() {
  const [apps, setApps] = useState(farmApps);
  const [name, setName] = useState("mesilased");
  const [postgres, setPostgres] = useState(true);
  const parsed = appNameSchema.safeParse(name);
  const taken = apps.some((app) => app.name === parsed.data);
  const error = taken
    ? "This name is in use. Pick another one."
    : parsed.error?.issues[0]?.message;
  const deploying = apps.some((app) => app.status === "deploying");

  // effect: the new app goes live after a moment, on a timer.
  useEffect(() => {
    if (!deploying) return;
    const timer = setTimeout(
      () => setApps((all) => all.map((app) => ({ ...app, status: "live" }))),
      DEPLOY_MS,
    );
    return () => clearTimeout(timer);
  }, [deploying]);

  function create(event: FormEvent) {
    event.preventDefault();
    if (!parsed.success || taken) return;
    const all: DemoApp[] = [
      ...apps,
      { name: parsed.data, status: "deploying", postgres },
    ];
    setApps(all);
    setName(
      NEXT_NAMES.find((next) => all.every((app) => app.name !== next)) ?? "",
    );
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="bg-raised/60 rounded-panel p-4 sm:p-6">
        <p className="flex items-center gap-2 pb-2">
          <Server aria-hidden className="text-fg-muted size-4" />
          <span className="font-medium">{DEMO_SERVER}</span>
          <span className="text-fg-muted ml-auto text-sm">
            {apps.length} apps
          </span>
        </p>
        <ul aria-live="polite" className="server-apps">
          {apps.map((app) => (
            <li
              key={app.name}
              className="border-line grid h-13 items-center gap-3 border-t"
            >
              <span className="truncate font-medium">{app.name}</span>
              <span className="text-fg-muted flex min-w-0 items-center gap-2 text-sm">
                {app.postgres ? (
                  <>
                    <Database
                      aria-hidden
                      className="text-flare size-3.5 shrink-0"
                    />
                    <span className="max-sm:sr-only">Postgres</span>
                    <span className="text-fg truncate font-mono text-xs">
                      {databaseNameFor(app.name, new Set())}
                    </span>
                  </>
                ) : (
                  "No database"
                )}
              </span>
              <StatusDot
                status={APP_STATUS_VIEW[app.status].dot}
                label={APP_STATUS_VIEW[app.status].label}
              />
            </li>
          ))}
        </ul>
      </div>
      <form
        onSubmit={create}
        className="flex flex-wrap items-start gap-x-6 gap-y-4 px-1"
      >
        <Field label="App name" error={error} className="min-w-52 flex-1">
          <Input
            mono
            autoComplete="off"
            autoCapitalize="none"
            spellCheck={false}
            value={name}
            onChange={(event) => setName(event.currentTarget.value)}
          />
        </Field>
        <div className="flex items-center gap-6 sm:pt-7">
          <Switch
            checked={postgres}
            onCheckedChange={setPostgres}
            label="Needs Postgres"
          />
          <Button type="submit" disabled={Boolean(error) || deploying}>
            Create app
          </Button>
        </div>
      </form>
    </div>
  );
}
