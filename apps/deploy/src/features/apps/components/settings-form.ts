import type { z } from "zod/v4";
import type { AppResourceMode } from "~/features/apps/apps";
import type { AppDetailData } from "~/features/apps/components/app-detail-types";
import { updateAppSettingsInput } from "~/features/apps/apps";

export const BUILD_MODES = ["auto", "dockerfile", "railpack"] as const;
export type BuildMode = (typeof BUILD_MODES)[number];

// Text fields as typed. Empty overrides mean "none".
export interface SettingsFormState {
  branch: string;
  deployOnPush: boolean;
  rootDirectory: string;
  mode: BuildMode;
  dockerfilePath: string;
  buildCommand: string;
  startCommand: string;
  port: string;
  healthCheckPath: string;
  releaseCommand: string;
  dataPath: string;
  resourceMode: AppResourceMode;
  memoryMb: string;
  cpus: string;
}

export function settingsFormOf(app: AppDetailData): SettingsFormState {
  const build = app.settings.build;
  return {
    branch: app.git?.branch ?? "",
    deployOnPush: app.deployOnPush,
    rootDirectory: build.rootDirectory,
    mode: build.mode,
    dockerfilePath: build.dockerfilePath,
    buildCommand: build.buildCommand ?? "",
    startCommand: build.startCommand ?? "",
    port: String(app.settings.port),
    healthCheckPath: app.settings.healthCheckPath,
    releaseCommand: app.settings.releaseCommand ?? "",
    dataPath: app.settings.dataPath ?? "",
    resourceMode: app.settings.resourceMode,
    memoryMb: String(app.settings.memoryMb),
    cpus: String(app.settings.cpus),
  };
}

export const MEMORY_PRESETS_MB = [256, 512, 768, 1024, 2048, 4096] as const;
export const CPU_PRESETS = [0.25, 0.5, 1, 2, 4] as const;
export const CUSTOM_LIMIT = "custom";

// The preset a typed limit equals, or "custom". "1.0" counts as the 1 core preset.
export function limitChoiceOf(value: string, presets: readonly number[]) {
  const trimmed = value.trim();
  const number = Number(trimmed);
  if (trimmed === "" || !Number.isFinite(number)) return CUSTOM_LIMIT;
  return presets.includes(number) ? String(number) : CUSTOM_LIMIT;
}

export function memoryPresetLabel(mb: number) {
  return mb >= 1024 ? `${mb / 1024} GB` : `${mb} MB`;
}

export function cpuPresetLabel(cores: number) {
  return cores === 1 ? "1 core" : `${cores} cores`;
}

export type SettingsErrors = Partial<
  Record<
    "port" | "memoryMb" | "cpus" | "healthCheckPath" | "branch" | "dataPath",
    string
  >
>;

export function validateSettings(state: SettingsFormState): SettingsErrors {
  const errors: SettingsErrors = {};
  const port = Number(state.port);
  if (!Number.isInteger(port) || port < 1 || port > 65_535) {
    errors.port = "Use a port from 1 to 65535.";
  }
  const memory = Number(state.memoryMb);
  const reserved = state.resourceMode === "reserved";
  if (
    reserved &&
    (!Number.isInteger(memory) || memory < 64 || memory > 65_536)
  ) {
    errors.memoryMb = "Use 64 to 65536 MB.";
  }
  const cpus = Number(state.cpus);
  if (reserved && (!Number.isFinite(cpus) || cpus < 0.1 || cpus > 64)) {
    errors.cpus = "Use 0.1 to 64 CPUs.";
  }
  if (!state.healthCheckPath.startsWith("/")) {
    errors.healthCheckPath = 'Start the path with "/".';
  }
  const dataPath = state.dataPath.trim();
  if (dataPath !== "") {
    const parsed = updateAppSettingsInput.shape.dataPath.safeParse(dataPath);
    if (!parsed.success) {
      errors.dataPath =
        parsed.error.issues[0]?.message ?? "Use a path like /app/data.";
    }
  }
  if (state.branch !== "" && /\s/.test(state.branch)) {
    errors.branch = "A branch name has no spaces.";
  }
  return errors;
}

// Only what changed, so the plan lists exactly those lines. Null when nothing changed.
export function settingsPatch(
  app: AppDetailData,
  state: SettingsFormState,
): Omit<z.input<typeof updateAppSettingsInput>, "appId"> | null {
  const before = settingsFormOf(app);
  const changed = (
    key: Exclude<keyof SettingsFormState, "deployOnPush" | "resourceMode">,
  ) => state[key].trim() !== before[key].trim();
  const patch: Omit<z.input<typeof updateAppSettingsInput>, "appId"> = {};
  if (app.git && changed("branch") && state.branch.trim()) {
    patch.branch = state.branch.trim();
  }
  if (app.git && state.deployOnPush !== before.deployOnPush) {
    patch.deployOnPush = state.deployOnPush;
  }
  if (changed("port")) patch.port = Number(state.port);
  if (changed("healthCheckPath")) {
    patch.healthCheckPath = state.healthCheckPath.trim();
  }
  if (state.resourceMode !== before.resourceMode) {
    patch.resourceMode = state.resourceMode;
  }
  // Auto apps ignore these, so typed values wait until the app is reserved again.
  if (state.resourceMode === "reserved") {
    if (changed("memoryMb")) patch.memoryMb = Number(state.memoryMb);
    if (changed("cpus")) patch.cpus = Number(state.cpus);
  }
  if (changed("releaseCommand")) {
    patch.releaseCommand = state.releaseCommand.trim() || null;
  }
  if (changed("dataPath")) patch.dataPath = state.dataPath.trim() || null;
  const build: NonNullable<typeof patch.build> = {};
  if (changed("mode")) build.mode = state.mode;
  if (changed("rootDirectory")) {
    build.rootDirectory = state.rootDirectory.trim() || ".";
  }
  if (changed("dockerfilePath")) {
    build.dockerfilePath = state.dockerfilePath.trim() || "Dockerfile";
  }
  if (changed("buildCommand")) build.buildCommand = state.buildCommand.trim();
  if (changed("startCommand")) build.startCommand = state.startCommand.trim();
  if (Object.keys(build).length > 0) patch.build = build;
  return Object.keys(patch).length > 0 ? patch : null;
}
