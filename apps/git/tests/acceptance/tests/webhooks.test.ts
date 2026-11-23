import { describe, expect, test } from "vitest";
import { expectError, expectStatus } from "../harness/api";
import { commit, createRepo, git, localRepo, pushedRepo, remoteOf } from "../harness/git";
import { useServer, type User } from "../harness/server";
import { sleep } from "../harness/wait";
import { sign, useSink } from "../harness/webhook-sink";

const server = useServer();
const sink = useSink();

const ZERO = "0000000000000000000000000000000000000000";

async function addHook(user: User, fullName: string, body: Record<string, unknown>) {
  return expectStatus(await user.api.post(`/api/v1/repos/${fullName}/webhooks`, { url: sink.url, ...body }), 200);
}

describe("push events", () => {
  test("a push sends a signed JSON POST with the ref, the commits and the pusher", async () => {
    const alice = await server.newUser("alice");
    const repo = await createRepo(alice, "app");
    const hook = await addHook(alice, repo.fullName, { secret: "s3cret", events: ["push", "merge_request"] });
    expect(typeof hook.id).toBe("number");

    const { dir, sha } = await localRepo(server, { "README.md": "# app\n" });
    const remote = remoteOf(server, alice, repo.fullName);
    await git(dir, "push", "-q", remote, "main");

    const first = await sink.next((d) => d.event === "push" && d.body?.repository?.full_name === repo.fullName);
    expect(first.headers["content-type"]).toContain("application/json");
    expect(first.signature).toBe(sign("s3cret", first.raw));
    expect(first.body).toMatchObject({
      event: "push",
      ref: "refs/heads/main",
      before: ZERO,
      after: sha,
      created: true,
      deleted: false,
      repository: { full_name: repo.fullName, name: "app", owner: alice.username, private: true, url: repo.webUrl, clone_url: repo.cloneHttp },
      pusher: { username: alice.username },
    });
    expect(first.body.commits).toHaveLength(1);
    expect(first.body.commits[0]).toMatchObject({ id: sha, message: "first", author: "Test" });

    const second = await commit(dir, { "a.txt": "a\n" }, "second");
    const third = await commit(dir, { "b.txt": "b\n" }, "third");
    await git(dir, "push", "-q", remote, "main");
    const update = await sink.next((d) => d.event === "push" && d.body?.after === third);
    expect(update.body).toMatchObject({ before: sha, created: false, deleted: false });
    expect(update.body.commits.map((c: any) => c.id).sort()).toEqual([second, third].sort());

    await git(dir, "push", "-q", remote, "main:temp");
    await sink.next((d) => d.event === "push" && d.body?.ref === "refs/heads/temp" && d.body.created);
    await git(dir, "push", "-q", remote, "--delete", "temp");
    const deleted = await sink.next((d) => d.event === "push" && d.body?.ref === "refs/heads/temp" && d.body.deleted);
    expect(deleted.body.after).toBe(ZERO);

    await git(dir, "tag", "v1");
    await git(dir, "push", "-q", remote, "v1");
    const tag = await sink.next((d) => d.event === "push" && d.body?.ref === "refs/tags/v1");
    expect(tag.body.after).toBe(third);
  });

  test("a hook without a secret sends no signature, and a hook gets only its events", async () => {
    const alice = await server.newUser("alice");
    const repo = await createRepo(alice, "quiet");
    await addHook(alice, repo.fullName, { events: ["push"] });
    await addHook(alice, repo.fullName, { events: ["merge_request"], secret: "mr-only" });
    const { dir } = await localRepo(server);
    await git(dir, "push", "-q", remoteOf(server, alice, repo.fullName), "main");

    const push = await sink.next((d) => d.event === "push" && d.body?.repository?.full_name === repo.fullName);
    expect(push.signature).toBe("");
    await sleep(500);
    const pushes = sink.deliveries.filter((d) => d.event === "push" && d.body?.repository?.full_name === repo.fullName);
    expect(pushes).toHaveLength(1);
  });
});

