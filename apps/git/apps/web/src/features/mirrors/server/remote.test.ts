import { afterEach, describe, expect, test, vi } from "vitest";
import {
  cleanRemoteUrl,
  fetchEnv,
  nameFromUrl,
} from "~/features/mirrors/server/remote";

const gitConfig = (
  env: Record<string, string>,
): Record<string, string | undefined> =>
  Object.fromEntries(
    Array.from({ length: Number(env.GIT_CONFIG_COUNT) }, (_, i) => [
      env[`GIT_CONFIG_KEY_${i}`] ?? "",
      env[`GIT_CONFIG_VALUE_${i}`] ?? "",
    ]),
  );

describe("cleanRemoteUrl", () => {
  test("takes https only and drops credentials", () => {
    expect(cleanRemoteUrl("https://me:secret@example.test/a/b.git#x")).toBe(
      "https://example.test/a/b.git",
    );
    for (const bad of [
      "file:///etc",
      "http://example.test/x.git",
      "https://-oProxyCommand=x/y",
      "/tmp/repo",
      "ssh://git@example.test/x.git",
      "not a url",
    ])
      expect(cleanRemoteUrl(bad), bad).toBeNull();
  });

  test("names the repo after the URL", () => {
    expect(nameFromUrl("https://example.test/a/shop.git")).toBe("shop");
    expect(nameFromUrl("https://example.test/a/shop/")).toBe("shop");
  });
});

describe("fetchEnv", () => {
  test("puts the token in a header through git's environment", async () => {
    const pairs = gitConfig(await fetchEnv("https://example.test/a", "tok"));
    expect(pairs["protocol.allow"]).toBe("never");
    expect(pairs["protocol.https.allow"]).toBe("always");
    expect(pairs["http.extraHeader"]).toBe(
      `Authorization: Basic ${Buffer.from("x-access-token:tok").toString("base64")}`,
    );
    const env = await fetchEnv("https://example.test/a", "");
    expect(env.GIT_CONFIG_COUNT).toBe("3");
  });
});

describe("openRemote on soroi.dev", () => {
  const addresses: Record<string, string> = {
    "code.test": "93.184.216.34",
    "moved.test": "93.184.216.35",
    "inside.test": "10.0.0.5",
    "metadata.test": "169.254.169.254",
  };
  const redirects: Record<string, string> = {
    "https://93.184.216.34/a/old/info/refs?service=git-upload-pack":
      "https://moved.test/a/new.git/info/refs?service=git-upload-pack",
    "https://93.184.216.34/a/trap/info/refs?service=git-upload-pack":
      "https://metadata.test/x/info/refs?service=git-upload-pack",
  };

  async function hosted() {
    vi.stubEnv("SOROI_AUTH_DATABASE_URL", "postgres://localhost/none");
    vi.stubEnv("SOROI_DOMAIN", "soroi.dev");
    vi.doMock("node:dns/promises", () => ({
      lookup: (host: string) =>
        Promise.resolve([
          {
            address: addresses[host] ?? host,
            family: host.includes(":") ? 6 : 4,
          },
        ]),
    }));
    const fetched = vi.fn((url: URL, _init: RequestInit) => {
      const location = redirects[url.toString()];
      return Promise.resolve(
        new Response(
          null,
          location ? { status: 301, headers: { location } } : undefined,
        ),
      );
    });
    vi.stubGlobal("fetch", fetched);
    vi.resetModules();
    const { openRemote } = await import("~/features/mirrors/server/remote");
    return { openRemote, fetched };
  }

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
    vi.doUnmock("node:dns/promises");
    vi.resetModules();
  });

  test("refuses private hosts, also behind a redirect", async () => {
    const { openRemote, fetched } = await hosted();
    for (const host of [
      "127.0.0.1",
      "[::1]",
      "[::ffff:10.0.0.1]",
      "[fd00::1]",
      "100.64.0.1",
      "inside.test",
      "metadata.test",
    ])
      await expect(openRemote(`https://${host}/a/b`, ""), host).rejects.toThrow(
        "private network",
      );
    expect(fetched).not.toHaveBeenCalled();
    await expect(openRemote("https://code.test/a/trap", "")).rejects.toThrow(
      "private network",
    );
  });

  test("git connects to the checked address, and the token stays on its host", async () => {
    const { openRemote, fetched } = await hosted();
    const { url, env } = await openRemote("https://code.test/a/old", "tok");
    expect(url).toBe("https://moved.test/a/new.git");
    const config = gitConfig(env);
    expect(config["http.curloptResolve"]).toBe("moved.test:443:93.184.216.35");
    expect(config["http.followRedirects"]).toBe("false");
    expect(config["http.extraHeader"]).toBeUndefined();
    const sent = fetched.mock.calls.map(
      ([, init]) => new Headers(init.headers),
    );
    expect(sent.map((h) => h.get("host"))).toEqual(["code.test", "moved.test"]);
    expect(sent.map((h) => h.has("authorization"))).toEqual([true, false]);
  });
});
