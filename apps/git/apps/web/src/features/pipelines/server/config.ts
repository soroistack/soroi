import type { Node, Pair } from "yaml";
import { isMap, isScalar, isSeq, parseDocument } from "yaml";

// The pipeline file is read from the root of the commit that started the pipeline.
export const CONFIG_FILE = ".plaingit-ci.yml";

const defaultStages = ["build", "test", "deploy"];
const maxJobs = 50;

// These top-level keys are settings, not jobs.
const reservedKeys = new Set([
  "stages",
  "variables",
  "default",
  "image",
  "workflow",
  "include",
]);

const jobNamePattern = /^[A-Za-z0-9][A-Za-z0-9 _./:-]{0,62}$/;
const varNamePattern = /^[A-Za-z_][A-Za-z0-9_]*$/;

export interface JobSpec {
  name: string;
  stage: string;
  image: string;
  script: string[];
  variables: Record<string, string>;
  only: string[];
}

export interface PipelineConfig {
  stages: string[];
  variables: Record<string, string>;
  image: string;
  jobs: JobSpec[];
}

export type ParseResult =
  | { ok: true; config: PipelineConfig }
  | { ok: false; error: string };

type YamlValue = Node | null | undefined;

// Go's %q quoting, so error messages read the same as before.
const quote = (s: string) => JSON.stringify(s);

// Marks errors in the file itself, as opposed to bugs.
const configError = Symbol("config error");

const fail = (message: string): never => {
  throw new Error(message, { cause: configError });
};

// The failsafe schema keeps every scalar as text, so `PORT: 8080` stays "8080".
function scalarText(value: unknown) {
  if (typeof value === "string") return value;
  return value === null || value === undefined ? "" : JSON.stringify(value);
}

function text(node: YamlValue) {
  if (node === null || node === undefined) return "";
  return isScalar(node) ? scalarText(node.value) : null;
}

function keyOf(pair: Pair) {
  return isScalar(pair.key) ? String(pair.key.value) : String(pair.key);
}

// One string or a list of strings, like GitLab accepts for script.
function stringList(node: YamlValue): string[] | null {
  if (isScalar(node)) return [scalarText(node.value)];
  if (isSeq(node)) {
    const out: string[] = [];
    for (const item of node.items) {
      if (!isScalar(item)) return null;
      out.push(scalarText(item.value));
    }
    return out;
  }
  return null;
}

function decodeVariables(node: YamlValue) {
  if (!isMap(node)) return fail("variables must be a map of names to values");
  const out: Record<string, string> = {};
  for (const pair of node.items) {
    const name = keyOf(pair);
    if (!varNamePattern.test(name))
      fail(`variable name ${quote(name)} can use letters, digits and _`);
    const value = text(pair.value as YamlValue);
    if (value === null) fail(`variable ${quote(name)} must be text`);
    out[name] = value ?? "";
  }
  return out;
}

function decodeJob(name: string, node: YamlValue): JobSpec {
  if (!jobNamePattern.test(name))
    fail(
      `job name ${quote(name)} can use letters, digits, spaces and . _ / : -`,
    );
  if (!isMap(node)) fail(`job ${quote(name)} must be a map with a script`);
  const fields = new Map<string, YamlValue>();
  if (isMap(node))
    for (const pair of node.items)
      fields.set(keyOf(pair), pair.value as YamlValue);
  const stage = text(fields.get("stage"));
  const image = text(fields.get("image"));
  if (stage === null || image === null)
    fail(`job ${quote(name)}: stage and image must be text`);
  const script = fields.has("script") ? stringList(fields.get("script")) : null;
  if (!script || script.length === 0)
    fail(
      `job ${quote(name)} needs a script: one command or a list of commands`,
    );
  const variables = fields.has("variables")
    ? decodeVariables(fields.get("variables"))
    : {};
  let only: string[] = [];
  if (fields.has("only")) {
    const list = stringList(fields.get("only"));
    if (!list)
      fail(`job ${quote(name)}: only must be a branch name or a list of them`);
    only = list ?? [];
  }
  return {
    name,
    stage: stage === null || stage === "" ? "test" : stage,
    image: image ?? "",
    script: script ?? [],
    variables,
    only,
  };
}

function parse(src: string): PipelineConfig {
  const doc = parseDocument(src, { schema: "failsafe", uniqueKeys: false });
  const yamlError = doc.errors[0];
  if (yamlError)
    fail(
      `${CONFIG_FILE} is not valid YAML: ${yamlError.message.split("\n")[0]}`,
    );
  const root = doc.contents;
  if (root === null) fail(`${CONFIG_FILE} is empty`);
  if (!isMap(root)) fail(`${CONFIG_FILE} must be a map of jobs`);
  const config: PipelineConfig = {
    stages: defaultStages,
    variables: {},
    image: "",
    jobs: [],
  };
  const items = isMap(root) ? root.items : [];
  for (const pair of items) {
    const key = keyOf(pair);
    const value = pair.value as YamlValue;
    if (key === "stages") {
      const stages = isSeq(value) ? stringList(value) : null;
      if (!stages || stages.length === 0)
        fail("stages must be a list of names");
      config.stages = stages ?? [];
    } else if (key === "variables") {
      config.variables = decodeVariables(value);
    } else if (key === "image") {
      config.image = text(value) ?? "";
    } else if (key === "default") {
      if (!isMap(value) && value !== null && value !== undefined)
        fail("default must be a map");
      const image = isMap(value) ? value.get("image", true) : undefined;
      config.image = text(image) ?? "";
    }
    if (reservedKeys.has(key) || key.startsWith(".")) continue;
    config.jobs.push(decodeJob(key, value));
  }
  if (config.jobs.length === 0) fail(`${CONFIG_FILE} has no jobs`);
  if (config.jobs.length > maxJobs)
    fail(`${CONFIG_FILE} has more than ${maxJobs} jobs`);
  for (const job of config.jobs) {
    if (!config.stages.includes(job.stage))
      fail(
        `job ${quote(job.name)} uses stage ${quote(job.stage)}, which is not in stages`,
      );
  }
  return config;
}

// Reads a GitLab CI style file. Keys that start with a dot are templates and do not run.
export function parseConfig(src: string): ParseResult {
  try {
    return { ok: true, config: parse(src) };
  } catch (error) {
    if (error instanceof Error && error.cause === configError)
      return { ok: false, error: error.message };
    throw error;
  }
}

// "only" matches branch or tag names. A job without it runs everywhere.
export function jobRuns(job: JobSpec, refName: string) {
  return job.only.length === 0 || job.only.includes(refName);
}

// The short branch or tag name, like "main" for refs/heads/main.
export function refName(ref: string) {
  if (ref.startsWith("refs/heads/")) return ref.slice("refs/heads/".length);
  if (ref.startsWith("refs/tags/")) return ref.slice("refs/tags/".length);
  return ref;
}
