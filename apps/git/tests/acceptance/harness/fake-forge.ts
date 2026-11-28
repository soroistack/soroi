import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { IncomingMessage, ServerResponse } from "node:http";
import { authUrl, tryGit } from "./git";
import { startHttpsFake, tokenIn, type HttpsFake } from "./https-fake";
import type { Server, User } from "./server";

// A fake GitHub or GitLab for linked repositories. Each original repository is a repo on the PlainGit
// server under test, owned by a PlainGit user. The fake serves its git over https with the provider's
// tokens, and keeps its pull requests or merge requests as PlainGit merge requests of that repo. Comments,
// reviews, collaborators and invitations live in memory, so they carry the provider's logins.

export type Kind = "github" | "gitlab";

// GitHub roles count 1 (pull) to 5 (admin). GitLab levels are 10 (guest) to 50 (owner).
const githubRoles = ["", "pull", "triage", "push", "maintain", "admin"];
const githubRoleNames = ["", "read", "triage", "write", "maintain", "admin"];

export type ForgeUser = { id: number; login: string; name: string };

export type ForgeRepo = {
  id: number;
  path: string;
  owner: User;
  access: Map<string, number>;
  protectedBranches: Set<string>;
  description: string;
};

type Comment = { id: number; login: string; body: string; createdAt: string; path?: string; line?: number };
type Review = { id: number; login: string; state: string; sha: string; at: string };
type Invitation = { id: number; login: string; level: number };

export type Forge = HttpsFake & {
  kind: Kind;
  // The API base for the integration: the GitHub API URL, or the GitLab server.
  apiUrl: string;
  addUser(login: string, token: string): ForgeUser;
  // Registers a PlainGit repo as an original. access maps provider logins to a role level.
  addRepo(owner: User, fullName: string, access: Record<string, number>): ForgeRepo;
  repo(path: string): ForgeRepo;
  invitations(path: string): Invitation[];
  // Opens a pull or merge request on the provider itself, as login. It returns its number.
  openRequest(path: string, login: string, r: { title: string; body: string; head: string; base: string }): Promise<number>;
  // A line comment written on the provider, which PlainGit shows read only.
  addLineComment(path: string, number: number, c: { login: string; body: string; file: string; line: number }): void;
};

function json(res: ServerResponse, status: number, body?: unknown) {
  res.writeHead(status, { "Content-Type": "application/json" });
  res.end(body === undefined ? "" : JSON.stringify(body));
  return true;
}

function pkt(data: Buffer | string) {
  const b = typeof data === "string" ? Buffer.from(data) : data;
  return Buffer.concat([Buffer.from((b.length + 4).toString(16).padStart(4, "0")), b]);
}

// The ref updates at the start of a receive-pack request: "<old> <new> <ref>\0caps", until a flush.
function pushCommands(body: string) {
  const refs: string[] = [];
  let caps = "";
  let at = 0;
  while (at + 4 <= body.length) {
    const len = parseInt(body.slice(at, at + 4), 16);
    if (!len) break;
    const line = body.slice(at + 4, at + len).replace(/\n$/, "");
    const [cmd, extra = ""] = line.split("\0");
    if (!caps) caps = extra;
    const ref = cmd?.split(" ")[2];
    if (ref) refs.push(ref);
    at += len;
  }
  return { refs, caps };
}

// Answers a push like a server whose pre-receive hook declined it, with a message on the progress band.
function declinePush(res: ServerResponse, caps: string, refs: string[], message: string) {
  const report = Buffer.concat([pkt("unpack ok\n"), ...refs.map((r) => pkt(`ng ${r} protected branch hook declined\n`)), Buffer.from("0000")]);
  const sideband = caps.includes("side-band");
  const body = sideband
    ? Buffer.concat([pkt(Buffer.concat([Buffer.from([2]), Buffer.from(`${message}\n`)])), pkt(Buffer.concat([Buffer.from([1]), report])), Buffer.from("0000")])
    : report;
  res.writeHead(200, { "Content-Type": "application/x-git-receive-pack-result" });
  res.end(body);
  return true;
}

const iso = (unix?: number | null) => (unix ? new Date(unix * 1000).toISOString() : null);

