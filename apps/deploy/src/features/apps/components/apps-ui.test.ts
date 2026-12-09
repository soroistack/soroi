import type { AppDetailData } from "~/features/apps/components/app-detail-types";
import { describe, expect, it } from "vitest";
import {
  adviceView,
  formatMonthlyDelta,
} from "~/features/apps/components/advice-view";
import {
  appStateView,
  canRollBackTo,
  commitUrl,
  firstLine,
  formatDuration,
  liveUrls,
  serverFitHint,
  usageBars,
  appDiskLine,
} from "~/features/apps/components/app-status";
import {
  appendChunk,
  countByStream,
  emptyLog,
  filterLines,
  logText,
  stripAnsi,
} from "~/features/apps/components/deploy-log";
import {
  initialNewApp,
  NEW_SERVER,
  postgresPlanOf,
  toCreateAppInput,
  toProjectInput,
  validateNewApp,
} from "~/features/apps/components/new-app-form";
import {
  CPU_PRESETS,
  cpuPresetLabel,
  limitChoiceOf,
  MEMORY_PRESETS_MB,
  memoryPresetLabel,
  settingsFormOf,
  settingsPatch,
  validateSettings,
} from "~/features/apps/components/settings-form";
import { createFormat } from "~/features/i18n/format";
import { createTranslator } from "~/features/i18n/translator";

const en = createTranslator("en");

function viewOf(input: Parameters<typeof appStateView>[0]) {
  const view = appStateView(input);
  return { dot: view.dot, label: en(view.labelKey) };
}

const enFormat = createFormat("en");

describe("deploy log buffer", () => {
  it("appends chunks in order and ignores ones it already has", () => {
    let log = emptyLog();
    log = appendChunk(log, { position: 1, stream: "build", lines: ["a", "b"] });
    log = appendChunk(log, { position: 3, stream: "deploy", lines: ["c"] });
    const replayed = appendChunk(log, {
      position: 3,
      stream: "deploy",
      lines: ["c"],
    });
    expect(replayed).toBe(log);
    expect(
      appendChunk(log, { position: 2, stream: "build", lines: ["x"] }),
    ).toBe(log);
    expect(log.lines.map((line) => line.text)).toEqual(["a", "b", "c"]);
    expect(log.lastPosition).toBe(3);
    expect(new Set(log.lines.map((line) => line.id)).size).toBe(3);
  });

  it("keeps only the newest lines and counts the dropped ones", () => {
    let log = emptyLog();
    for (let position = 1; position <= 4; position += 1) {
      log = appendChunk(
        log,
        { position, stream: "build", lines: [`${position}a`, `${position}b`] },
        5,
      );
    }
    expect(log.lines.map((line) => line.text)).toEqual([
      "2b",
      "3a",
      "3b",
      "4a",
      "4b",
    ]);
    expect(log.dropped).toBe(3);
  });

  it("strips colors, keeps red and yellow as tones, and shows the last progress frame", () => {
    expect(stripAnsi("\u001b[1;31merror\u001b[0m: \u001b[2Kboom")).toBe(
      "error: boom",
    );
    const log = appendChunk(emptyLog(), {
      position: 1,
      stream: "build",
      lines: [
        "\u001b[31mnpm ERR! missing script\u001b[0m",
        "\u001b[33mwarn\u001b[0m deprecated",
        "\u001b[32mok\u001b[0m",
        "10%\r50%\r100%",
      ],
    });
    expect(log.lines.map((line) => [line.text, line.tone])).toEqual([
      ["npm ERR! missing script", "danger"],
      ["warn deprecated", "flare"],
      ["ok", null],
      ["100%", null],
    ]);
  });

  it("filters by stream, counts and copies", () => {
    let log = emptyLog();
    log = appendChunk(log, {
      position: 1,
      stream: "build",
      lines: ["b1", "b2"],
    });
    log = appendChunk(log, { position: 2, stream: "release", lines: ["r1"] });
    log = appendChunk(log, { position: 3, stream: "runtime", lines: ["up"] });
    const shown = filterLines(
      log.lines,
      new Set(["build", "runtime"] as const),
    );
    expect(shown.map((line) => line.text)).toEqual(["b1", "b2", "up"]);
    expect(countByStream(log.lines)).toEqual({
      build: 2,
      release: 1,
      deploy: 0,
      runtime: 1,
    });
    expect(logText(shown)).toBe("[build] b1\n[build] b2\n[runtime] up");
  });
});

