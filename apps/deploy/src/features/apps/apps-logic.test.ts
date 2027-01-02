import { describe, expect, it } from "vitest";
import {
  branchOfRef,
  gitOnlyBuildLines,
  setEnvRequest,
  slugify,
  startCommandFitsImages,
  updateAppSettingsInput,
} from "~/features/apps/apps";
import { ciSnippets } from "~/features/apps/ci-snippets";
import {
  canTransition,
  planQueue,
  sourcesFor,
} from "~/features/apps/server/deployment-state";
import {
  apexOf,
  recordNameIn,
  serverIpv6,
} from "~/features/apps/server/domains";
import {
  createConnectState,
  verifyConnectState,
} from "~/features/apps/server/git-connect";
import {
  openHostCommand,
  sealHostCommand,
} from "~/features/apps/server/host-commands";

// Reversible stand-in: the test only checks that plaintext never sits in the payload.
const box = {
  encrypt: (plain: string) => `enc(${Buffer.from(plain).toString("base64")})`,
  decrypt: (stored: string) =>
    Buffer.from(stored.slice(4, -1), "base64").toString(),
};

const APP = {
  id: "11111111-1111-4111-8111-111111111111",
  slug: "shop",
  port: 3000,
  resourceMode: "reserved" as const,
  memoryMb: 512,
  cpus: 1,
  healthCheckPath: "/",
  publicPorts: [],
};
const DEPLOYMENT_ID = "22222222-2222-4222-8222-222222222222";
const SHA = "a".repeat(40);

describe("host command sealing", () => {
  it("stores env values and registry passwords encrypted, never in plaintext", () => {
    const payload = sealHostCommand(
      {
        type: "deployApp",
        deploymentId: DEPLOYMENT_ID,
        app: APP,
        source: {
          kind: "image",
          image: "ghcr.io/acme/web:1",
          registryUser: "acme",
          registryPassword: "reg-pass-123",
        },
        build: {
          mode: "auto",
          dockerfilePath: "Dockerfile",
          rootDirectory: ".",
        },
        env: { API_KEY: "sk-live-999" },
        domains: [],
      },
      box,
    );
    const text = JSON.stringify(payload);
    expect(text).not.toContain("sk-live-999");
    expect(text).not.toContain("reg-pass-123");
    expect(payload).not.toHaveProperty("env");
    const opened = openHostCommand(payload, box, null);
    expect(opened).toMatchObject({
      env: { API_KEY: "sk-live-999" },
      source: { registryPassword: "reg-pass-123" },
    });
  });

  it("queues git deploys without a clone token and adds the minted one on claim", () => {
    const payload = sealHostCommand(
      {
        type: "deployApp",
        deploymentId: DEPLOYMENT_ID,
        app: APP,
        source: {
          kind: "git",
          repoUrl: "https://github.com/acme/web.git",
          ref: "main",
          commitSha: SHA,
        },
        build: {
          mode: "auto",
          dockerfilePath: "Dockerfile",
          rootDirectory: ".",
        },
        env: {},
        domains: ["shop.example.com"],
      },
      box,
    );
    expect(JSON.stringify(payload)).not.toContain("cloneToken");
    const opened = openHostCommand(payload, box, "ghs_fresh");
    expect(opened).toMatchObject({
      source: { kind: "git", cloneToken: "ghs_fresh" },
    });
  });

  it("puts every secret under an encrypted key that the result wipes", () => {
    const payload = sealHostCommand(
      {
        type: "rollbackApp",
        deploymentId: DEPLOYMENT_ID,
        app: APP,
        image: "dokkr/shop:x",
        env: { A: "1" },
      },
      box,
    );
    expect(
      Object.keys(payload).filter((key) => key.startsWith("encrypted")),
    ).toEqual(["encrypted:env"]);
  });
});

describe("deployment state machine", () => {
  it("allows only forward moves", () => {
    expect(canTransition("queued", "building")).toBe(true);
    expect(canTransition("building", "releasing")).toBe(true);
    expect(canTransition("releasing", "live")).toBe(true);
    expect(canTransition("live", "superseded")).toBe(true);
    expect(canTransition("queued", "cancelled")).toBe(true);
    expect(canTransition("building", "cancelled")).toBe(false);
    expect(canTransition("failed", "live")).toBe(false);
    expect(canTransition("live", "failed")).toBe(false);
    expect(canTransition("cancelled", "building")).toBe(false);
    expect(sourcesFor("live").sort()).toEqual(["building", "releasing"]);
  });

  it("runs the newest queued deployment when nothing builds and cancels the older ones", () => {
    expect(
      planQueue([
        { id: "a", number: 1, status: "queued" },
        { id: "b", number: 2, status: "queued" },
        { id: "c", number: 3, status: "queued" },
      ]),
    ).toEqual({ dispatch: "c", cancel: ["b", "a"] });
  });

  it("keeps the newest one waiting while another builds", () => {
    expect(
      planQueue([
        { id: "a", number: 1, status: "building" },
        { id: "b", number: 2, status: "queued" },
        { id: "c", number: 3, status: "queued" },
      ]),
    ).toEqual({ dispatch: null, cancel: ["b"] });
    expect(planQueue([{ id: "a", number: 1, status: "releasing" }])).toEqual({
      dispatch: null,
      cancel: [],
    });
  });
});

