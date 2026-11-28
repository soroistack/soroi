import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, test } from "vitest";
import { expectStatus } from "../harness/api";
import { authUrl, commit, createRepo, git, gitWith, localRepo, pushedRepo, remoteOf, tryGit, workDir } from "../harness/git";
import { useServer } from "../harness/server";

const server = useServer();

function sshKey(dir: string) {
  const path = join(dir, "id_ed25519");
  execFileSync("ssh-keygen", ["-q", "-t", "ed25519", "-N", "", "-C", "acceptance", "-f", path]);
  return { path, pub: readFileSync(path + ".pub", "utf8") };
}

describe("smart HTTP", () => {
  test("push and clone a private repo with a token and with the password", async () => {
    const alice = await server.newUser("alice");
    const { repo, sha } = await pushedRepo(server, alice, "secret");

    const byToken = workDir(server, "clone");
    await git(byToken, "clone", "-q", remoteOf(server, alice, repo.fullName), ".");
    expect(existsSync(join(byToken, "README.md"))).toBe(true);
    expect(await git(byToken, "rev-parse", "HEAD")).toBe(sha);

    const byPassword = workDir(server, "clone");
    await git(byPassword, "clone", "-q", authUrl(server, alice.username, alice.password, repo.fullName), ".");
    expect(await git(byPassword, "rev-parse", "HEAD")).toBe(sha);

    // The .git suffix is optional.
    const noSuffix = workDir(server, "clone");
    await git(noSuffix, "clone", "-q", remoteOf(server, alice, repo.fullName).replace(/\.git$/, ""), ".");
    expect(await git(noSuffix, "rev-parse", "HEAD")).toBe(sha);
  });

  test("a private repo refuses anonymous clones, strangers and wrong tokens", async () => {
    const alice = await server.newUser("alice");
    const bob = await server.newUser("bob");
    const { repo, dir } = await pushedRepo(server, alice, "private");

    const anon = await tryGit(workDir(server), ["clone", "-q", repo.cloneHttp, "x"]);
    expect(anon.code, anon.output).not.toBe(0);

    const stranger = await tryGit(workDir(server), ["clone", "-q", authUrl(server, bob.username, bob.password, repo.fullName), "x"]);
    expect(stranger.code, stranger.output).not.toBe(0);

    const wrongToken = await tryGit(dir, ["push", authUrl(server, alice.username, "pgt_wrong", repo.fullName), "main"]);
    expect(wrongToken.code, wrongToken.output).not.toBe(0);

    const wrongPassword = await tryGit(workDir(server), ["clone", "-q", authUrl(server, alice.username, "not-the-password", repo.fullName), "x"]);
    expect(wrongPassword.code, wrongPassword.output).not.toBe(0);
  });

  test("a public repo clones without login but refuses pushes from users without write access", async () => {
    const alice = await server.newUser("alice");
    const bob = await server.newUser("bob");
    const { repo, dir, sha } = await pushedRepo(server, alice, "open", undefined, { isPrivate: false });

    const anon = workDir(server, "anon");
    await git(anon, "clone", "-q", repo.cloneHttp, ".");
    expect(await git(anon, "rev-parse", "HEAD")).toBe(sha);

    await commit(dir, { "x.txt": "x\n" }, "second");
    const bobPush = await tryGit(dir, ["push", authUrl(server, bob.username, bob.password, repo.fullName), "main"]);
    expect(bobPush.code, bobPush.output).not.toBe(0);
    const anonPush = await tryGit(dir, ["push", repo.cloneHttp, "main"]);
    expect(anonPush.code, anonPush.output).not.toBe(0);

    // Nothing changed on the server.
    const check = workDir(server, "check");
    await git(check, "clone", "-q", repo.cloneHttp, ".");
    expect(await git(check, "rev-parse", "HEAD")).toBe(sha);
  });

  test("a read collaborator can clone but not push, a write collaborator can push", async () => {
    const alice = await server.newUser("alice");
    const reader = await server.newUser("reader");
    const writer = await server.newUser("writer");
    const { repo, dir } = await pushedRepo(server, alice, "team");
    expectStatus(await alice.api.put(`/api/v1/repos/${repo.fullName}/collaborators`, { username: reader.username, role: "read" }), 200);
    expectStatus(await alice.api.put(`/api/v1/repos/${repo.fullName}/collaborators`, { username: writer.username, role: "write" }), 200);
    // Only a repo admin manages collaborators.
    expectStatus(await writer.api.put(`/api/v1/repos/${repo.fullName}/collaborators`, { username: reader.username, role: "admin" }), 403);

    const readerClone = workDir(server, "reader");
    await git(readerClone, "clone", "-q", remoteOf(server, reader, repo.fullName), ".");

    await commit(dir, { "y.txt": "y\n" }, "from writer");
    const denied = await tryGit(dir, ["push", remoteOf(server, reader, repo.fullName), "main"]);
    expect(denied.code, denied.output).not.toBe(0);
    await git(dir, "push", "-q", remoteOf(server, writer, repo.fullName), "main");
  });

  test("the first push without main sets the default branch", async () => {
    const alice = await server.newUser("alice");
    const repo = await createRepo(alice, "trunk");
    const { dir, sha } = await localRepo(server, { "a.txt": "a\n" }, "master");
    await git(dir, "push", "-q", remoteOf(server, alice, repo.fullName), "master");

    const got = expectStatus(await alice.api.get(`/api/v1/repos/${repo.fullName}`), 200);
    expect(got.defaultBranch).toBe("master");
    const clone = workDir(server, "clone");
    await git(clone, "clone", "-q", remoteOf(server, alice, repo.fullName), ".");
    expect(await git(clone, "rev-parse", "--abbrev-ref", "HEAD")).toBe("master");
    expect(await git(clone, "rev-parse", "HEAD")).toBe(sha);
  });

  test("a first push of several branches without main prefers master as the default branch", async () => {
    const alice = await server.newUser("alice");
    const repo = await createRepo(alice, "many");
    const { dir } = await localRepo(server, { "a.txt": "a\n" }, "master");
    await git(dir, "branch", "alpha");
    await git(dir, "push", "-q", remoteOf(server, alice, repo.fullName), "alpha", "master");
    expect(expectStatus(await alice.api.get(`/api/v1/repos/${repo.fullName}`), 200).defaultBranch).toBe("master");
  });

  test("branches and tags round-trip", async () => {
    const alice = await server.newUser("alice");
    const { repo, dir, remote } = await pushedRepo(server, alice, "refs");
    await git(dir, "tag", "v1.0.0");
    await git(dir, "checkout", "-q", "-b", "feature/x");
    await commit(dir, { "f.txt": "f\n" }, "feature");
    await git(dir, "push", "-q", remote, "feature/x", "v1.0.0");
    const refs = await git(dir, "ls-remote", remote);
    expect(refs).toContain("refs/heads/main");
    expect(refs).toContain("refs/heads/feature/x");
    expect(refs).toContain("refs/tags/v1.0.0");

    await git(dir, "push", "-q", remote, "--delete", "feature/x");
    expect(await git(dir, "ls-remote", remote)).not.toContain("refs/heads/feature/x");
    expect(repo.fullName).toBe(`${alice.username}/refs`);
  });
});

