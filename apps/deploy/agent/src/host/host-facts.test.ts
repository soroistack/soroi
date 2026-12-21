import { describe, expect, it } from "vitest";
import {
  hostFactsSchema,
  hostSecuritySchema,
} from "~/features/apps/host-protocol";

import {
  APT_HISTORY_PATH,
  countSecurityUpdates,
  createHostFactsReader,
  createHostSecurityReader,
  HOST_FACTS_EVERY_MS,
  parseInstalledPackages,
  parseOsRelease,
  parseUnattendedRuns,
  SECURITY_FILES_EVERY_MS,
  SSH_LOGIN_WINDOW_MS,
} from "./host-facts";
import { createHostTestContext } from "./host-test-context";

const SIMULATION = `Reading package lists...
Inst libssl3t64 [3.0.13-0ubuntu3.4] (3.0.13-0ubuntu3.5 Ubuntu:24.04/noble-updates, Ubuntu:24.04/noble-security [amd64])
Inst caddy [2.10.0] (2.10.2 cloudsmith/caddy/stable:any-version/any-version [amd64])
Conf libssl3t64 (3.0.13-0ubuntu3.5 Ubuntu:24.04/noble-updates, Ubuntu:24.04/noble-security [amd64])
`;

const DPKG = [
  "openssl\t3.0.13-0ubuntu3.5\tii ",
  "linux\t6.8.0-48.48\tii ",
  "linux\t6.8.0-49.49\tii ",
  "linux\t6.8.0-50.50\trc ",
  "docker-ce\t5:29.1.2-1~ubuntu.24.04~noble\tii ",
  "bash\t5.2.21-2ubuntu4\tii ",
].join("\n");

const HISTORY = `Start-Date: 2026-11-18  06:12:34
Commandline: /usr/bin/unattended-upgrade
Upgrade: libssl3t64:amd64 (3.0.13-0ubuntu3.4, 3.0.13-0ubuntu3.5), openssl:amd64 (3.0.13-0ubuntu3.4, 3.0.13-0ubuntu3.5)
End-Date: 2026-11-18  06:12:40

Start-Date: 2026-11-19  09:00:00
Commandline: apt-get install htop
Install: htop:amd64 (3.3.0-4build1)
End-Date: 2026-11-19  09:00:02

Start-Date: 2026-11-20  06:30:00
Commandline: /usr/bin/unattended-upgrade
Install: linux-image-6.8.0-49-generic:amd64 (6.8.0-49.49, automatic)
Upgrade: linux-generic:amd64 (6.8.0.48.48, 6.8.0.49.49)
End-Date: 2026-11-20  06:31:00

Start-Date: 2026-10-01  06:00:00
Commandline: /usr/bin/unattended-upgrade
Upgrade: curl:amd64 (8.5.0-2ubuntu10.4, 8.5.0-2ubuntu10.5)
End-Date: 2026-10-01  06:00:10
`;

describe("host facts", () => {
  it("parses os-release", () => {
    expect(
      parseOsRelease('NAME="Ubuntu"\nVERSION_ID="24.04"\nID=ubuntu\n'),
    ).toEqual({ osId: "ubuntu", osVersion: "24.04" });
  });

  it("counts security upgrades only", () => {
    expect(countSecurityUpdates(SIMULATION)).toBe(1);
  });

  it("keeps the newest installed version of watched source packages", () => {
    expect(parseInstalledPackages(DPKG)).toEqual({
      openssl: "3.0.13-0ubuntu3.5",
      linux: "6.8.0-49.49",
      "docker-ce": "5:29.1.2-1~ubuntu.24.04~noble",
    });
  });

  it("lists recent unattended-upgrade runs, newest first", () => {
    const runs = parseUnattendedRuns(HISTORY, new Date("2026-11-21T12:00:00"));
    expect(runs.map((run) => run.packages.map((p) => p.name))).toEqual([
      ["linux-generic", "linux-image-6.8.0-49-generic"],
      ["libssl3t64", "openssl"],
    ]);
    expect(runs[0]?.packages[1]).toEqual({
      name: "linux-image-6.8.0-49-generic",
      from: null,
      to: "6.8.0-49.49",
    });
    expect(runs[1]?.packages[0]).toEqual({
      name: "libssl3t64",
      from: "3.0.13-0ubuntu3.4",
      to: "3.0.13-0ubuntu3.5",
    });
    expect(runs[1]?.at).toBe(new Date("2026-11-18T06:12:34").toISOString());
  });

  it("reads once an hour, with a pending reboot, and sends a valid block", async () => {
    const host = createHostTestContext({
      files: {
        "/etc/os-release": "ID=ubuntu\nVERSION_ID=24.04\n",
        "/proc/sys/kernel/osrelease": "6.8.0-48-generic\n",
        "/var/run/reboot-required": "*** System restart required ***\n",
        "/var/run/reboot-required.pkgs": "linux-image-6.8.0-49-generic\n",
        [APT_HISTORY_PATH]: HISTORY,
      },
      respond: (call) => {
        if (call.command === "apt-get") return { stdout: SIMULATION };
        if (call.command === "dpkg-query") return { stdout: DPKG };
        return undefined;
      },
    });
    const read = createHostFactsReader(host.ctx);
    const facts = await read();
    expect(hostFactsSchema.safeParse(facts).success).toBe(true);
    expect(facts).toMatchObject({
      osId: "ubuntu",
      osVersion: "24.04",
      kernel: "6.8.0-48-generic",
      pendingSecurityUpdates: 1,
      rebootRequired: true,
      rebootPackages: ["linux-image-6.8.0-49-generic"],
    });
    const runs = () =>
      host.calls.filter((call) => call.command === "apt-get").length;
    await read();
    expect(runs()).toBe(1);
    await host.ctx.sleep(HOST_FACTS_EVERY_MS);
    await read();
    expect(runs()).toBe(2);
  });

  it("keeps the last good facts and waits an hour after a failed read", async () => {
    let fail = false;
    const host = createHostTestContext({
      files: { "/etc/os-release": "ID=ubuntu\nVERSION_ID=24.04\n" },
      respond: (call) =>
        fail && call.command === "apt-get" ? { code: 100 } : undefined,
    });
    const read = createHostFactsReader(host.ctx);
    const first = await read();
    expect(first?.osId).toBe("ubuntu");
    fail = true;
    await host.ctx.sleep(HOST_FACTS_EVERY_MS);
    expect(await read()).toEqual(first);
    const attempts = host.calls.filter(
      (call) => call.command === "apt-get",
    ).length;
    await read();
    expect(host.calls.filter((call) => call.command === "apt-get").length).toBe(
      attempts,
    );
  });
});