describe("app names, refs and env values", () => {
  it("slugifies names for containers", () => {
    expect(slugify("My Shop!")).toBe("my-shop");
    expect(slugify("---")).toBe("app");
  });

  it("deploys only branch pushes", () => {
    expect(branchOfRef("refs/heads/feature/x")).toBe("feature/x");
    expect(branchOfRef("refs/tags/v1")).toBeNull();
  });

  it("refuses env values with line breaks and bad keys", () => {
    const appId = "33333333-3333-4333-8333-333333333333";
    expect(
      setEnvRequest.safeParse({ appId, vars: { A: "x\ny" } }).success,
    ).toBe(false);
    expect(
      setEnvRequest.safeParse({ appId, vars: { "bad-key": "x" } }).success,
    ).toBe(false);
    expect(
      setEnvRequest.safeParse({ appId, vars: { GOOD_KEY: "x y" } }).success,
    ).toBe(true);
  });
});

describe("domain helpers", () => {
  it("finds the zone Soroi Deploy makes for a domain", () => {
    expect(apexOf("shop.example.com")).toBe("example.com");
    expect(apexOf("example.com")).toBe("example.com");
    expect(apexOf("a.b.example.co.uk")).toBe("example.co.uk");
    expect(apexOf("shop.example.ee")).toBe("example.ee");
  });

  it("names records relative to the zone", () => {
    expect(recordNameIn("example.com", "example.com")).toBe("@");
    expect(recordNameIn("a.b.example.com", "example.com")).toBe("a.b");
  });

  it("uses ::1 of the server's IPv6 network", () => {
    expect(serverIpv6("2001:db8:1:2::/64")).toBe("2001:db8:1:2::1");
    expect(serverIpv6(null)).toBeNull();
  });
});

describe("git connect state", () => {
  const now = new Date("2026-10-30T10:00:00Z");
  const base = {
    workspaceId: "44444444-4444-4444-8444-444444444444",
    userId: "user-1",
    provider: "github" as const,
    now,
  };

  it("round-trips for the same person and provider", () => {
    const state = createConnectState(base, "secret");
    expect(
      verifyConnectState(state, {
        secret: "secret",
        now,
        provider: "github",
        userId: "user-1",
      }),
    ).toMatchObject({ w: base.workspaceId });
  });

  it("refuses another person, provider, a forged MAC and an expired state", () => {
    const state = createConnectState(base, "secret");
    const check = (
      value: string,
      over: Partial<{
        userId: string;
        provider: "github" | "gitlab";
        now: Date;
        secret: string;
      }> = {},
    ) =>
      verifyConnectState(value, {
        secret: over.secret ?? "secret",
        now: over.now ?? now,
        provider: over.provider ?? "github",
        userId: over.userId ?? "user-1",
      });
    expect(check(state, { userId: "user-2" })).toBeNull();
    expect(check(state, { provider: "gitlab" })).toBeNull();
    expect(check(state, { secret: "other" })).toBeNull();
    expect(
      check(state, { now: new Date(now.getTime() + 16 * 60 * 1000) }),
    ).toBeNull();
    expect(check(`${state.split(".")[0]}.AAAA`)).toBeNull();
  });
});

describe("public ports", () => {
  const parse = (publicPorts: unknown) =>
    updateAppSettingsInput.safeParse({
      appId: "00000000-0000-4000-8000-000000000000",
      publicPorts,
    }).success;

  it("takes TCP and UDP ports from 1024, once each", () => {
    expect(
      parse([
        { port: 7881, protocol: "tcp" },
        { port: 7882, protocol: "udp" },
        { port: 7882, protocol: "tcp" },
      ]),
    ).toBe(true);
    expect(parse([])).toBe(true);
    expect(
      parse([
        { port: 7882, protocol: "udp" },
        { port: 7882, protocol: "udp" },
      ]),
    ).toBe(false);
  });

  it("refuses ports the server uses, but lets an app receive mail", () => {
    expect(parse([{ port: 25, protocol: "tcp" }])).toBe(true);
    expect(parse([{ port: 22, protocol: "tcp" }])).toBe(false);
    expect(parse([{ port: 443, protocol: "tcp" }])).toBe(false);
    expect(parse([{ port: 15432, protocol: "tcp" }])).toBe(false);
  });
});

