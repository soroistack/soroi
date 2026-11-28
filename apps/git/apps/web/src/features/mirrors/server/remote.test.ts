import { describe, expect, test } from "vitest";
import {
  cleanRemoteUrl,
  fetchEnv,
  nameFromUrl,
} from "~/features/mirrors/server/remote";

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
  test("puts the token in a header through git's environment", () => {
    const env = fetchEnv("tok");
    const pairs: Record<string, string | undefined> = Object.fromEntries(
      Array.from({ length: Number(env.GIT_CONFIG_COUNT) }, (_, i) => [
        env[`GIT_CONFIG_KEY_${i}`] ?? "",
        env[`GIT_CONFIG_VALUE_${i}`] ?? "",
      ]),
    );
    expect(pairs["protocol.allow"]).toBe("never");
    expect(pairs["protocol.https.allow"]).toBe("always");
    expect(pairs["http.extraHeader"]).toBe(
      `Authorization: Basic ${Buffer.from("x-access-token:tok").toString("base64")}`,
    );
    expect(fetchEnv("").GIT_CONFIG_COUNT).toBe("3");
  });
});