describe("status wording", () => {
  it("names a running deploy before the app status", () => {
    const base = { domains: [], live: null, lastDeployment: null } as const;
    expect(viewOf({ ...base, status: "live" })).toEqual({
      dot: "running",
      label: "Live",
    });
    expect(
      viewOf({
        ...base,
        status: "live",
        lastDeployment: { status: "building" },
      }).label,
    ).toBe("Building");
    expect(
      viewOf({
        ...base,
        status: "failed",
        lastDeployment: { status: "failed" },
      }).label,
    ).toBe("Deploy failed");
    expect(viewOf({ ...base, status: "new" }).label).toBe("Not deployed yet");
  });

  it("shows a live app as offline when no domain answers or its container is down", () => {
    const live = {
      status: "live",
      lastDeployment: null,
      live: { state: "running" },
    } as const;
    expect(viewOf({ ...live, domains: [{ status: "pending_dns" }] })).toEqual({
      dot: "error",
      label: "Offline",
    });
    expect(viewOf({ ...live, domains: [{ status: "error" }] }).label).toBe(
      "Offline",
    );
    expect(
      viewOf({
        ...live,
        domains: [{ status: "error" }, { status: "active" }],
      }).label,
    ).toBe("Live");
    expect(
      viewOf({ ...live, domains: [], live: { state: "restarting" } }).label,
    ).toBe("Offline");
    expect(viewOf({ ...live, domains: [], live: null }).label).toBe("Live");
    expect(
      viewOf({
        ...live,
        status: "stopped",
        domains: [{ status: "error" }],
      }).label,
    ).toBe("Stopped");
  });

  it("formats durations, commit lines and links", () => {
    expect(formatDuration(null)).toBe("—");
    expect(formatDuration(42_400)).toBe("42 s");
    expect(formatDuration(185_000)).toBe("3 min 5 s");
    expect(formatDuration(120_000)).toBe("2 min");
    expect(formatDuration(3_720_000)).toBe("1 h 2 min");
    expect(firstLine("Fix cart\n\nLong body")).toBe("Fix cart");
    expect(firstLine("x".repeat(80), 10)).toBe(`${"x".repeat(9)}…`);
    expect(firstLine(null)).toBe("");
    expect(commitUrl("github", "acme/shop", "abc")).toBe(
      "https://github.com/acme/shop/commit/abc",
    );
    expect(commitUrl("gitlab", "acme/shop", "abc")).toBe(
      "https://gitlab.com/acme/shop/-/commit/abc",
    );
    expect(commitUrl(null, "acme/shop", "abc")).toBeNull();
  });

  it("offers roll back only to earlier deploys that ran", () => {
    const base = { id: "d1", image: "dokkr/shop:d1" };
    expect(canRollBackTo({ ...base, status: "superseded" }, "d2")).toBe(true);
    expect(canRollBackTo({ ...base, status: "superseded" }, "d1")).toBe(false);
    expect(canRollBackTo({ ...base, status: "failed" }, "d2")).toBe(false);
    expect(canRollBackTo({ ...base, status: "live", image: null }, "d2")).toBe(
      false,
    );
  });

  it("lists active domains first and shows usage bars", () => {
    expect(
      liveUrls([
        { domain: "new.example.com", status: "pending_dns" },
        { domain: "shop.example.com", status: "active" },
      ]).map((entry) => [entry.url, entry.active]),
    ).toEqual([
      ["https://shop.example.com", true],
      ["https://new.example.com", false],
    ]);
    expect(appDiskLine(en, null)).toBeNull();
    expect(appDiskLine(en, { imageBytes: null, dataBytes: null })).toBeNull();
    expect(
      appDiskLine(en, { imageBytes: 1_100_000_000, dataBytes: 120_000_000 }),
    ).toBe("Disk 1.2 GB · image 1.1 GB, data 120 MB");
    expect(appDiskLine(en, { imageBytes: 352_000_000 })).toBe(
      "Disk 352 MB · image 352 MB",
    );
    expect(usageBars(null)).toBeNull();
    expect(
      usageBars({ cpuPercent: 140, memoryBytes: 256, memoryLimitBytes: 512 }),
    ).toEqual({ cpuPercent: 100, memoryPercent: 50 });
    expect(serverFitHint(en, { appCount: 3, memoryPercent: 55 })).toBe(
      "3 apps, 45% RAM free",
    );
    expect(serverFitHint(en, { appCount: 0, memoryPercent: null })).toBe(
      "No apps yet, no live data yet",
    );
  });
});