describe("build settings of image apps", () => {
  const build = {
    mode: "auto" as const,
    rootDirectory: ".",
    dockerfilePath: "Dockerfile",
  };

  it("parses a build patch without filling in defaults for the other fields", () => {
    const parsed = updateAppSettingsInput.parse({
      appId: "00000000-0000-4000-8000-000000000000",
      build: { startCommand: "bun server.ts" },
    });
    expect(parsed.build).toEqual({ startCommand: "bun server.ts" });
  });

  it("keeps a start command for CI images unless Railpack baked it in", () => {
    expect(startCommandFitsImages(build, "railpack")).toBe(false);
    expect(startCommandFitsImages(build, "dockerfile")).toBe(true);
    expect(startCommandFitsImages(build, "image")).toBe(true);
    expect(startCommandFitsImages(build, null)).toBe(true);
    expect(startCommandFitsImages({ ...build, mode: "railpack" }, null)).toBe(
      false,
    );
  });

  it("names the build settings that stop applying", () => {
    expect(gitOnlyBuildLines(build)).toEqual([
      "build mode auto (Dockerfile, else detect the language)",
    ]);
    expect(
      gitOnlyBuildLines({
        mode: "dockerfile",
        rootDirectory: "apps/site",
        dockerfilePath: "docker/Dockerfile",
        buildCommand: "ignored by Dockerfile builds",
      }),
    ).toEqual([
      "build mode Dockerfile",
      "root directory apps/site",
      "Dockerfile path docker/Dockerfile",
      "build command `ignored by Dockerfile builds`",
    ]);
  });
});

