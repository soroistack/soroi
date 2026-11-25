import { spawnSync } from "node:child_process";
import { describe, expect, it } from "vitest";
import { decodeCloudInitFiles } from "~/features/databases/engines/postgres/cloud-init";

import {
  renderHostCloudInit,
  renderHostInstallScript,
} from "./host-cloud-init";

const INPUT = {
  orbitBaseUrl: "https://dokkr.dev",
  bootstrapToken: "oap_bootstrap-token-0123456789abcdef",
  agentBinaryUrl: "https://dokkr.dev/api/agent/binary",
  agentSha256: "a".repeat(64),
  swapMb: 4096,
};

// The path and content of every file the script writes.
function writtenFiles(script: string) {
  const files = new Map<string, string>();
  for (const match of script.matchAll(
    /echo '([A-Za-z0-9+/=]+)' \| base64 -d > '([^']+)'/g,
  )) {
    const [, content = "", path = ""] = match;
    files.set(path, Buffer.from(content, "base64").toString("utf8"));
  }
  return files;
}

describe("host install script", () => {
  it("writes the same files as the cloud-init of a new app server", () => {
    const script = renderHostInstallScript(INPUT);
    const cloudInit = decodeCloudInitFiles(renderHostCloudInit(INPUT));
    const written = writtenFiles(script);

    expect([...written.keys()].sort()).toEqual([...cloudInit.keys()].sort());
    for (const [path, file] of cloudInit) {
      expect(written.get(path)).toBe(file.content);
      expect(script).toContain(`chmod ${file.permissions} '${path}'`);
    }
  });

  it("refuses servers that are not a fresh Ubuntu 24.04 with root SSH keys", () => {
    const script = renderHostInstallScript(INPUT);

    expect(script).toContain('[ "$(uname -m)" = "x86_64" ]');
    expect(script).toContain('[ "$VERSION_ID" = "24.04" ]');
    expect(script).toContain("[ ! -e /etc/orbit/agent.json ]");
    expect(script).toContain("/root/.ssh/authorized_keys");
    expect(script).toContain("sport = :80 or sport = :443");
    // The checks run before the first file is written.
    expect(script.indexOf("sport = :80")).toBeLessThan(
      script.indexOf("base64 -d"),
    );
  });

  it("is valid bash that only starts after the whole script is read", () => {
    const script = renderHostInstallScript(INPUT);

    expect(spawnSync("bash", ["-n"], { input: script }).status).toBe(0);
    expect(script.trimEnd().split("\n").at(-1)).toBe("main");
  });

  it("runs the setup with a umask that leaves apt keys readable", () => {
    const lines = renderHostInstallScript(INPUT)
      .split("\n")
      .map((line) => line.trim());
    const setup = lines.findIndex((line) =>
      line.startsWith("if /usr/local/sbin/orbit-setup"),
    );

    expect(lines.lastIndexOf("umask 022", setup)).toBeGreaterThan(
      lines.indexOf("umask 077"),
    );
  });

  it.skipIf(process.getuid?.() === 0)(
    "stops without changes when it does not run as root",
    () => {
      const run = spawnSync("bash", [], {
        input: renderHostInstallScript(INPUT),
      });

      expect(run.status).toBe(1);
      expect(run.stderr.toString()).toContain("Dokkr: Run this as root.");
    },
  );

  it("checks its input like the cloud-init does", () => {
    expect(() =>
      renderHostInstallScript({ ...INPUT, agentSha256: "nope" }),
    ).toThrow(/sha256/);
  });
});
