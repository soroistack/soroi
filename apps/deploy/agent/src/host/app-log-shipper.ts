import type { AppLogRequest } from "~/features/apps/host-protocol";
import {
  APP_LABEL,
  DEPLOYMENT_LABEL,
  HOST_DATA_DIR,
} from "~/features/apps/engine/host-runtime";
import { MAX_APP_LOG_LINES_PER_REQUEST } from "~/features/apps/host-protocol";

import type { AgentFiles } from "../agent-context";
import type { FollowProcess, FollowStream, RunProcess } from "../run-process";
import type { Scrub } from "./scrub";
import { createScrubber, runtimeSecretValues } from "./scrub";

export const CURSORS_PATH = `${HOST_DATA_DIR}/app-log-cursors.json`;
const SWEEP_EVERY_MS = 5_000;
const FLUSH_EVERY_MS = 1_000;
// Lines one container may have waiting. When an app prints faster than Dokkr takes them, the oldest go.
const MAX_BUFFERED_LINES = 2_000;
const MAX_LINE_LENGTH = 4_000;
// A container seen for the first time, e.g. right after the agent update that added log shipping.
const FIRST_TAIL = 1_000;
const DRAIN_TIMEOUT_MS = 5_000;
const MAX_BATCHES = 50;

type Line = AppLogRequest["batches"][number]["lines"][number];

interface Container {
  id: string;
  name: string;
  appSlug: string;
  deploymentId: string | null;
}

interface Entry {
  container: Container;
  process: { stop: () => void } | null;
  exited: Promise<void>;
  scrub: Scrub | null;
  // The newest Docker timestamp read. A restarted follower skips lines up to it.
  readCursor: string | null;
  lines: Line[];
  dropped: number;
  // Set when Dokkr itself stops the container. The exit line says so instead of "crashed".
  stopReason: string | null;
}

