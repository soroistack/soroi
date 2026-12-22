import type { AppResourceMode } from "~/features/apps/apps";
import type { AppDetailData } from "~/features/apps/components/app-detail-types";
import type {
  BuildMode,
  SettingsFormState,
} from "~/features/apps/components/settings-form";
import { useState } from "react";
import { useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { APP_PORT_SUGGESTIONS } from "~/features/apps/apps";
import { LimitPicker } from "~/features/apps/components/LimitPicker";
import { MoveAppCard } from "~/features/apps/components/MoveAppCard";
import {
  CPU_PRESETS,
  cpuPresetLabel,
  MEMORY_PRESETS_MB,
  memoryPresetLabel,
  settingsFormOf,
  settingsPatch,
  validateSettings,
} from "~/features/apps/components/settings-form";
import { AppBucketCard } from "~/features/buckets/components/AppBucketCard";
import { DataCopiesCard } from "~/features/offsite-backups/components/DataCopiesCard";
import { PlanConfirmDialog } from "~/features/operations/components/PlanConfirmDialog";
import { usePlannedChange } from "~/features/operations/components/use-planned-change";
import { ChoiceGroup } from "~/features/projects/components/ChoiceGroup";
import { useCanManage } from "~/features/workspaces/components/use-can-manage";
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

const RESOURCE_MODE_HINTS: Record<AppResourceMode, string> = {
  auto: "Uses free memory and CPU when it needs them, e.g. for builds or spikes, and gives way to reserved apps. Best for apps that mostly idle.",
  reserved:
    "Keeps this memory and CPU free for the app. The app cannot use more. Best for apps that must always answer fast.",
};

export function SettingsTab({ app }: { app: AppDetailData }) {
  const trpc = useTRPC();
  const canManage = useCanManage();
  const queryClient = useQueryClient();
  const [state, setState] = useState(() => settingsFormOf(app));
  const [showErrors, setShowErrors] = useState(false);
  const [resets, setResets] = useState(0);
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
  const imageApp = app.sourceMode === "image";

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
      {canManage ? null : (
        <p className="text-fg-muted text-sm">
          Only owners and admins can change these settings.
        </p>
      )}
      <form
        onSubmit={(event) => {
          event.preventDefault();
          void save();
        }}
      >
        <fieldset disabled={!canManage} className="flex flex-col gap-4">
          {imageApp ? (
            <Card
              title="Images from CI"
              description="Your CI sends each new image to Soroi Deploy's deploy hook."
            >
              <Switch
                checked={state.deployOnPush}
                disabled={!canManage}
                onCheckedChange={(deployOnPush) => set({ deployOnPush })}
                label="Deploy each image CI sends at once"
              />
              <p className="text-fg-subtle text-[0.8125rem]">
                {state.deployOnPush
                  ? "Each image goes live as soon as CI sends it."
                  : "The newest image waits until you press Deploy."}
              </p>
              <Field
                label="Start command"
                hint="Replaces the CMD of every image. Empty: each image runs its own CMD. CI builds the images, so the build mode, root directory and Dockerfile path do not apply."
              >
                <Input
                  mono
                  value={state.startCommand}
                  onChange={(event) =>
                    set({ startCommand: event.target.value })
                  }
                />
              </Field>
            </Card>
          ) : (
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
                disabled={!canManage}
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
                hint="Inside the app's own container, so it cannot clash with other apps. Soroi Deploy sets PORT to it and sends traffic there."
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
                onChange={(event) =>
                  set({ releaseCommand: event.target.value })
                }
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
            title="Resources"
            description={
              server
                ? `${server.name} has ${server.serverType.cores} vCPU and ${server.serverType.memoryGb} GB memory${memoryUsedGb !== null ? `, ${memoryUsedGb.toFixed(1)} GB in use now` : ""}.`
                : undefined
            }
          >
            <div className="flex flex-col gap-2">
              <ChoiceGroup
                id="app-resource-mode"
                label="Resources"
                value={state.resourceMode}
                onChange={(resourceMode) => set({ resourceMode })}
                choices={[
                  { value: "auto", label: "Auto" },
                  { value: "reserved", label: "Reserved" },
                ]}
                className="max-w-md"
              />
              <p className="text-fg-subtle text-[0.8125rem]">
                {RESOURCE_MODE_HINTS[state.resourceMode]}
              </p>
            </div>
            <div
              className="grid gap-4 sm:grid-cols-2"
              hidden={state.resourceMode === "auto"}
            >
              <LimitPicker
                key={`memory-${resets}`}
                id="app-memory-limit"
                label="Reserved memory"
                value={state.memoryMb}
                onChange={(memoryMb) => set({ memoryMb })}
                presets={MEMORY_PRESETS_MB}
                presetLabel={memoryPresetLabel}
                inputMode="numeric"
                hint="In MB, from 64 to 65536."
                error={shown.memoryMb}
              />
              <LimitPicker
                key={`cpu-${resets}`}
                id="app-cpu-limit"
                label="Reserved CPU"
                value={state.cpus}
                onChange={(cpus) => set({ cpus })}
                presets={CPU_PRESETS}
                presetLabel={cpuPresetLabel}
                inputMode="decimal"
                hint="Cores, e.g. 0.5."
                error={shown.cpus}
              />
            </div>
          </Card>

          {canManage ? (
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
                onClick={() => {
                  setState(settingsFormOf(app));
                  setResets((count) => count + 1);
                }}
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
          ) : null}
        </fieldset>
        <PlanConfirmDialog change={change} confirmLabel="Save settings" />
      </form>
      {app.settings.dataPath ? <DataCopiesCard appId={app.id} /> : null}
      <AppBucketCard
        appId={app.id}
        appName={app.name}
        ownEnvKeys={app.env.map((entry) => entry.key)}
      />
      <MoveAppCard app={app} />
    </div>
  );
}