describe("advice banner", () => {
  const apps = [
    { id: "a1", slug: "shop", name: "shop" },
    { id: "a2", slug: "api", name: "api" },
  ];

  it("turns busy advice into upgrade and move buttons", () => {
    const view = adviceView(
      en,
      enFormat,
      {
        kind: "cpu",
        message:
          "CPU averaged 85% over 24 h: upgrade to CX33 (+€3.40/mo) or move shop to a new server.",
        upgrade: { serverType: "cx33", deltaMonthlyCents: 340 },
        moveApp: "shop",
      },
      apps,
    );
    expect(view.tone).toBe("flare");
    expect(view.upgrade?.label).toBe("Upgrade to CX33 (+€3.40/mo)");
    expect(view.move).toEqual({
      appId: "a1",
      appName: "shop",
      label: "Move shop to a new server",
    });
  });

  it("keeps quiet advice without buttons", () => {
    const room = adviceView(
      en,
      enFormat,
      { kind: "room", message: "There is room for more apps." },
      apps,
    );
    expect(room).toMatchObject({ tone: "ion", upgrade: null, move: null });
    expect(
      adviceView(en, enFormat, { kind: "collecting", message: "Wait." }, apps)
        .tone,
    ).toBe("neutral");
    expect(
      adviceView(
        en,
        enFormat,
        {
          kind: "memory",
          message: "Memory use averaged 90% over 24 h.",
          upgrade: null,
          moveApp: "gone",
        },
        apps,
      ).move,
    ).toBeNull();
  });

  it("signs monthly price changes", () => {
    expect(formatMonthlyDelta(enFormat, 340)).toBe("+€3.40/mo");
    expect(formatMonthlyDelta(enFormat, -125)).toBe("−€1.25/mo");
  });
});

describe("new app form", () => {
  const base = initialNewApp({ appServerIds: ["s1"] });
  const filled = {
    ...base,
    name: "shop",
    git: { connectionId: "c1", repo: "acme/shop", branch: "main" },
  };

  it("starts on the first app server with port 3000, or a new server when there is none", () => {
    expect(base).toMatchObject({ server: "s1", port: "3000", source: "git" });
    expect(initialNewApp({ appServerIds: [] }).server).toBe(NEW_SERVER);
    expect(
      initialNewApp({
        appServerIds: ["s1"],
        from: {
          name: "shop",
          git: { connectionId: "c1", repo: "acme/shop", branch: "main" },
          port: 8080,
        },
      }),
    ).toMatchObject({ name: "shop-2", server: NEW_SERVER, port: "8080" });
  });

  it("asks for a repo, a valid port, and a repo for a new server", () => {
    expect(validateNewApp(filled)).toEqual({});
    const empty = validateNewApp(base);
    expect(empty.name).toBeDefined();
    expect(empty.repo).toBe("Pick a repository and a branch.");
    expect(validateNewApp({ ...filled, port: "70000" }).port).toBeDefined();
    expect(
      validateNewApp({ ...filled, source: "image", server: NEW_SERVER }).server,
    ).toContain("starts from a repo");
    expect(
      validateNewApp({ ...filled, postgres: true, postgresKind: "dedicated" })
        .postgres,
    ).toContain("comes with a new server");
    expect(
      validateNewApp({ ...filled, postgres: true, postgresKind: "shared" }),
    ).toEqual({});
  });

  it("prices the shared database free and the dedicated one by its quote", () => {
    expect(postgresPlanOf({ ...filled, postgres: false }, 649)).toEqual({
      step: null,
      monthlyCents: 0,
    });
    expect(
      postgresPlanOf({ ...filled, postgres: true }, 649).monthlyCents,
    ).toBe(0);
    expect(
      postgresPlanOf(
        { ...filled, postgres: true, postgresKind: "dedicated" },
        649,
      ).monthlyCents,
    ).toBe(649);
  });

  it("builds the create and project inputs", () => {
    expect(toCreateAppInput(filled)).toEqual({
      serverId: "s1",
      name: "shop",
      source: {
        kind: "git",
        connectionId: "c1",
        repo: "acme/shop",
        branch: "main",
      },
      port: 3000,
      deployNow: true,
      database: "none",
    });
    expect(toCreateAppInput({ ...filled, postgres: true }).database).toBe(
      "shared",
    );
    expect(
      toProjectInput(
        {
          ...filled,
          server: NEW_SERVER,
          postgres: true,
          postgresKind: "dedicated",
        },
        "hel1",
      ).database,
    ).toBe("dedicated");
    expect(
      toProjectInput({ ...filled, server: NEW_SERVER, postgres: true }, "hel1"),
    ).toMatchObject({
      name: "shop",
      size: "small",
      location: "hel1",
      database: "shared",
      app: {
        connectionId: "c1",
        repo: "acme/shop",
        branch: "main",
        port: 3000,
      },
    });
  });
});