export async function startForge(kind: Kind, server: Server): Promise<Forge> {
  const users = new Map<string, ForgeUser>();
  const byLogin = new Map<string, ForgeUser>();
  const repos = new Map<string, ForgeRepo>();
  const authors = new Map<string, string>();
  const mergers = new Map<string, string>();
  const comments = new Map<string, Comment[]>();
  const reviews = new Map<string, Review[]>();
  const invites = new Map<string, Invitation[]>();
  let nextId = 100;
  const read = kind === "github" ? 1 : 10;
  const write = kind === "github" ? 3 : 30;
  const admin = kind === "github" ? 5 : 40;

  const whoami = (req: IncomingMessage) => users.get(tokenIn(String(req.headers.authorization ?? ""))) ?? null;
  const level = (repo: ForgeRepo, login: string) => repo.access.get(login) ?? 0;
  const key = (repo: ForgeRepo, n: number | string) => `${repo.path}#${n}`;
  const plaingit = (repo: ForgeRepo, path = "") => `/api/v1/repos/${repo.path}/merge_requests${path}`;

  let fake: HttpsFake;
  const webUrl = (repo: ForgeRepo) => `${fake.url}/${repo.path}`;
  const cloneUrl = (repo: ForgeRepo) => `${fake.url}/${repo.path}.git`;

  const gitPath = (url: URL) => /^\/(.+?)(?:\.git)?\/(info\/refs|git-upload-pack|git-receive-pack)$/.exec(url.pathname);

  // The git side: provider tokens in, the PlainGit owner's token out. False sends the request on to PlainGit.
  const gitRequest = (req: IncomingMessage, res: ServerResponse, body: string, url: URL, m: RegExpExecArray) => {
    const repo = repos.get(m[1] ?? "");
    const user = whoami(req);
    const pushing = m[2] === "git-receive-pack" || url.searchParams.get("service") === "git-receive-pack";
    if (!repo || !user || level(repo, user.login) < read) {
      res.writeHead(401, { "WWW-Authenticate": 'Basic realm="fake"' });
      res.end();
      return true;
    }
    if (pushing && level(repo, user.login) < write) {
      res.writeHead(403, { "Content-Type": "text/plain" });
      res.end(`Permission to ${repo.path}.git denied to ${user.login}.`);
      return true;
    }
    if (m[2] === "git-receive-pack") {
      const { refs, caps } = pushCommands(body);
      const blocked = refs.filter((r) => repo.protectedBranches.has(r.replace(/^refs\/heads\//, "")));
      if (blocked.length > 0) {
        const message =
          kind === "gitlab"
            ? "GitLab: You are not allowed to push code to protected branches on this project."
            : `error: GH006: Protected branch update failed for ${blocked[0]}.`;
        return declinePush(res, caps, refs, message);
      }
    }
    req.headers.authorization = `Basic ${Buffer.from(`${repo.owner.username}:${repo.owner.token}`).toString("base64")}`;
    req.url = `/${repo.path}.git/${m[2]}${url.search}`;
    return false;
  };

  const loadMr = async (repo: ForgeRepo, n: string) => {
    const r = await repo.owner.api.get(plaingit(repo, `/${n}`));
    return r.status === 200 ? r.json : null;
  };

  const listMrs = async (repo: ForgeRepo, states: string[]) => {
    const out: any[] = [];
    for (const s of states) out.push(...(await repo.owner.api.get(plaingit(repo, `?state=${s}`))).json);
    return out.sort((a, b) => b.number - a.number);
  };

  // git push needs a repository to run in, even to only delete a branch.
  const deleteBranch = async (repo: ForgeRepo, branch: string) => {
    const dir = mkdtempSync(join(tmpdir(), "forge-"));
    const url = authUrl(server, repo.owner.username, repo.owner.token, repo.path);
    await tryGit(dir, ["init", "-q"]);
    await tryGit(dir, ["push", url, "--delete", branch]);
    rmSync(dir, { recursive: true, force: true });
  };

  const ghPull = (repo: ForgeRepo, mr: any) => ({
    number: mr.number,
    title: mr.title,
    body: mr.description,
    state: mr.state === "open" ? "open" : "closed",
    draft: false,
    user: { login: authors.get(key(repo, mr.number)) ?? repo.owner.username },
    merged_by: mr.state === "merged" ? { login: mergers.get(key(repo, mr.number)) ?? repo.owner.username } : null,
    merged_at: mr.state === "merged" ? iso(mr.updatedAt) : null,
    closed_at: mr.state === "open" ? null : iso(mr.updatedAt),
    created_at: iso(mr.createdAt),
    updated_at: iso(mr.updatedAt),
    merge_commit_sha: mr.mergeSha ?? null,
    html_url: `${webUrl(repo)}/pull/${mr.number}`,
    mergeable: mr.mergeable === "ok" ? true : mr.mergeable === "conflict" ? false : null,
    mergeable_state: mr.mergeable === "ok" ? "clean" : mr.mergeable === "conflict" ? "dirty" : "unknown",
    head: { ref: mr.sourceBranch, sha: mr.headSha, label: `${repo.path.split("/")[0]}:${mr.sourceBranch}`, repo: { full_name: repo.path } },
    base: { ref: mr.targetBranch, sha: mr.baseSha },
  });

  const glUser = (login: string) => {
    const u = byLogin.get(login);
    return { id: u?.id ?? 1, username: login, name: u?.name ?? login };
  };

  const glMr = (repo: ForgeRepo, mr: any) => ({
    id: mr.number * 1000,
    iid: mr.number,
    project_id: repo.id,
    source_project_id: repo.id,
    title: mr.title,
    description: mr.description,
    state: mr.state === "open" ? "opened" : mr.state,
    draft: false,
    author: glUser(authors.get(key(repo, mr.number)) ?? repo.owner.username),
    merge_user: mr.state === "merged" ? glUser(mergers.get(key(repo, mr.number)) ?? repo.owner.username) : null,
    source_branch: mr.sourceBranch,
    target_branch: mr.targetBranch,
    sha: mr.headSha,
    merge_commit_sha: mr.mergeSha ?? null,
    squash_commit_sha: null,
    created_at: iso(mr.createdAt),
    updated_at: iso(mr.updatedAt),
    merged_at: mr.state === "merged" ? iso(mr.updatedAt) : null,
    closed_at: mr.state === "closed" ? iso(mr.updatedAt) : null,
    web_url: `${webUrl(repo)}/-/merge_requests/${mr.number}`,
    detailed_merge_status: mr.mergeable === "ok" ? "mergeable" : mr.mergeable === "conflict" ? "conflict" : "unchecked",
    has_conflicts: mr.mergeable === "conflict",
    diff_refs: { base_sha: mr.baseSha },
  });

  // Merges through PlainGit's API as the owner. The head SHA check is the provider's.
  const merge = async (repo: ForgeRepo, n: string, login: string, opts: { sha?: string; squash: boolean; deleteSource: boolean }) => {
    const mr = await loadMr(repo, n);
    if (!mr) return { status: 404 as const };
    if (opts.sha && opts.sha !== mr.headSha) return { status: 409 as const };
    if (mr.mergeable === "conflict") return { status: 405 as const };
    const r = await repo.owner.api.post(plaingit(repo, `/${n}/merge`), { squash: opts.squash, deleteSource: opts.deleteSource });
    if (r.status !== 200) return { status: 405 as const };
    mergers.set(key(repo, n), login);
    return { status: 200 as const, mr: r.json };
  };

  const github = async (req: IncomingMessage, res: ServerResponse, body: string, url: URL) => {
    const user = whoami(req);
    if (!user) return json(res, 401, { message: "Bad credentials" });
    const input = body ? JSON.parse(body) : {};
    const p = url.pathname;
    const method = req.method ?? "GET";
    if (p === "/user") return json(res, 200, { login: user.login, id: user.id });
    if (p.startsWith("/user/repos")) {
      const list = [...repos.values()].filter((r) => level(r, user.login) >= read);
      return json(res, 200, list.map((r) => ({ id: r.id, full_name: r.path, clone_url: cloneUrl(r), html_url: webUrl(r), private: true, default_branch: "main", description: r.description })));
    }
    const um = /^\/users\/([^/]+)$/.exec(p);
    if (um) return byLogin.has(um[1] ?? "") ? json(res, 200, { login: um[1] }) : json(res, 404, { message: "Not Found" });
    const m = /^\/repos\/([^/]+\/[^/]+)(\/.*)?$/.exec(p);
    const repo = m ? repos.get(m[1] ?? "") : undefined;
    if (!m || !repo || level(repo, user.login) < read) return json(res, 404, { message: "Not Found" });
    const lv = level(repo, user.login);
    const rest = m[2] ?? "";
    const needWrite = () => json(res, 403, { message: "Must have push access to repository" });
    const needAdmin = () => json(res, 403, { message: "Must have admin rights to Repository." });
    if (rest === "") {
      return json(res, 200, {
        id: repo.id, full_name: repo.path, clone_url: cloneUrl(repo), html_url: webUrl(repo), default_branch: "main", description: repo.description, private: true,
        permissions: { admin: lv >= 5, maintain: lv >= 4, push: lv >= 3, triage: lv >= 2, pull: true },
      });
    }
    if (rest === "/pulls" && method === "GET") {
      const state = url.searchParams.get("state") ?? "open";
      const states = state === "open" ? ["open"] : state === "closed" ? ["merged", "closed"] : ["open", "merged", "closed"];
      return json(res, 200, (await listMrs(repo, states)).map((mr) => ghPull(repo, mr)));
    }
    if (rest === "/pulls" && method === "POST") {
      if (lv < write) return needWrite();
      const head = String(input.head ?? "").replace(/^[^:]+:/, "");
      const r = await repo.owner.api.post(plaingit(repo), { title: input.title, description: input.body ?? "", sourceBranch: head, targetBranch: input.base });
      if (r.status !== 200) return json(res, 422, { message: "Validation Failed", errors: [{ message: r.json?.error ?? "invalid" }] });
      authors.set(key(repo, r.json.number), user.login);
      return json(res, 201, ghPull(repo, r.json));
    }
    const pm = /^\/pulls\/(\d+)(\/.*)?$/.exec(rest);
    if (pm) {
      const n = pm[1] ?? "";
      const sub = pm[2] ?? "";
      if (sub === "" && method === "GET") {
        const mr = await loadMr(repo, n);
        return mr ? json(res, 200, ghPull(repo, mr)) : json(res, 404, { message: "Not Found" });
      }
      if (sub === "" && method === "PATCH") {
        if (lv < write) return needWrite();
        const r = await repo.owner.api.patch(plaingit(repo, `/${n}`), { title: input.title, description: input.body, state: input.state });
        if (r.status !== 200) return json(res, 422, { message: "Validation Failed", errors: [{ message: r.json?.error }] });
        return json(res, 200, ghPull(repo, r.json));
      }
      if (sub === "/merge" && method === "PUT") {
        if (lv < write) return needWrite();
        const done = await merge(repo, n, user.login, { sha: input.sha, squash: input.merge_method === "squash", deleteSource: false });
        if (done.status === 409) return json(res, 409, { message: "Head branch was modified. Review and try the merge again." });
        if (done.status === 405) return json(res, 405, { message: "Pull Request is not mergeable" });
        if (done.status === 404) return json(res, 404, { message: "Not Found" });
        return json(res, 200, { merged: true, sha: done.mr.mergeSha, message: "Pull Request successfully merged" });
      }
      if (sub === "/comments" && method === "GET") {
        const list = (comments.get(key(repo, n)) ?? []).filter((c) => c.path);
        return json(res, 200, list.map((c) => ({ id: c.id, user: { login: c.login }, body: c.body, path: c.path, line: c.line, side: "RIGHT", created_at: c.createdAt })));
      }
      if (sub === "/reviews" && method === "GET") {
        const list = reviews.get(key(repo, n)) ?? [];
        return json(res, 200, list.map((r) => ({ id: r.id, user: { login: r.login }, state: r.state, body: "", commit_id: r.sha, submitted_at: r.at })));
      }
      if (sub === "/reviews" && method === "POST") {
        if (lv < write) return needWrite();
        if (authors.get(key(repo, n)) === user.login) return json(res, 422, { message: "Unprocessable Entity", errors: ["Can not approve your own pull request"] });
        const list = reviews.get(key(repo, n)) ?? [];
        list.push({ id: nextId++, login: user.login, state: input.event === "APPROVE" ? "APPROVED" : "COMMENTED", sha: input.commit_id ?? "", at: new Date().toISOString() });
        reviews.set(key(repo, n), list);
        return json(res, 200, { id: nextId });
      }
    }
    const cm = /^\/issues\/(\d+)\/comments$/.exec(rest);
    if (cm) {
      const k = key(repo, cm[1] ?? "");
      const list = comments.get(k) ?? [];
      if (method === "POST") {
        list.push({ id: nextId++, login: user.login, body: String(input.body ?? ""), createdAt: new Date().toISOString() });
        comments.set(k, list);
        return json(res, 201, { id: nextId });
      }
      return json(res, 200, list.filter((c) => !c.path).map((c) => ({ id: c.id, user: { login: c.login }, body: c.body, created_at: c.createdAt })));
    }
    const dm = /^\/git\/refs\/heads\/(.+)$/.exec(rest);
    if (dm && method === "DELETE") {
      if (lv < write) return needWrite();
      await deleteBranch(repo, decodeURIComponent(dm[1] ?? ""));
      return json(res, 204);
    }
    if (rest.startsWith("/collaborators") && rest.split("/").length === 2 && method === "GET") {
      if (lv < write) return needWrite();
      return json(res, 200, [...repo.access].map(([login, l]) => ({ login, role_name: githubRoleNames[l], permissions: { pull: l >= 1, triage: l >= 2, push: l >= 3, maintain: l >= 4, admin: l >= 5 } })));
    }
    const col = /^\/collaborators\/([^/]+)$/.exec(rest);
    if (col) {
      if (lv < admin) return needAdmin();
      const login = decodeURIComponent(col[1] ?? "");
      if (method === "DELETE") {
        repo.access.delete(login);
        return json(res, 204);
      }
      if (!byLogin.has(login)) return json(res, 404, { message: "Not Found" });
      const l = githubRoles.indexOf(String(input.permission ?? "push"));
      if (l < 1) return json(res, 422, { message: "Validation Failed" });
      if (repo.access.has(login)) {
        repo.access.set(login, l);
        return json(res, 204);
      }
      const list = invites.get(repo.path) ?? [];
      const inv = { id: nextId++, login, level: l };
      list.push(inv);
      invites.set(repo.path, list);
      return json(res, 201, { id: inv.id, invitee: { login }, permissions: githubRoleNames[l] });
    }
    if (rest === "/invitations" && method === "GET") {
      if (lv < admin) return needAdmin();
      return json(res, 200, (invites.get(repo.path) ?? []).map((i) => ({ id: i.id, invitee: { login: i.login }, permissions: githubRoleNames[i.level] })));
    }
    const im = /^\/invitations\/(\d+)$/.exec(rest);
    if (im) {
      if (lv < admin) return needAdmin();
      const list = invites.get(repo.path) ?? [];
      const inv = list.find((i) => i.id === Number(im[1]));
      if (!inv) return json(res, 404, { message: "Not Found" });
      if (method === "DELETE") {
        invites.set(repo.path, list.filter((i) => i !== inv));
        return json(res, 204);
      }
      inv.level = githubRoleNames.indexOf(String(input.permissions));
      return json(res, 200, { id: inv.id, invitee: { login: inv.login }, permissions: githubRoleNames[inv.level] });
    }
    return json(res, 404, { message: "Not Found" });
  };

  const gitlab = async (req: IncomingMessage, res: ServerResponse, body: string, url: URL) => {
    const user = whoami(req);
    if (!user) return json(res, 401, { message: "401 Unauthorized" });
    const input = body ? JSON.parse(body) : {};
    const p = url.pathname.slice("/api/v4".length);
    const method = req.method ?? "GET";
    if (p === "/user") return json(res, 200, { id: user.id, username: user.login });
    if (p === "/users") {
      const u = byLogin.get(url.searchParams.get("username") ?? "");
      return json(res, 200, u ? [{ id: u.id, username: u.login, name: u.name }] : []);
    }
    const project = (r: ForgeRepo) => ({
      id: r.id, path_with_namespace: r.path, http_url_to_repo: cloneUrl(r), web_url: webUrl(r), default_branch: "main", description: r.description, visibility: "private",
      permissions: { project_access: { access_level: level(r, user.login) }, group_access: null },
    });
    if (p === "/projects") return json(res, 200, [...repos.values()].filter((r) => level(r, user.login) >= read).map(project));
    const m = /^\/projects\/([^/]+)(\/.*)?$/.exec(p);
    const id = decodeURIComponent(m?.[1] ?? "");
    const repo = [...repos.values()].find((r) => String(r.id) === id || r.path === id);
    if (!m || !repo || level(repo, user.login) < read) return json(res, 404, { message: "404 Project Not Found" });
    const lv = level(repo, user.login);
    const rest = m[2] ?? "";
    const forbidden = () => json(res, 403, { message: "403 Forbidden" });
    if (rest === "") return json(res, 200, project(repo));
    if (rest === "/merge_requests" && method === "GET") {
      const state = url.searchParams.get("state") ?? "all";
      const states = state === "opened" ? ["open"] : state === "all" ? ["open", "merged", "closed"] : [state];
      return json(res, 200, (await listMrs(repo, states)).map((mr) => glMr(repo, mr)));
    }
    if (rest === "/merge_requests" && method === "POST") {
      if (lv < write) return forbidden();
      const r = await repo.owner.api.post(plaingit(repo), { title: input.title, description: input.description ?? "", sourceBranch: input.source_branch, targetBranch: input.target_branch });
      if (r.status === 409) return json(res, 409, { message: ["Another open merge request already exists for this source branch"] });
      if (r.status !== 200) return json(res, 400, { message: { source_branch: [r.json?.error ?? "is invalid"] } });
      authors.set(key(repo, r.json.number), user.login);
      return json(res, 201, glMr(repo, r.json));
    }
    const mm = /^\/merge_requests\/(\d+)(\/.*)?$/.exec(rest);
    if (mm) {
      const n = mm[1] ?? "";
      const sub = mm[2] ?? "";
      const k = key(repo, n);
      if (sub === "" && method === "GET") {
        const mr = await loadMr(repo, n);
        return mr ? json(res, 200, glMr(repo, mr)) : json(res, 404, { message: "404 Not found" });
      }
      if (sub === "" && method === "PUT") {
        if (lv < write) return forbidden();
        const state = input.state_event === "close" ? "closed" : input.state_event === "reopen" ? "open" : undefined;
        const r = await repo.owner.api.patch(plaingit(repo, `/${n}`), { title: input.title, description: input.description, state });
        if (r.status !== 200) return json(res, 422, { message: r.json?.error });
        return json(res, 200, glMr(repo, r.json));
      }
      if (sub === "/merge" && method === "PUT") {
        if (lv < write) return forbidden();
        const done = await merge(repo, n, user.login, { sha: input.sha, squash: input.squash === true, deleteSource: input.should_remove_source_branch === true });
        if (done.status === 409) return json(res, 409, { message: "SHA does not match HEAD of source branch" });
        if (done.status === 405) return json(res, 422, { message: "Branch cannot be merged" });
        if (done.status === 404) return json(res, 404, { message: "404 Not found" });
        return json(res, 200, glMr(repo, done.mr));
      }
      if (sub === "/notes") {
        const list = comments.get(k) ?? [];
        if (method === "POST") {
          list.push({ id: nextId++, login: user.login, body: String(input.body ?? ""), createdAt: new Date().toISOString() });
          comments.set(k, list);
          return json(res, 201, { id: nextId });
        }
        return json(res, 200, [
          { id: 1, body: "added 1 commit", system: true, author: glUser(repo.owner.username), created_at: new Date(0).toISOString() },
          ...list.map((c) => ({
            id: c.id, body: c.body, system: false, author: glUser(c.login), created_at: c.createdAt,
            position: c.path ? { new_path: c.path, old_path: c.path, new_line: c.line, old_line: null, head_sha: "" } : null,
          })),
        ]);
      }
      if (sub === "/approvals") {
        return json(res, 200, { approved_by: (reviews.get(k) ?? []).map((r) => ({ user: glUser(r.login) })) });
      }
      if (sub === "/approve" || sub === "/unapprove") {
        if (lv < write) return forbidden();
        const list = (reviews.get(k) ?? []).filter((r) => r.login !== user.login);
        if (sub === "/approve") list.push({ id: nextId++, login: user.login, state: "APPROVED", sha: input.sha ?? "", at: new Date().toISOString() });
        reviews.set(k, list);
        return json(res, 201, {});
      }
    }
    if (rest === "/members" && method === "GET") {
      return json(res, 200, [...repo.access].map(([login, l]) => ({ ...glUser(login), access_level: l })));
    }
    if (rest === "/members" && method === "POST") {
      if (lv < admin) return forbidden();
      const u = [...byLogin.values()].find((x) => x.id === Number(input.user_id));
      if (!u) return json(res, 404, { message: "404 User Not Found" });
      if (repo.access.has(u.login)) return json(res, 409, { message: "Member already exists" });
      repo.access.set(u.login, Number(input.access_level));
      return json(res, 201, { ...glUser(u.login), access_level: Number(input.access_level) });
    }
    const mem = /^\/members\/(\d+)$/.exec(rest);
    if (mem) {
      if (lv < admin) return forbidden();
      const u = [...byLogin.values()].find((x) => x.id === Number(mem[1]));
      if (!u || !repo.access.has(u.login)) return json(res, 404, { message: "404 Member Not Found" });
      if (method === "DELETE") {
        repo.access.delete(u.login);
        return json(res, 204);
      }
      repo.access.set(u.login, Number(input.access_level));
      return json(res, 200, { ...glUser(u.login), access_level: Number(input.access_level) });
    }
    return json(res, 404, { message: "404 Not Found" });
  };

  fake = await startHttpsFake({
    handle: (req, res, body) => {
      const url = new URL(req.url ?? "/", "https://forge.test");
      const git = gitPath(url);
      if (git) return gitRequest(req, res, body, url, git);
      if (kind === "gitlab" && !url.pathname.startsWith("/api/v4/")) return json(res, 404, { message: "404 Not Found" });
      const run = kind === "github" ? github : gitlab;
      run(req, res, body, url).catch((err) => json(res, 500, { message: String(err) }));
      return true;
    },
    proxyTo: () => server.url,
  });

  const forge: Forge = Object.assign(fake, {
    kind,
    apiUrl: fake.url,
    addUser(login: string, token: string) {
      const u = { id: nextId++, login, name: login.replace(/-/g, " ") };
      users.set(token, u);
      byLogin.set(login, u);
      return u;
    },
    addRepo(owner: User, fullName: string, access: Record<string, number>) {
      const r: ForgeRepo = { id: nextId++, path: fullName, owner, access: new Map(Object.entries(access)), protectedBranches: new Set(), description: `Original of ${fullName}` };
      repos.set(fullName, r);
      return r;
    },
    repo(path: string) {
      const r = repos.get(path);
      if (!r) throw new Error(`no fake repo ${path}`);
      return r;
    },
    invitations: (path: string) => invites.get(path) ?? [],
    async openRequest(path: string, login: string, r: { title: string; body: string; head: string; base: string }) {
      const repo = repos.get(path);
      if (!repo) throw new Error(`no fake repo ${path}`);
      const res = await repo.owner.api.post(plaingit(repo), { title: r.title, description: r.body, sourceBranch: r.head, targetBranch: r.base });
      if (res.status !== 200) throw new Error(`open request: ${res.text}`);
      authors.set(key(repo, res.json.number), login);
      return res.json.number as number;
    },
    addLineComment(path: string, number: number, c: { login: string; body: string; file: string; line: number }) {
      const k = `${path}#${number}`;
      const list = comments.get(k) ?? [];
      list.push({ id: nextId++, login: c.login, body: c.body, createdAt: new Date().toISOString(), path: c.file, line: c.line });
      comments.set(k, list);
    },
  });
  return forge;
}
