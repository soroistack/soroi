import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { expectError, expectStatus } from "../harness/api";
import { commit, createRepo, git, localRepo, remoteOf, tryGit, workDir } from "../harness/git";
import { startHttpsFake, tokenIn, type HttpsFake } from "../harness/https-fake";
import { useServer, type User } from "../harness/server";
import { sleep, waitFor } from "../harness/wait";
import { useSink } from "../harness/webhook-sink";

// Mirrors fetch every second, so a sync shows up quickly.
const server = useServer({ flags: ["--mirror-interval", "1s"] });
const sink = useSink();

// remote is the same server behind https, like GitHub would be.
let remote: HttpsFake;
beforeAll(async () => {
  remote = await startHttpsFake({ proxyTo: server.url });
});
afterAll(async () => {
  await remote?.close();
});

async function refs(url: string) {
  const out = await git(workDir(server), "ls-remote", url);
  return out.split("\n").filter((l) => !l.endsWith("\tHEAD")).sort().join("\n");
}

// configFiles lists every file named "config" in the data folder, which covers each repo's git config.
function configFiles(dir: string): string[] {
  const out: string[] = [];
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) out.push(...configFiles(p));
    else if (name === "config") out.push(p);
  }
  return out;
}

async function sourceRepo(owner: User, name: string, isPrivate: boolean) {
  const repo = await createRepo(owner, name, { isPrivate });
  const { dir, sha } = await localRepo(server, { "a.txt": "a\n", ".plaingit-ci.yml": "job:\n  stage: build\n  script: echo\n" }, "trunk");
  await git(dir, "tag", "v1");
  await git(dir, "branch", "dev");
  const push = remoteOf(server, owner, repo.fullName);
  // trunk goes first, so it becomes the source's default branch.
  await git(dir, "push", "-q", push, "trunk");
  await git(dir, "push", "-q", push, "dev", "v1");
  return { repo, dir, sha, push, httpsUrl: `${remote.url}/${repo.fullName}.git` };
}

describe("import", () => {
  test("only https URLs are accepted, and a failed import leaves no repo", async () => {
    const alice = await server.newUser("alice");
    for (const url of ["file:///etc", "http://example.test/x.git", "https://-oProxyCommand=x/y", "/tmp/repo", "ssh://git@example.test/x.git"]) {
      expectError(await alice.api.post("/api/v1/repos/import", { url, name: "bad" }), 400);
    }
    expectError(await alice.api.get(`/api/v1/repos/${alice.username}/bad`), 404);
    expectError(await server.anon.post("/api/v1/repos/import", { url: "https://example.test/x.git" }), 401);
  });

  test("a mirror copies every branch and tag, follows the remote's HEAD and refuses pushes", async () => {
    const alice = await server.newUser("alice");
    const src = await sourceRepo(alice, "source", false);
    // The name comes from the URL, and that name is taken.
    expectError(await alice.api.post("/api/v1/repos/import", { url: src.httpsUrl }), 409);

    const mirror = expectStatus(await alice.api.post("/api/v1/repos/import", { url: src.httpsUrl, mirror: true, name: "mirror" }), 200);
    expect(mirror.fullName).toBe(`${alice.username}/mirror`);
    expect(mirror.defaultBranch).toBe("trunk");
    const mirrorUrl = remoteOf(server, alice, mirror.fullName);
    expect(await refs(mirrorUrl)).toBe(await refs(src.push));

    const push = await tryGit(src.dir, ["push", mirrorUrl, "trunk:other"]);
    expect(push.code).not.toBe(0);
    expect(push.output).toContain("mirror");
  });

  test("a mirror picks up new commits, sends push webhooks and starts no pipeline", async () => {
    const alice = await server.newUser("alice");
    const src = await sourceRepo(alice, "upstream", false);
    const mirror = expectStatus(await alice.api.post("/api/v1/repos/import", { url: src.httpsUrl, mirror: true, name: "follow" }), 200);
    expectStatus(await alice.api.post(`/api/v1/repos/${mirror.fullName}/webhooks`, { url: sink.url, events: ["push"] }), 200);

    const next = await commit(src.dir, { "b.txt": "b\n" }, "b");
    await git(src.dir, "push", "-q", src.push, "trunk");
    const mirrorUrl = remoteOf(server, alice, mirror.fullName);
    await waitFor(async () => (await refs(mirrorUrl)).includes(`${next}\trefs/heads/trunk`), { timeout: 15_000, what: "the mirror to sync" });

    const hook = await sink.next((d) => d.event === "push" && d.body?.repository?.full_name === mirror.fullName);
    expect(hook.body).toMatchObject({ ref: "refs/heads/trunk", before: src.sha, after: next, pusher: null });
    await sleep(500);
    expect(expectStatus(await alice.api.get(`/api/v1/repos/${mirror.fullName}/pipelines`), 200)).toEqual([]);
  });

  test("a private source needs a token; the token is sent to the source but never written to the repo config", async () => {
    const alice = await server.newUser("alice");
    const src = await sourceRepo(alice, "private-src", true);
    expectError(await alice.api.post("/api/v1/repos/import", { url: src.httpsUrl, name: "nokey" }), 400);
    expectError(await alice.api.get(`/api/v1/repos/${alice.username}/nokey`), 404);

    const before = remote.requests.length;
    const copy = expectStatus(await alice.api.post("/api/v1/repos/import", { url: src.httpsUrl, token: alice.token, name: "copy" }), 200);
    expect(remote.requests.slice(before).some((r) => tokenIn(r.authorization) === alice.token)).toBe(true);

    for (const file of configFiles(server.dataDir)) {
      expect(readFileSync(file, "utf8"), file).not.toContain(alice.token);
    }
    // A plain import is a normal repo that takes pushes.
    const copyUrl = remoteOf(server, alice, copy.fullName);
    expect(await refs(copyUrl)).toBe(await refs(src.push));
    await commit(src.dir, { "c.txt": "c\n" }, "c");
    await git(src.dir, "push", "-q", copyUrl, "trunk");
  });
});
