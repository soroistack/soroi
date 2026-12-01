import {
  type AccessMode,
  type Driver,
  type Framework,
  type InstallOptions,
  accessLabels,
  defaultInstallOptions,
  driverLabels,
  frameworkLabels,
} from "./install-prompt";

export type InstallSearch = { fw?: string; db?: string; m?: string; acc?: string; mod?: string; x?: string };

type Flags<K extends string> = Record<K, boolean>;

const methodKeys = { password: "password", google: "google", github: "github" } as const;
const moduleKeys = { twoFactor: "two-factor", workspaces: "workspaces", tokens: "tokens", mcp: "mcp" } as const;
const extraKeys = { settings: "settings", devLogin: "dev-login", tests: "tests" } as const;

const SEARCH_KEYS = ["fw", "db", "m", "acc", "mod", "x"] as const;

function pick<T extends string>(value: string | undefined, labels: Record<T, string>, fallback: T): T {
  return value !== undefined && value in labels ? (value as T) : fallback;
}

function readFlags<K extends string>(value: string | undefined, keys: Record<K, string>, fallback: Flags<K>): Flags<K> {
  if (value === undefined) return { ...fallback };
  const on = new Set(value.split(","));
  const flags = {} as Flags<K>;
  for (const key in keys) flags[key] = on.has(keys[key]);
  return flags;
}

function writeFlags<K extends string>(flags: Flags<K>, keys: Record<K, string>) {
  const on = (Object.keys(keys) as K[]).filter((key) => flags[key]).map((key) => keys[key]);
  return on.length ? on.join(",") : "none";
}

export function validateInstallSearch(search: Record<string, unknown>): InstallSearch {
  const result: InstallSearch = {};
  for (const key of SEARCH_KEYS) {
    if (typeof search[key] === "string") result[key] = search[key];
  }
  return result;
}

export function optionsFromSearch(search: InstallSearch): InstallOptions {
  const d = defaultInstallOptions;
  return {
    framework: pick<Framework>(search.fw, frameworkLabels, d.framework),
    driver: pick<Driver>(search.db, driverLabels, d.driver),
    methods: readFlags(search.m, methodKeys, d.methods),
    access: pick<AccessMode>(search.acc, accessLabels, d.access),
    modules: readFlags(search.mod, moduleKeys, d.modules),
    extras: readFlags(search.x, extraKeys, d.extras),
  };
}

export function searchFromOptions(options: InstallOptions): InstallSearch {
  return {
    fw: options.framework,
    db: options.driver,
    m: writeFlags(options.methods, methodKeys),
    acc: options.access,
    mod: writeFlags(options.modules, moduleKeys),
    x: writeFlags(options.extras, extraKeys),
  };
}