const journalLine = (cursor: string, at: string, message: string) =>
  JSON.stringify({
    __CURSOR: cursor,
    __REALTIME_TIMESTAMP: String(Date.parse(at) * 1000),
    MESSAGE: message,
  });

const HASH_A = "a".repeat(64);
const HASH_B = "b".repeat(64);

describe("host security", () => {
  it("reports new SSH logins until they age out and hashes files every 5 minutes", async () => {
    let journal = [
      journalLine(
        "c1",
        "2026-10-30T11:58:00Z",
        "Accepted publickey for root from 203.0.113.7 port 50122 ssh2: ED25519 SHA256:abc123",
      ),
      journalLine(
        "c2",
        "2026-10-30T11:59:00Z",
        "Failed password for root from 198.51.100.4 port 4242 ssh2",
      ),
      '{"__CURSOR":"c3","MESS',
    ].join("\n");
    let sums = `${HASH_A}  /root/.ssh/authorized_keys\n`;
    const host = createHostTestContext({
      respond: (call) => {
        if (call.command === "journalctl") return { stdout: journal };
        if (call.command === "sha256sum") return { code: 1, stdout: sums };
        return undefined;
      },
    });
    const read = createHostSecurityReader(host.ctx);
    const first = await read();
    expect(hostSecuritySchema.safeParse(first).success).toBe(true);
    expect(first.sshLogins).toEqual([
      {
        at: "2026-10-30T11:58:00.000Z",
        method: "publickey",
        user: "root",
        from: "203.0.113.7",
        key: "ED25519 SHA256:abc123",
      },
    ]);
    expect(first.files).toEqual({ "/root/.ssh/authorized_keys": HASH_A });

    journal = journalLine(
      "c4",
      "2026-10-30T12:00:00Z",
      "Accepted password for deploy from 2001:db8::5 port 2200 ssh2",
    );
    sums = `${HASH_B}  /root/.ssh/authorized_keys\n`;
    const second = await read();
    expect(host.lines()).toContain(
      "journalctl -t sshd -t sshd-session -o json -q --no-pager --after-cursor=c2",
    );
    expect(second.sshLogins.map((login) => login.user)).toEqual([
      "root",
      "deploy",
    ]);
    expect(second.files?.["/root/.ssh/authorized_keys"]).toBe(HASH_A);

    journal = "";
    sums = "";
    await host.ctx.sleep(SSH_LOGIN_WINDOW_MS);
    const third = await read();
    expect(third.sshLogins).toEqual([]);
    // sha256sum printed nothing: the last hashes stay.
    expect(third.files?.["/root/.ssh/authorized_keys"]).toBe(HASH_A);
    sums = `${HASH_B}  /root/.ssh/authorized_keys\n`;
    await host.ctx.sleep(SECURITY_FILES_EVERY_MS);
    expect((await read()).files?.["/root/.ssh/authorized_keys"]).toBe(HASH_B);
  });
});