describe("merge request events", () => {
  test("opened, closed, reopened and merged, plus a push for the merge commit", async () => {
    const alice = await server.newUser("alice");
    const r = await pushedRepo(server, alice, "flow");
    await addHook(alice, r.repo.fullName, { secret: "k", events: ["push", "merge_request"] });
    await git(r.dir, "checkout", "-q", "-b", "feature");
    const head = await commit(r.dir, { "f.txt": "f\n" }, "feature");
    await git(r.dir, "push", "-q", r.remote, "feature");
    const base = `/api/v1/repos/${r.repo.fullName}/merge_requests`;
    const mine = (action: string) => (d: any) => d.event === "merge_request" && d.body?.action === action && d.body?.repository?.full_name === r.repo.fullName;

    expectStatus(await alice.api.post(base, { title: "Feature", sourceBranch: "feature" }), 200);
    const opened = await sink.next(mine("opened"));
    expect(opened.signature).toBe(sign("k", opened.raw));
    expect(opened.body).toMatchObject({
      event: "merge_request",
      action: "opened",
      merge_request: {
        number: 1, title: "Feature", state: "open", source_branch: "feature", target_branch: "main", head_sha: head,
        author: alice.username, url: `${r.repo.webUrl}/merge_requests/1`,
      },
      repository: { full_name: r.repo.fullName },
      sender: { username: alice.username },
    });

    expectStatus(await alice.api.patch(`${base}/1`, { state: "closed" }), 200);
    expect((await sink.next(mine("closed"))).body.merge_request.state).toBe("closed");
    expectStatus(await alice.api.patch(`${base}/1`, { state: "open" }), 200);
    expect((await sink.next(mine("reopened"))).body.merge_request.state).toBe("open");

    // A new commit on the source branch updates the merge request.
    const next = await commit(r.dir, { "g.txt": "g\n" }, "more");
    await git(r.dir, "push", "-q", r.remote, "feature");
    expect((await sink.next(mine("updated"))).body.merge_request.head_sha).toBe(next);

    expectStatus(await alice.api.post(`${base}/1/merge`, {}), 200);
    expect((await sink.next(mine("merged"))).body.merge_request.state).toBe("merged");
    const mergePush = await sink.next((d) => d.event === "push" && d.body?.ref === "refs/heads/main" && d.body?.before === r.sha);
    expect(mergePush.body.after).not.toBe(r.sha);
  });
});

describe("setup", () => {
  test("ping sends a signed test event", async () => {
    const alice = await server.newUser("alice");
    const repo = await createRepo(alice, "pinged");
    const hook = await addHook(alice, repo.fullName, { secret: "p", events: ["push"] });
    expectStatus(await alice.api.post(`/api/v1/repos/${repo.fullName}/webhooks/${hook.id}/ping`, {}), 200);
    const ping = await sink.next((d) => d.event === "ping" && d.body?.repository?.full_name === repo.fullName);
    expect(ping.signature).toBe(sign("p", ping.raw));
    expect(ping.body).toMatchObject({ event: "ping", sender: { username: alice.username } });
  });

  test("only repo admins add hooks, with an http URL and at least one known event", async () => {
    const alice = await server.newUser("alice");
    const writer = await server.newUser("writer");
    const bob = await server.newUser("bob");
    const repo = await createRepo(alice, "guarded");
    expectStatus(await alice.api.put(`/api/v1/repos/${repo.fullName}/collaborators`, { username: writer.username, role: "write" }), 200);
    const path = `/api/v1/repos/${repo.fullName}/webhooks`;
    expectError(await writer.api.post(path, { url: sink.url, events: ["push"] }), 403);
    expectError(await bob.api.post(path, { url: sink.url, events: ["push"] }), 404);
    expectError(await server.anon.post(path, { url: sink.url, events: ["push"] }), 401);
    expectError(await alice.api.post(path, { url: "ftp://example.test/hook", events: ["push"] }), 400);
    expectError(await alice.api.post(path, { url: sink.url, events: [] }), 400);
    expectError(await alice.api.post(path, { url: sink.url, events: ["deploy"] }), 400);
    expectError(await writer.api.post(`${path}/1/ping`, {}), 403);
  });
});