describe("persistent folder setting", () => {
  const app = {
    git: null,
    settings: {
      port: 3000,
      healthCheckPath: "/",
      memoryMb: 512,
      cpus: 0.5,
      releaseCommand: null,
      dataPath: null,
      build: {
        mode: "auto",
        rootDirectory: ".",
        dockerfilePath: "Dockerfile",
        buildCommand: null,
        startCommand: null,
      },
    },
  } as unknown as AppDetailData;

  it("accepts a folder and refuses / and paths that climb out", () => {
    const state = settingsFormOf(app);
    expect(validateSettings({ ...state, dataPath: "/app/data" })).toEqual({});
    expect(validateSettings({ ...state, dataPath: "" })).toEqual({});
    expect(
      validateSettings({ ...state, dataPath: "/" }).dataPath,
    ).toBeDefined();
    expect(
      validateSettings({ ...state, dataPath: "/app/../etc" }).dataPath,
    ).toBeDefined();
    expect(
      validateSettings({ ...state, dataPath: "app/data" }).dataPath,
    ).toBeDefined();
  });

  it("sends only the changed folder, and null to remove it", () => {
    const state = settingsFormOf(app);
    expect(settingsPatch(app, { ...state, dataPath: " /app/data " })).toEqual({
      dataPath: "/app/data",
    });
    const withFolder = {
      ...app,
      settings: { ...app.settings, dataPath: "/app/data" },
    } as AppDetailData;
    expect(
      settingsPatch(withFolder, {
        ...settingsFormOf(withFolder),
        dataPath: "",
      }),
    ).toEqual({ dataPath: null });
  });
});

describe("deploy on push setting", () => {
  const app = {
    git: { connectionId: "c1", repo: "acme/shop", branch: "main" },
    deployOnPush: true,
    settings: {
      port: 3000,
      healthCheckPath: "/",
      memoryMb: 512,
      cpus: 0.5,
      releaseCommand: null,
      dataPath: null,
      build: {
        mode: "auto",
        rootDirectory: ".",
        dockerfilePath: "Dockerfile",
        buildCommand: null,
        startCommand: null,
      },
    },
  } as unknown as AppDetailData;

  it("sends deployOnPush only when the switch changed", () => {
    const state = settingsFormOf(app);
    expect(settingsPatch(app, state)).toBeNull();
    expect(settingsPatch(app, { ...state, deployOnPush: false })).toEqual({
      deployOnPush: false,
    });
  });

  it("sends it for an image app, where it holds CI images, but never a branch", () => {
    const image = {
      ...app,
      sourceMode: "image",
      git: null,
    } as AppDetailData;
    expect(
      settingsPatch(image, {
        ...settingsFormOf(image),
        deployOnPush: false,
        branch: "other",
      }),
    ).toEqual({ deployOnPush: false });
  });
});

describe("limit presets", () => {
  it("picks the preset a typed limit equals", () => {
    expect(limitChoiceOf("512", MEMORY_PRESETS_MB)).toBe("512");
    expect(limitChoiceOf(" 1024 ", MEMORY_PRESETS_MB)).toBe("1024");
    expect(limitChoiceOf("1.0", CPU_PRESETS)).toBe("1");
    expect(limitChoiceOf("0.25", CPU_PRESETS)).toBe("0.25");
  });

  it("shows other values and unfinished input as custom", () => {
    expect(limitChoiceOf("640", MEMORY_PRESETS_MB)).toBe("custom");
    expect(limitChoiceOf("", MEMORY_PRESETS_MB)).toBe("custom");
    expect(limitChoiceOf("0.", CPU_PRESETS)).toBe("custom");
    expect(limitChoiceOf("1.5", CPU_PRESETS)).toBe("custom");
  });

  it("names presets in MB below 1 GB and in GB above", () => {
    expect(MEMORY_PRESETS_MB.map(memoryPresetLabel)).toEqual([
      "256 MB",
      "512 MB",
      "768 MB",
      "1 GB",
      "2 GB",
      "4 GB",
    ]);
    expect(CPU_PRESETS.map(cpuPresetLabel)).toEqual([
      "0.25 cores",
      "0.5 cores",
      "1 core",
      "2 cores",
      "4 cores",
    ]);
  });
});
