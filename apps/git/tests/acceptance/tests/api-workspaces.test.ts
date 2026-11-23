import { describe, expect, test } from "vitest";
import { expectError, expectStatus } from "../harness/api";
import { git, localRepo, pushedRepo, remoteOf, tryGit } from "../harness/git";
import { useServer } from "../harness/server";

const server = useServer();

describe("workspaces", () => {
  test("the personal workspace comes first, then team workspaces", async () => {
    const bob = await server.newUser("bob");
    expect(expectStatus(await bob.api.get("/api/v1/workspaces"), 200)).toEqual([
      { slug: bob.username, name: bob.username, role: "owner", personal: true },
    ]);
    const made = expectStatus(await bob.api.post("/api/v1/workspaces", { slug: "sunly", name: "Sunly" }), 200);
    expect(made).toMatchObject({ slug: "sunly", name: "Sunly", role: "owner" });
    const list = expectStatus(await bob.api.get("/api/v1/workspaces"), 200);
    expect(list).toHaveLength(2);
    expect(list[0]).toMatchObject({ slug: bob.username, personal: true });
    expect(list[1]).toMatchObject({ slug: "sunly", name: "Sunly", role: "owner" });
    expect(list[1].personal ?? false).toBe(false);
  });

  test("create refuses taken and invalid slugs and anonymous callers", async () => {
    const bob = await server.newUser("bob");
    expectStatus(await bob.api.post("/api/v1/workspaces", { slug: "taken-ws" }), 200);
    expectError(await bob.api.post("/api/v1/workspaces", { slug: "taken-ws" }), 409);
    // A username is a namespace too.
    expectError(await bob.api.post("/api/v1/workspaces", { slug: bob.username }), 409);
    expectError(await bob.api.post("/api/v1/workspaces", { slug: "Not Valid!" }), 400);
    expectError(await server.anon.post("/api/v1/workspaces", { slug: "anon-ws" }), 401);
    // The name defaults to the slug.
    expect(expectStatus(await bob.api.post("/api/v1/workspaces", { slug: "plain-ws" }), 200).name).toBe("plain-ws");
  });

  test("owners manage members; members create repos and push to every repo of the workspace", async () => {
    const owner = await server.newUser("owner");
    const carol = await server.newUser("carol");
    const dave = await server.newUser("dave");
    expectStatus(await owner.api.post("/api/v1/workspaces", { slug: "team-a", name: "Team A" }), 200);
    const ownersRepo = await pushedRepo(server, owner, "api", undefined, { namespace: "team-a" });
    expect(ownersRepo.repo.fullName).toBe("team-a/api");

    // Not a member yet.
    expectError(await carol.api.put("/api/v1/workspaces/team-a/members", { username: carol.username, role: "member" }), 403);
    expectError(await carol.api.post("/api/v1/repos", { namespace: "team-a", name: "nope" }), 403);
    expectError(await carol.api.get("/api/v1/repos/team-a/api"), 404);

    expectStatus(await owner.api.put("/api/v1/workspaces/team-a/members", { username: carol.username, role: "member" }), 200);
    expectError(await owner.api.put("/api/v1/workspaces/team-a/members", { username: "no-such-user", role: "member" }), 400);
    expectError(await owner.api.put("/api/v1/workspaces/team-a/members", { username: dave.username, role: "boss" }), 400);
    // A workspace always keeps an owner.
    expectError(await owner.api.put("/api/v1/workspaces/team-a/members", { username: owner.username, role: "member" }), 400);
    expectError(await owner.api.put("/api/v1/workspaces/no-such-ws/members", { username: carol.username, role: "member" }), 404);

    const carolList = expectStatus(await carol.api.get("/api/v1/workspaces"), 200);
    expect(carolList[1]).toMatchObject({ slug: "team-a", role: "member" });
    // Members cannot manage members.
    expectError(await carol.api.put("/api/v1/workspaces/team-a/members", { username: dave.username, role: "member" }), 403);

    const carolRepo = expectStatus(await carol.api.post("/api/v1/repos", { namespace: "team-a", name: "web", isPrivate: true }), 200);
    expect(carolRepo.fullName).toBe("team-a/web");
    const names = (expectStatus(await carol.api.get("/api/v1/repos"), 200) as any[]).map((r) => r.fullName);
    expect(names).toEqual(expect.arrayContaining(["team-a/api", "team-a/web"]));

    // carol pushes to the owner's repo in the workspace, dave cannot even see it.
    const { dir } = await localRepo(server, { "carol.txt": "c\n" }, "carol-branch");
    await git(dir, "push", "-q", remoteOf(server, carol, "team-a/api"), "carol-branch");
    const daveTry = await tryGit(dir, ["push", remoteOf(server, dave, "team-a/api"), "carol-branch:dave"]);
    expect(daveTry.code, daveTry.output).not.toBe(0);

    // A second owner lets the first one step down.
    expectStatus(await owner.api.put("/api/v1/workspaces/team-a/members", { username: carol.username, role: "owner" }), 200);
    expectStatus(await owner.api.put("/api/v1/workspaces/team-a/members", { username: owner.username, role: "member" }), 200);
    expectError(await owner.api.put("/api/v1/workspaces/team-a/members", { username: dave.username, role: "member" }), 403);
  });
});