export interface LogShipperDeps {
  run: RunProcess;
  follow: FollowProcess;
  files: AgentFiles;
  post: (body: AppLogRequest) => Promise<void>;
  newId: () => string;
  now: () => Date;
  sleep: (ms: number) => Promise<void>;
  log: (message: string) => void;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const DOCKER_TIME = /^(\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d)(?:\.(\d{1,9}))?Z$/;

// Docker drops trailing zeros from the fraction. Nine digits make timestamps compare as strings.
export function normalizeTimestamp(value: string): string | null {
  const match = DOCKER_TIME.exec(value);
  if (!match) return null;
  return `${match[1]}.${(match[2] ?? "").padEnd(9, "0")}Z`;
}

function nowTimestamp(now: Date) {
  return `${now.toISOString().slice(0, 19)}.${String(now.getUTCMilliseconds()).padStart(3, "0")}000000Z`;
}

// `docker logs --timestamps` puts the time and one space before each line.
export function splitTimestamp(raw: string, now: Date) {
  const space = raw.indexOf(" ");
  const at = space > 0 ? normalizeTimestamp(raw.slice(0, space)) : null;
  if (at === null) return { at: nowTimestamp(now), text: raw };
  return { at, text: raw.slice(space + 1) };
}

// One container per line: ID, name, state, app label, deployment label.
export function parseContainers(stdout: string) {
  return stdout
    .split("\n")
    .map((line) => line.trim().split("\t"))
    .filter((parts) => parts.length >= 4)
    .map(([id = "", name = "", state = "", appSlug = "", deployment = ""]) => ({
      id,
      name,
      state,
      appSlug,
      deploymentId: UUID.test(deployment) ? deployment : null,
    }))
    .filter(
      (container) =>
        /^[0-9a-f]{12,64}$/.test(container.id) &&
        /^[a-z0-9][a-z0-9-]{0,62}$/.test(container.appSlug) &&
        // Release commands already stream into the deploy log.
        !container.name.endsWith("-release"),
    );
}

export function exitLine(inspect: string): Pick<Line, "text" | "level"> | null {
  const [status, code = "?", oom] = inspect.trim().split(" ");
  if (!status || status === "running") return null;
  const again = status === "restarting" ? " Docker starts it again." : "";
  if (oom === "true") {
    return {
      text: `The app ran out of memory and was stopped (exit code ${code}).${again}`,
      level: "error",
    };
  }
  if (code === "0")
    return { text: `The app exited (exit code 0).${again}`, level: "warn" };
  return {
    text: `The app crashed with exit code ${code}.${again}`,
    level: "error",
  };
}

// Follows what every app container prints and sends it to Dokkr about once a second.
// Cursors on disk let a restarted agent go on where it stopped, without gaps or repeats.
export function createAppLogShipper(deps: LogShipperDeps) {
  const entries = new Map<string, Entry>();
  let cursors: Record<string, string> = {};
  let pending: {
    body: AppLogRequest;
    taken: { entry: Entry; count: number; dropped: number }[];
  } | null = null;
  let sending: Promise<boolean> | null = null;

  async function loadCursors() {
    try {
      const parsed: unknown = JSON.parse(
        (await deps.files.read(CURSORS_PATH)) ?? "{}",
      );
      if (typeof parsed === "object" && parsed !== null) {
        cursors = Object.fromEntries(
          Object.entries(parsed).filter(
            (pair): pair is [string, string] =>
              typeof pair[1] === "string" &&
              normalizeTimestamp(pair[1]) !== null,
          ),
        );
      }
    } catch {
      cursors = {};
    }
  }

  async function scrubberFor(id: string) {
    const result = await deps.run("docker", [
      "inspect",
      "--type",
      "container",
      "--format",
      "{{json .Config.Env}}",
      id,
    ]);
    try {
      const pairs = JSON.parse(result.stdout || "[]") as unknown;
      const env = Object.fromEntries(
        (Array.isArray(pairs) ? pairs : [])
          .filter((pair): pair is string => typeof pair === "string")
          .map((pair) => {
            const split = pair.indexOf("=");
            return [pair.slice(0, split), pair.slice(split + 1)];
          }),
      );
      return createScrubber(runtimeSecretValues(env));
    } catch {
      return createScrubber([]);
    }
  }

  function push(entry: Entry, line: Line) {
    entry.lines.push(line);
    if (entry.lines.length > MAX_BUFFERED_LINES) {
      entry.lines.shift();
      entry.dropped += 1;
    }
  }

  function take(entry: Entry, stream: FollowStream, raw: string) {
    const { at, text } = splitTimestamp(raw, deps.now());
    if (entry.readCursor !== null && at <= entry.readCursor) return;
    entry.readCursor = at;
    const scrub = entry.scrub ?? ((value: string) => value);
    push(entry, {
      at,
      stream,
      text: scrub(text.replace(/\r/g, "")).slice(0, MAX_LINE_LENGTH),
    });
  }

  async function onExit(entry: Entry) {
    entry.process = null;
    const at = nowTimestamp(deps.now());
    if (entry.stopReason !== null) {
      push(entry, {
        at,
        stream: "dokkr",
        text: entry.stopReason,
        level: "info",
      });
      entry.stopReason = null;
      return;
    }
    const inspect = await deps.run("docker", [
      "inspect",
      "--type",
      "container",
      "--format",
      "{{.State.Status}} {{.State.ExitCode}} {{.State.OOMKilled}}",
      entry.container.id,
    ]);
    // Gone: removed by Dokkr or by hand. Nothing to say.
    if (inspect.code !== 0) return;
    const line = exitLine(inspect.stdout);
    if (line) push(entry, { at, stream: "dokkr", ...line });
  }

  async function start(entry: Entry) {
    entry.scrub ??= await scrubberFor(entry.container.id);
    const since = entry.readCursor ?? cursors[entry.container.id] ?? null;
    entry.readCursor = since;
    let exited: () => void = () => undefined;
    entry.exited = new Promise<void>((resolve) => {
      exited = resolve;
    });
    entry.process = deps.follow(
      "docker",
      [
        "logs",
        "--follow",
        "--timestamps",
        ...(since ? ["--since", since] : ["--tail", String(FIRST_TAIL)]),
        entry.container.id,
      ],
      {
        onLine: (stream, raw) => take(entry, stream, raw),
        onExit: () => {
          void onExit(entry)
            .catch((error: unknown) =>
              deps.log(
                `Could not read the exit of ${entry.container.name}: ${error instanceof Error ? error.message : "error"}`,
              ),
            )
            .finally(exited);
        },
      },
    );
  }

  // Starts a follower for each running app container and forgets containers that are gone.
  async function sweep() {
    const result = await deps.run("docker", [
      "ps",
      "--all",
      "--no-trunc",
      "--filter",
      `label=${APP_LABEL}`,
      "--format",
      `{{.ID}}\t{{.Names}}\t{{.State}}\t{{.Label "${APP_LABEL}"}}\t{{.Label "${DEPLOYMENT_LABEL}"}}`,
    ]);
    if (result.code !== 0) return;
    const containers = parseContainers(result.stdout);
    const known = new Set(containers.map((container) => container.id));
    for (const container of containers) {
      if (container.state !== "running") continue;
      const entry = entries.get(container.id) ?? {
        container,
        process: null,
        exited: Promise.resolve(),
        scrub: null,
        readCursor: null,
        lines: [],
        dropped: 0,
        stopReason: null,
      };
      entries.set(container.id, entry);
      if (entry.process === null) await start(entry);
    }
    for (const [id, entry] of entries) {
      if (!known.has(id) && entry.process === null && entry.lines.length === 0)
        entries.delete(id);
    }
    let changed = false;
    for (const id of Object.keys(cursors)) {
      if (!known.has(id) && !entries.has(id)) {
        delete cursors[id];
        changed = true;
      }
    }
    if (changed) await saveCursors();
  }

  async function saveCursors() {
    await deps.files.write(CURSORS_PATH, `${JSON.stringify(cursors)}\n`, 0o600);
  }

  function nextRequest() {
    let budget = MAX_APP_LOG_LINES_PER_REQUEST;
    const batches: AppLogRequest["batches"] = [];
    const taken: { entry: Entry; count: number; dropped: number }[] = [];
    for (const entry of entries.values()) {
      if (budget <= 1 || batches.length >= MAX_BATCHES) break;
      const skipped: Line[] =
        entry.dropped > 0
          ? [
              {
                at: entry.lines[0]?.at ?? nowTimestamp(deps.now()),
                stream: "dokkr",
                text: `${entry.dropped} lines were skipped: the app printed faster than Soroi Deploy keeps logs.`,
                level: "warn",
              },
            ]
          : [];
      const lines = entry.lines.slice(0, budget - skipped.length);
      if (lines.length === 0 && skipped.length === 0) continue;
      batches.push({
        batchId: deps.newId(),
        appSlug: entry.container.appSlug,
        deploymentId: entry.container.deploymentId,
        lines: [...skipped, ...lines],
      });
      taken.push({ entry, count: lines.length, dropped: entry.dropped });
      budget -= skipped.length + lines.length;
    }
    return batches.length === 0 ? null : { body: { batches }, taken };
  }

  // Sends one request. A failed request is sent again with the same batch IDs, so Dokkr can drop
  // what it already stored. Returns false when Dokkr could not be reached.
  async function sendOnce() {
    pending ??= nextRequest();
    if (pending === null) return true;
    try {
      await deps.post(pending.body);
    } catch (error) {
      deps.log(
        `Could not send app logs: ${error instanceof Error ? error.message : "error"}`,
      );
      return false;
    }
    for (const { entry, count, dropped } of pending.taken) {
      const sent = entry.lines.splice(0, count);
      entry.dropped -= dropped;
      const last = [...sent].reverse().find((line) => line.stream !== "dokkr");
      if (last) cursors[entry.container.id] = last.at;
    }
    pending = null;
    await saveCursors();
    return true;
  }

  function hasWork() {
    return (
      pending !== null ||
      [...entries.values()].some(
        (entry) => entry.lines.length > 0 || entry.dropped > 0,
      )
    );
  }

  function flush() {
    sending ??= sendOnce().finally(() => {
      sending = null;
    });
    return sending;
  }

  return {
    loadCursors,
    sweep,
    flush,
    // Call before Dokkr stops a container, with the line its log should end on.
    expectStop(name: string, reason: string) {
      for (const entry of entries.values()) {
        if (entry.container.name === name) entry.stopReason = reason;
      }
    },
    // Call after the container stopped and before it is removed: sends its last lines.
    async drain(name: string) {
      const exits = [...entries.values()]
        .filter((entry) => entry.container.name === name)
        .map((entry) => entry.exited);
      await Promise.race([Promise.all(exits), deps.sleep(DRAIN_TIMEOUT_MS)]);
      // Other apps keep printing meanwhile, so stop after a few requests.
      for (let round = 0; round < 5 && hasWork(); round += 1) {
        if (!(await flush())) return;
      }
    },
    async run() {
      await loadCursors();
      let sweptAt = 0;
      let failures = 0;
      for (;;) {
        if (deps.now().getTime() - sweptAt >= SWEEP_EVERY_MS) {
          sweptAt = deps.now().getTime();
          await sweep().catch((error: unknown) =>
            deps.log(
              `Could not list app containers: ${error instanceof Error ? error.message : "error"}`,
            ),
          );
        }
        failures = (await flush()) ? 0 : failures + 1;
        await deps.sleep(
          failures === 0
            ? FLUSH_EVERY_MS
            : Math.min(60_000, FLUSH_EVERY_MS * 2 ** Math.min(failures, 6)),
        );
      }
    },
  };
}

export type AppLogShipper = ReturnType<typeof createAppLogShipper>;
