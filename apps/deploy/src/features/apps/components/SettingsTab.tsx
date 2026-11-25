import type { AppDetailData } from "~/features/apps/components/app-detail-types";
import type {
  BuildMode,
  SettingsFormState,
} from "~/features/apps/components/settings-form";
import { useState } from "react";
import { useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { APP_PORT_SUGGESTIONS } from "~/features/apps/apps";
import { MoveAppCard } from "~/features/apps/components/MoveAppCard";
import {
  settingsFormOf,
  settingsPatch,
  validateSettings,
} from "~/features/apps/components/settings-form";
import { AppBucketCard } from "~/features/buckets/components/AppBucketCard";
import { PlanConfirmDialog } from "~/features/operations/components/PlanConfirmDialog";
import { usePlannedChange } from "~/features/operations/components/use-planned-change";
import { ChoiceGroup } from "~/features/projects/components/ChoiceGroup";
import { useTRPC } from "~/platform/trpc-client";
import { Autocomplete } from "~/ui/Autocomplete";
import { Button } from "~/ui/Button";
import { Card } from "~/ui/Card";
import { Field } from "~/ui/Field";
import { Input } from "~/ui/Input";
import { Switch } from "~/ui/Switch";

const MODE_HINTS: Record<BuildMode, string> = {
  auto: "Uses your Dockerfile when the repo has one, else detects the language.",
  dockerfile: "Always builds the Dockerfile below.",
  railpack:
    "Detects Node, PHP, Python, Go or static files and builds without a Dockerfile.",
};

export function SettingsTab({ app }: { app: AppDetailData }) {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const [state, setState] = useState(() => settingsFormOf(app));
  const [showErrors, setShowErrors] = useState(false);
  const { data: stack } = useSuspenseQuery(trpc.apps.stack.queryOptions());
  const server = stack.servers.find((entry) => entry.id === app.server?.id);
  const change = usePlannedChange(trpc.apps, {
    onExecuted: async () => {
      await queryClient.invalidateQueries({ queryKey: trpc.apps.pathKey() });
    },
  });
  const set = (patch: Partial<SettingsFormState>) =>
    setState((previous) => ({ ...previous, ...patch }));
  const errors = validateSettings(state);
  const shown = showErrors ? errors : {};
  const patch = settingsPatch(app, state);
  const imageApp = app.git === null;

  async function save() {
    setShowErrors(true);
    if (Object.keys(errors).length > 0 || !patch) return;
    await change.start({
      operation: "app.update_settings",
      input: { appId: app.id, ...patch },
    });
  }

  const memoryUsedGb =
    server?.appServer?.memoryPercent != null
      ? (server.serverType.memoryGb * server.appServer.memoryPercent) / 100
      : null;

  return (
    <div className="flex flex-col gap-4">
      <form
        className="flex flex-col gap-4"
        onSubmit={(event) => {
          event.preventDefault();
          void save();
        }}
      >
        {imageApp ? null : (
          <Card
            title="Build"
            description="Build-time variables reach a Dockerfile only as BuildKit secrets, never as build args."
          >
            <div className="grid gap-4 sm:grid-cols-2">
              <Field
                label="Branch"
                hint={
                  state.deployOnPush
                    ? "Pushes to it deploy."
                    : "Deploys only when you press Deploy."
                }
                error={shown.branch}
              >
                <Input
                  mono
                  value={state.branch}
                  onChange={(event) => set({ branch: event.target.value })}
                />
              </Field>
              <Field
                label="Root directory"
                hint="For a monorepo, e.g. apps/web."
              >
                <Input
                  mono
                  value={state.rootDirectory}
                  onChange={(event) =>
                    set({ rootDirectory: event.target.value })
                  }
                />
              </Field>
            </div>
            <Switch
              checked={state.deployOnPush}
              onCheckedChange={(deployOnPush) => set({ deployOnPush })}
              label={`Deploy on every push to ${state.branch.trim() || "the branch"}`}
            />
            <div className="flex flex-col gap-1.5">
              <span className="text-fg text-sm font-medium">Build mode</span>
              <ChoiceGroup
                id="app-build-mode"
                label="Build mode"
                value={state.mode}
                onChange={(mode) => set({ mode })}
                choices={[
                  { value: "auto", label: "Auto" },
                  { value: "dockerfile", label: "Dockerfile" },
                  { value: "railpack", label: "Detect language" },
                ]}
                className="max-w-md"
              />
              <p className="text-fg-subtle text-[0.8125rem]">
                {MODE_HINTS[state.mode]}
              </p>
            </div>
            {state.mode === "railpack" ? (
              <div className="grid gap-4 sm:grid-cols-2">
                <Field
                  label="Build command"
                  hint="Empty: the detected default."
                >
                  <Input
                    mono
                    placeholder="npm run build"
                    value={state.buildCommand}
                    onChange={(event) =>
                      set({ buildCommand: event.target.value })
                    }
                  />
                </Field>
                <Field
                  label="Start command"
                  hint="Empty: the detected default."
                >
                  <Input
                    mono
                    placeholder="node server.js"
                    value={state.startCommand}
                    onChange={(event) =>
                      set({ startCommand: event.target.value })
                    }
                  />
                </Field>
              </div>
            ) : (
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Dockerfile path">
                  <Input
                    mono
                    value={state.dockerfilePath}
                    onChange={(event) =>
                      set({ dockerfilePath: event.target.value })
                    }
                  />
                </Field>
                <Field
                  label="Start command"
                  hint="Empty: the image's own command."
                >
                  <Input
                    mono
                    value={state.startCommand}
                    onChange={(event) =>
                      set({ startCommand: event.target.value })
                    }
                  />
                </Field>
              </div>
            )}
          </Card>
        )}

        <Card title="Run">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field
              label="Port"
              hint="Inside the app's own container, so it cannot clash with other apps. Dokkr sets PORT to it and sends traffic there."
              error={shown.port}
            >
              <Autocomplete
                mono
                inputMode="numeric"
                suggestions={APP_PORT_SUGGESTIONS}
                value={state.port}
                onValueChange={(port) => set({ port })}
              />
            </Field>
            <Field
              label="Health check path"
              hint="Must answer 2xx or 3xx before traffic moves."
              error={shown.healthCheckPath}
            >
              <Input
                mono
                value={state.healthCheckPath}
                onChange={(event) =>
                  set({ healthCheckPath: event.target.value })
                }
              />
            </Field>
          </div>
          <Field
            label="Release command"
            hint="Runs once in the new version before traffic moves, e.g. migrations. The image needs sh."
          >
            <Input
              mono
              placeholder="npx prisma migrate deploy"
              value={state.releaseCommand}
              onChange={(event) => set({ releaseCommand: event.target.value })}
            />
          </Field>
          <Field
            label="Persistent folder"
            hint="Files here survive deploys and restarts, e.g. /app/data for an app that writes data/board.json. Empty for none."
            error={shown.dataPath}
          >
            <Input
              mono
              placeholder="/app/data"
              value={state.dataPath}
              onChange={(event) => set({ dataPath: event.target.value })}
            />
          </Field>
        </Card>

        <Card
          title="Limits"
          description={
            server
              ? `${server.name} has ${server.serverType.cores} vCPU and ${server.serverType.memoryGb} GB memory${memoryUsedGb !== null ? `, ${memoryUsedGb.toFixed(1)} GB in use now` : ""}. Limits stop one app from starving the others.`
              : "Limits stop one app from starving the others on its server."
          }
        >
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Memory (MB)" error={shown.memoryMb}>
              <Input
                mono
                inputMode="numeric"
                value={state.memoryMb}
                onChange={(event) => set({ memoryMb: event.target.value })}
              />
            </Field>
            <Field label="CPU" hint="Cores, e.g. 0.5." error={shown.cpus}>
              <Input
                mono
                inputMode="decimal"
                value={state.cpus}
                onChange={(event) => set({ cpus: event.target.value })}
              />
            </Field>
          </div>
        </Card>

        <div className="flex flex-wrap items-center justify-end gap-3">
          <span className="text-fg-subtle text-[0.8125rem]">
            {patch
              ? "Changes take effect with the next deploy."
              : "No changes yet."}
          </span>
          <Button
            type="button"
            variant="ghost"
            disabled={!patch}
            onClick={() => setState(settingsFormOf(app))}
          >
            Reset
          </Button>
          <Button
            type="submit"
            variant="primary"
            disabled={!patch}
            loading={change.planning}
          >
            Save settings
          </Button>
        </div>
        <PlanConfirmDialog change={change} confirmLabel="Save settings" />
      </form>
      <AppBucketCard
        appId={app.id}
        appName={app.name}
        ownEnvKeys={app.env.map((entry) => entry.key)}
      />
      <MoveAppCard app={app} />
    </div>
  );
}