describe("CI snippets", () => {
  const plainBuild = {
    mode: "auto" as const,
    rootDirectory: ".",
    dockerfilePath: "Dockerfile",
  };
  const shop = {
    name: "shop",
    slug: "shop",
    branch: "main",
    gitProvider: "github" as const,
    build: plainBuild,
  };

  it("build, push and call the deploy hook with the token from a CI secret", () => {
    const [github, gitlab] = ciSnippets(shop, "https://dokkr.test");
    expect(github?.content).toContain('"https://dokkr.test/api/deploy"');
    expect(github?.path).toBe(".github/workflows/soroi-deploy.yml");
    expect(github?.content).toContain("${{ secrets.SOROI_DEPLOY_TOKEN }}");
    expect(github?.content).toContain("docker/build-push-action");
    expect(gitlab?.content).toContain("$CI_REGISTRY_IMAGE:$CI_COMMIT_SHA");
    expect(gitlab?.content).toContain("Bearer $SOROI_DEPLOY_TOKEN");
    for (const snippet of [github, gitlab]) {
      expect(snippet?.content).not.toContain("undefined");
    }
  });

  it("builds a GitHub repo's Dockerfile on GitHub and pushes it to ghcr.io/<owner>/<app>", () => {
    const [github] = ciSnippets(
      {
        ...shop,
        branch: "release",
        build: {
          mode: "dockerfile",
          rootDirectory: "./apps/web/",
          dockerfilePath: "docker/Dockerfile",
        },
      },
      "https://dokkr.test",
    );
    if (!github) throw new Error("No GitHub snippet.");
    const content = github.content;
    expect(github.provider).toBe("github");
    expect(content).toContain('branches: ["release"]');
    expect(content).toContain("packages: write");
    expect(content).toContain('context: "apps/web"');
    expect(content).toContain('file: "apps/web/docker/Dockerfile"');
    expect(content).toContain(
      'echo "ref=ghcr.io/${GITHUB_REPOSITORY_OWNER,,}/shop:${GITHUB_SHA}" >> "$GITHUB_OUTPUT"',
    );
    expect(content).toContain("password: ${{ secrets.GITHUB_TOKEN }}");
    // Every action is pinned to a major version.
    const actions = [...content.matchAll(/uses: (\S+)/g)].map(
      (match) => match[1],
    );
    expect(actions).toEqual([
      "actions/checkout@v7",
      "docker/setup-buildx-action@v4",
      "docker/login-action@v4",
      "docker/build-push-action@v7",
    ]);
    // The hook gets the same payload as from every other CI.
    expect(content).toContain(
      "'{image: $image, commitSha: $sha, message: $msg}'",
    );
    expect(content).toContain(
      "SOROI_DEPLOY_TOKEN: ${{ secrets.SOROI_DEPLOY_TOKEN }}",
    );
    expect(content).toContain('-H "Authorization: Bearer $SOROI_DEPLOY_TOKEN"');
    expect(github.secrets.map((secret) => secret.name)).toEqual([
      "SOROI_DEPLOY_TOKEN",
    ]);
    expect(content).not.toMatch(/\t/);
  });

  it("sends image apps to the file, not to build settings they no longer have", () => {
    const [github] = ciSnippets(
      { ...shop, sourceMode: "image" },
      "https://dokkr.test",
    );
    expect(github?.notes[0]).toBe(
      "The workflow builds Dockerfile with the repository root as the build context, like Soroi Deploy's build on the server did. Change both in the file.",
    );
  });

  it("names the app in the body when CI uses a workspace token", () => {
    const [github, gitlab] = ciSnippets(
      shop,
      "https://dokkr.test",
      "workspace",
    );
    for (const snippet of [github, gitlab]) {
      expect(snippet?.content).toContain("--arg app 'shop'");
      expect(snippet?.content).toContain(
        "'{app: $app, image: $image, commitSha: $sha, message: $msg}'",
      );
      expect(snippet?.content).toContain(
        '-H "Authorization: Bearer $SOROI_WORKSPACE_TOKEN"',
      );
      expect(snippet?.content).not.toContain("SOROI_DEPLOY_TOKEN");
      expect(snippet?.secrets.map((secret) => secret.name)).toEqual([
        "SOROI_WORKSPACE_TOKEN",
      ]);
    }
    expect(github?.content).toContain(
      "SOROI_WORKSPACE_TOKEN: ${{ secrets.SOROI_WORKSPACE_TOKEN }}",
    );
    const [appGithub] = ciSnippets(shop, "https://dokkr.test");
    expect(appGithub?.content).not.toContain("$app");
  });

  it("pushes to Docker Hub with the Docker Hub login from CI settings", () => {
    const [github, gitlab] = ciSnippets(
      shop,
      "https://dokkr.test",
      "app",
      "dockerhub",
    );
    if (!github || !gitlab) throw new Error("Missing snippets.");
    expect(github.registry).toBe("dockerhub");
    expect(github.content).toContain(
      'echo "ref=docker.io/${{ vars.DOCKERHUB_USERNAME }}/shop:${GITHUB_SHA}" >> "$GITHUB_OUTPUT"',
    );
    expect(github.content).toContain(
      "password: ${{ secrets.DOCKERHUB_TOKEN }}",
    );
    expect(github.content).not.toContain("ghcr.io");
    expect(github.content).not.toContain("packages: write");
    expect(github.secrets.map(({ name, kind }) => [name, kind])).toEqual([
      ["SOROI_DEPLOY_TOKEN", "secret"],
      ["DOCKERHUB_USERNAME", "variable"],
      ["DOCKERHUB_TOKEN", "secret"],
    ]);
    expect(gitlab.content).toContain(
      "IMAGE: docker.io/$DOCKERHUB_USERNAME/shop:$CI_COMMIT_SHA",
    );
    expect(gitlab.content).toContain(
      '- echo "$DOCKERHUB_TOKEN" | docker login -u "$DOCKERHUB_USERNAME" --password-stdin',
    );
    expect(gitlab.content).not.toContain("CI_REGISTRY");
    // Only secrets get the masked advice; the username stays readable.
    expect(
      gitlab.secrets
        .filter((secret) => secret.description.includes("masked"))
        .map((secret) => secret.name),
    ).toEqual(["SOROI_DEPLOY_TOKEN", "DOCKERHUB_TOKEN"]);
    for (const snippet of [github, gitlab]) {
      expect(snippet.content).toContain("--data @-");
      expect(snippet.content).not.toContain("undefined");
    }
  });

  it("builds from the root with the default Dockerfile", () => {
    const [github, gitlab] = ciSnippets(shop, "https://dokkr.test");
    expect(github?.content).toContain('context: "."');
    expect(github?.content).toContain('file: "Dockerfile"');
    expect(gitlab?.content).toContain(
      `- "docker build -f 'Dockerfile' -t \\"$IMAGE\\" '.'"`,
    );
  });

  it("puts the repo's own provider first and warns when there is no Dockerfile", () => {
    const snippets = ciSnippets(
      {
        ...shop,
        gitProvider: "gitlab",
        build: { ...plainBuild, mode: "railpack", rootDirectory: "web" },
      },
      "https://dokkr.test",
    );
    expect(snippets.map((snippet) => snippet.provider)).toEqual([
      "gitlab",
      "github",
    ]);
    expect(snippets[0]?.content).toContain(
      `"docker build -f 'web/Dockerfile' -t \\"$IMAGE\\" 'web'"`,
    );
    expect(snippets[0]?.notes[0]).toMatch(/add one there first/);
  });
});