describe("SSH", () => {
  test("push and clone with a registered key", async () => {
    const alice = await server.newUser("alice");
    const key = sshKey(workDir(server, "key"));
    expectStatus(await alice.api.post("/api/v1/user/keys", { name: "laptop", publicKey: key.pub }), 200);
    const repo = await createRepo(alice, "over-ssh");
    expect(repo.cloneSsh).toBe(`ssh://git@127.0.0.1:${server.sshPort}/${repo.fullName}.git`);

    const { dir, sha } = await localRepo(server);
    await gitWith({ sshKey: key.path }, dir, "push", "-q", repo.cloneSsh, "main");
    const clone = workDir(server, "clone");
    await gitWith({ sshKey: key.path }, clone, "clone", "-q", repo.cloneSsh, ".");
    expect(await git(clone, "rev-parse", "HEAD")).toBe(sha);

    // The scp-like form works too.
    const scp = workDir(server, "clone");
    await gitWith({ env: { GIT_SSH_COMMAND: `ssh -i ${key.path} -o IdentitiesOnly=yes -o StrictHostKeyChecking=no -o UserKnownHostsFile=/dev/null -o LogLevel=ERROR -p ${server.sshPort}` } },
      scp, "clone", "-q", `git@127.0.0.1:${repo.fullName}.git`, ".");
    expect(await git(scp, "rev-parse", "HEAD")).toBe(sha);
  });

  test("a missing repo, an unknown key and a key without write access are refused", async () => {
    const alice = await server.newUser("alice");
    const bob = await server.newUser("bob");
    const aliceKey = sshKey(workDir(server, "key"));
    const bobKey = sshKey(workDir(server, "key"));
    const unknownKey = sshKey(workDir(server, "key"));
    expectStatus(await alice.api.post("/api/v1/user/keys", { name: "a", publicKey: aliceKey.pub }), 200);
    expectStatus(await bob.api.post("/api/v1/user/keys", { name: "b", publicKey: bobKey.pub }), 200);
    // A key belongs to one account only.
    expectStatus(await bob.api.post("/api/v1/user/keys", { name: "again", publicKey: aliceKey.pub }), 409);
    expectStatus(await bob.api.post("/api/v1/user/keys", { name: "bad", publicKey: "not a key" }), 400);

    const { repo, dir } = await pushedRepo(server, alice, "guarded", undefined, { isPrivate: false });
    const missing = await tryGit(workDir(server), ["clone", "-q", `ssh://git@127.0.0.1:${server.sshPort}/${alice.username}/nope.git`, "x"], { sshKey: aliceKey.path });
    expect(missing.code, missing.output).not.toBe(0);

    await commit(dir, { "b.txt": "b\n" }, "b");
    const bobPush = await tryGit(dir, ["push", repo.cloneSsh, "main"], { sshKey: bobKey.path });
    expect(bobPush.code, bobPush.output).not.toBe(0);
    const unknown = await tryGit(dir, ["push", repo.cloneSsh, "main"], { sshKey: unknownKey.path });
    expect(unknown.code, unknown.output).not.toBe(0);

    // bob can still read the public repo over SSH.
    const bobClone = workDir(server, "clone");
    await gitWith({ sshKey: bobKey.path }, bobClone, "clone", "-q", repo.cloneSsh, ".");
  });
});
