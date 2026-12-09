import type { AppResourceMode } from "~/features/apps/apps";
import type { AppDetailData } from "~/features/apps/components/app-detail-types";
import type {
  BuildMode,
  SettingsFormState,
} from "~/features/apps/components/settings-form";
import type { MessageKey } from "~/features/i18n/messages";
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
import { SourceCard } from "~/features/apps/components/SourceCard";
import { AppBucketCard } from "~/features/buckets/components/AppBucketCard";
import { useT } from "~/features/i18n/use-t";
import { useFormat } from "~/features/i18n/use-t";
import { DataCopiesCard } from "~/features/offsite-backups/components/DataCopiesCard";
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

const MODE_HINTS: Record<BuildMode, MessageKey> = {
  auto: "apps.settingsTab.usesYourDockerfileWhen",
  dockerfile: "apps.settingsTab.alwaysBuildsTheDockerfile",
  railpack: "apps.settingsTab.detectsNodePhpPython",
};

const RESOURCE_MODE_HINTS: Record<AppResourceMode, MessageKey> = {
  auto: "apps.settingsTab.usesFreeMemoryAnd",
  reserved: "apps.settingsTab.keepsThisMemoryAnd",
};

export function SettingsTab({ app }: { app: AppDetailData }) {
  const format = useFormat();
  const t = useT();
  const trpc = useTRPC();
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
      <form
        className="flex flex-col gap-4"
        onSubmit={(event) => {
          event.preventDefault();
          void save();
        }}
      >
        {imageApp ? (
          <Card
            title={t("apps.settingsTab.imagesFromCi")}
            description={t("apps.settingsTab.yourCiSendsEach")}
          >
            <Switch
              checked={state.deployOnPush}
              onCheckedChange={(deployOnPush) => set({ deployOnPush })}
              label={t("apps.settingsTab.deployEachImageCi")}
            />
            <p className="text-fg-subtle text-[0.8125rem]">
              {state.deployOnPush
                ? t("apps.settingsTab.eachImageGoesLive")
                : t("apps.settingsTab.theNewestImageWaits")}
            </p>
            <Field
              label={t("apps.settingsTab.startCommand")}
              hint={t("apps.settingsTab.replacesTheCmdOf")}
            >
              <Input
                mono
                value={state.startCommand}
                onChange={(event) => set({ startCommand: event.target.value })}
              />
            </Field>
          </Card>
        ) : (
          <Card
            title={t("apps.settingsTab.build")}
            description={t("apps.settingsTab.buildTimeVariablesReach")}
          >
            <div className="grid gap-4 sm:grid-cols-2">
              <Field
                label={t("apps.settingsTab.branch")}
                hint={
                  state.deployOnPush
                    ? t("apps.settingsTab.pushesToItDeploy")
                    : t("apps.settingsTab.deploysOnlyWhenYou")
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
                label={t("apps.settingsTab.rootDirectory")}
                hint={t("apps.settingsTab.forAMonorepoE")}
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
              label={
                state.branch.trim()
                  ? t("apps.settingsTab.deployOnPushTo", {
                      branch: state.branch.trim(),
                    })
                  : t("apps.settingsTab.deployOnPush")
              }
            />
            <div className="flex flex-col gap-1.5">
              <span className="text-fg text-sm font-medium">
                {t("apps.settingsTab.buildMode")}
              </span>
              <ChoiceGroup
                id="app-build-mode"
                label={t("apps.settingsTab.buildMode")}
                value={state.mode}
                onChange={(mode) => set({ mode })}
                choices={[
                  { value: "auto", label: t("apps.settingsTab.auto") },
                  { value: "dockerfile", label: "Dockerfile" },
                  {
                    value: "railpack",
                    label: t("apps.settingsTab.detectLanguage"),
                  },
                ]}
                className="max-w-md"
              />
              <p className="text-fg-subtle text-[0.8125rem]">
                {t(MODE_HINTS[state.mode])}
              </p>
            </div>
            {state.mode === "railpack" ? (
              <div className="grid gap-4 sm:grid-cols-2">
                <Field
                  label={t("apps.settingsTab.buildCommand")}
                  hint={t("apps.settingsTab.emptyTheDetectedDefault")}
                >
                  <Input
                    mono
                    placeholder={t("apps.settingsTab.npmRunBuild")}
                    value={state.buildCommand}
                    onChange={(event) =>
                      set({ buildCommand: event.target.value })
                    }
                  />
                </Field>
                <Field
                  label={t("apps.settingsTab.startCommand")}
                  hint={t("apps.settingsTab.emptyTheDetectedDefault")}
                >
                  <Input
                    mono
                    placeholder={t("apps.settingsTab.nodeServerJs")}
                    value={state.startCommand}
                    onChange={(event) =>
                      set({ startCommand: event.target.value })
                    }
                  />
                </Field>
              </div>
            ) : (
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label={t("apps.settingsTab.dockerfilePath")}>
                  <Input
                    mono
                    value={state.dockerfilePath}
                    onChange={(event) =>
                      set({ dockerfilePath: event.target.value })
                    }
                  />
                </Field>
                <Field
                  label={t("apps.settingsTab.startCommand")}
                  hint={t("apps.settingsTab.emptyTheImageS")}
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

        <Card title={t("apps.settingsTab.run")}>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field
              label={t("apps.settingsTab.port")}
              hint={t("apps.settingsTab.insideTheAppS")}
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
              label={t("apps.settingsTab.healthCheckPath")}
              hint={t("apps.settingsTab.mustAnswer2xxOr")}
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
            label={t("apps.settingsTab.releaseCommand")}
            hint={t("apps.settingsTab.runsOnceInThe")}
          >
            <Input
              mono
              placeholder={t("apps.settingsTab.npxPrismaMigrateDeploy")}
              value={state.releaseCommand}
              onChange={(event) => set({ releaseCommand: event.target.value })}
            />
          </Field>
          <Field
            label={t("apps.settingsTab.persistentFolder")}
            hint={t("apps.settingsTab.filesHereSurviveDeploys")}
            error={shown.dataPath}
          >
            <Input
              mono
              placeholder={t("apps.settingsTab.appData")}
              value={state.dataPath}
              onChange={(event) => set({ dataPath: event.target.value })}
            />
          </Field>
        </Card>

        <Card
          title={t("apps.settingsTab.resources")}
          description={
            server
              ? memoryUsedGb !== null
                ? t("apps.settingsTab.serverResourcesUsed", {
                    name: server.name,
                    cores: server.serverType.cores,
                    memory: server.serverType.memoryGb,
                    used: format.number(memoryUsedGb, {
                      minimumFractionDigits: 1,
                      maximumFractionDigits: 1,
                    }),
                  })
                : t("apps.settingsTab.serverResources", {
                    name: server.name,
                    cores: server.serverType.cores,
                    memory: server.serverType.memoryGb,
                  })
              : undefined
          }
        >
          <div className="flex flex-col gap-2">
            <ChoiceGroup
              id="app-resource-mode"
              label={t("apps.settingsTab.resources")}
              value={state.resourceMode}
              onChange={(resourceMode) => set({ resourceMode })}
              choices={[
                { value: "auto", label: t("apps.settingsTab.auto") },
                { value: "reserved", label: t("apps.settingsTab.reserved") },
              ]}
              className="max-w-md"
            />
            <p className="text-fg-subtle text-[0.8125rem]">
              {t(RESOURCE_MODE_HINTS[state.resourceMode])}
            </p>
          </div>
          <div
            className="grid gap-4 sm:grid-cols-2"
            hidden={state.resourceMode === "auto"}
          >
            <LimitPicker
              key={`memory-${resets}`}
              id="app-memory-limit"
              label={t("apps.settingsTab.reservedMemory")}
              value={state.memoryMb}
              onChange={(memoryMb) => set({ memoryMb })}
              presets={MEMORY_PRESETS_MB}
              presetLabel={memoryPresetLabel}
              inputMode="numeric"
              hint={t("apps.settingsTab.inMbFrom64")}
              error={shown.memoryMb}
            />
            <LimitPicker
              key={`cpu-${resets}`}
              id="app-cpu-limit"
              label={t("apps.settingsTab.reservedCpu")}
              value={state.cpus}
              onChange={(cpus) => set({ cpus })}
              presets={CPU_PRESETS}
              presetLabel={cpuPresetLabel}
              inputMode="decimal"
              hint={t("apps.settingsTab.coresEG0")}
              error={shown.cpus}
            />
          </div>
        </Card>

        <div className="flex flex-wrap items-center justify-end gap-3">
          <span className="text-fg-subtle text-[0.8125rem]">
            {patch
              ? t("apps.settingsTab.changesTakeEffectWith")
              : t("apps.settingsTab.noChangesYet")}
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
            {t("apps.settingsTab.reset")}
          </Button>
          <Button
            type="submit"
            variant="primary"
            disabled={!patch}
            loading={change.planning}
          >
            {t("apps.settingsTab.saveSettings")}
          </Button>
        </div>
        <PlanConfirmDialog
          change={change}
          confirmLabel={t("apps.settingsTab.saveSettings")}
        />
      </form>
      <SourceCard app={app} />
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
