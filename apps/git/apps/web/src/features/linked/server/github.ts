import type { ProviderAccount } from "~/features/integrations/server/provider-api";
import type { RemoteMember } from "~/features/linked/linked";
import type {
  ProviderOps,
  RemoteApproval,
  RemoteComment,
  RemotePr,
  Res,
} from "~/features/linked/server/provider";
import { providerRequest } from "~/features/integrations/server/provider-api";
import { githubMergeable } from "~/features/linked/server/mergeable";
import { unix } from "~/features/linked/server/provider";

interface GhUser {
  login: string;
}

interface GhPull {
  number: number;
  title: string;
  body: string | null;
  state: string;
  draft?: boolean;
  merged_at: string | null;
  closed_at: string | null;
  created_at: string;
  updated_at: string;
  merge_commit_sha: string | null;
  user: GhUser | null;
  merged_by?: GhUser | null;
  html_url: string;
  mergeable?: boolean | null;
  mergeable_state?: string;
  head: {
    ref: string;
    sha: string;
    label: string;
    repo: { full_name: string } | null;
  };
  base: { ref: string; sha: string };
}

interface GhComment {
  id: number;
  user: GhUser | null;
  body: string;
  path?: string;
  line?: number | null;
  original_line?: number | null;
  side?: string;
  commit_id?: string;
  created_at: string;
}

interface GhReview {
  id: number;
  user: GhUser | null;
  body: string | null;
  state: string;
  commit_id: string;
  submitted_at: string;
}

const login = /^[A-Za-z0-9](?:[A-Za-z0-9-]{0,38})$/;

// GitHub names roles read and write in some answers and pull and push in requests.
const roleName = (name: string) =>
  name === "read" ? "pull" : name === "write" ? "push" : name;
const inviteName = (role: string) =>
  role === "pull" ? "read" : role === "push" ? "write" : role;

const refPath = (branch: string) =>
  branch.split("/").map(encodeURIComponent).join("/");

export function githubOps(a: ProviderAccount, path: string): ProviderOps {
  const base = `/repos/${path.split("/").map(encodeURIComponent).join("/")}`;
  const call = <T>(method: string, p: string, body?: unknown) =>
    providerRequest<T>(a, method, base + p, body);
  const done = async (res: Promise<Res<unknown>>): Promise<Res<null>> => {
    const r = await res;
    return r.ok ? { ok: true, data: null } : r;
  };

  const toPr = (p: GhPull): RemotePr => {
    const state =
      p.state === "open" ? "open" : p.merged_at ? "merged" : "closed";
    const sameRepo =
      p.head.repo?.full_name.toLowerCase() === path.toLowerCase();
    return {
      number: p.number,
      title: p.title,
      description: p.body ?? "",
      state,
      // A branch of a fork is not a branch here, so it keeps GitHub's owner:branch label.
      sourceBranch: sameRepo ? p.head.ref : p.head.label,
      targetBranch: p.base.ref,
      author: p.user?.login ?? "",
      mergedBy: state === "merged" ? (p.merged_by?.login ?? "") : "",
      headSha: p.head.sha,
      baseSha: p.base.sha,
      mergeSha: state === "merged" ? (p.merge_commit_sha ?? "") : "",
      createdAt: unix(p.created_at),
      updatedAt: unix(p.updated_at),
      closedAt: p.closed_at ? unix(p.closed_at) : null,
      url: p.html_url,
      mergeable: githubMergeable(p),
    };
  };

  const reviews = async (n: number) =>
    call<GhReview[]>("GET", `/pulls/${n}/reviews?per_page=100`);

  return {
    async lookup() {
      const r = await call<{
        full_name: string;
        clone_url: string;
        html_url: string;
        default_branch: string;
        description: string | null;
      }>("GET", "");
      if (!r.ok) return r;
      return {
        ok: true,
        data: {
          path: r.data.full_name,
          projectId: 0,
          cloneUrl: r.data.clone_url,
          webUrl: r.data.html_url,
          defaultBranch: r.data.default_branch,
          description: r.data.description ?? "",
        },
      };
    },

    async list() {
      const r = await call<GhPull[]>(
        "GET",
        "/pulls?state=all&sort=created&direction=desc&per_page=100",
      );
      return r.ok ? { ok: true, data: r.data.map(toPr) } : r;
    },

    async get(n) {
      const r = await call<GhPull>("GET", `/pulls/${n}`);
      return r.ok ? { ok: true, data: toPr(r.data) } : r;
    },

    // GitHub keeps three lists: conversation comments, line comments and review texts.
    async comments(n) {
      const [general, lines, revs] = await Promise.all([
        call<GhComment[]>("GET", `/issues/${n}/comments?per_page=100`),
        call<GhComment[]>("GET", `/pulls/${n}/comments?per_page=100`),
        reviews(n),
      ]);
      if (!general.ok) return general;
      if (!lines.ok) return lines;
      if (!revs.ok) return revs;
      const out: RemoteComment[] = [];
      for (const c of general.data)
        out.push({
          id: c.id,
          author: c.user?.login ?? "",
          body: c.body,
          path: "",
          side: "",
          line: 0,
          commitSha: "",
          createdAt: unix(c.created_at),
        });
      for (const c of lines.data)
        out.push({
          id: c.id,
          author: c.user?.login ?? "",
          body: c.body,
          path: c.path ?? "",
          side: c.side === "LEFT" ? "old" : "new",
          line: c.line ?? c.original_line ?? 0,
          commitSha: c.commit_id ?? "",
          createdAt: unix(c.created_at),
        });
      for (const r of revs.data)
        if (r.body?.trim())
          out.push({
            id: r.id,
            author: r.user?.login ?? "",
            body: r.body,
            path: "",
            side: "",
            line: 0,
            commitSha: "",
            createdAt: unix(r.submitted_at),
          });
      out.sort((x, y) => x.createdAt - y.createdAt);
      return { ok: true, data: out };
    },

    // Each reviewer's last decision counts. A later "changes requested" cancels an approval.
    async approvals(n) {
      const r = await reviews(n);
      if (!r.ok) return r;
      const last = new Map<string, GhReview>();
      for (const rev of r.data) {
        if (rev.state === "COMMENTED" || rev.state === "PENDING") continue;
        last.set(rev.user?.login ?? "", rev);
      }
      const out: RemoteApproval[] = [];
      for (const [user, rev] of last)
        if (rev.state === "APPROVED")
          out.push({
            username: user,
            headSha: rev.commit_id,
            createdAt: unix(rev.submitted_at),
          });
      return { ok: true, data: out };
    },

    comment: (n, body) => done(call("POST", `/issues/${n}/comments`, { body })),

    async approve(pr, on) {
      if (!on)
        return {
          ok: false,
          status: 400,
          message:
            "GitHub cannot take back an approval through its API. Dismiss the review on GitHub",
        };
      return done(
        call("POST", `/pulls/${pr.number}/reviews`, {
          event: "APPROVE",
          commit_id: pr.headSha,
        }),
      );
    },

    // The head SHA makes GitHub refuse the merge when the branch moved after PlainGit showed it.
    async merge(pr, opts) {
      const r = await call("PUT", `/pulls/${pr.number}/merge`, {
        merge_method: opts.squash ? "squash" : "merge",
        sha: pr.headSha,
      });
      if (!r.ok) return r;
      if (opts.deleteSource && !pr.sourceBranch.includes(":")) {
        const del = await call(
          "DELETE",
          `/git/refs/heads/${refPath(pr.sourceBranch)}`,
        );
        if (!del.ok)
          console.warn("delete branch after merge", path, del.message);
      }
      return { ok: true, data: null };
    },

    update: (n, changes) =>
      done(
        call("PATCH", `/pulls/${n}`, {
          title: changes.title,
          body: changes.description,
          state: changes.state,
        }),
      ),

    async create(input) {
      const r = await call<{ number: number }>("POST", "/pulls", {
        title: input.title,
        body: input.description,
        head: input.source,
        base: input.target,
      });
      return r.ok ? { ok: true, data: r.data.number } : r;
    },

    async members() {
      const [collabs, invites] = await Promise.all([
        call<
          {
            login: string;
            role_name?: string;
            permissions?: Record<string, boolean>;
          }[]
        >("GET", "/collaborators?affiliation=direct&per_page=100"),
        call<{ id: number; invitee: GhUser | null; permissions: string }[]>(
          "GET",
          "/invitations?per_page=100",
        ),
      ]);
      if (!collabs.ok) return collabs;
      const out: RemoteMember[] = collabs.data.map((c) => {
        let role = roleName(c.role_name ?? "");
        if (!role)
          role =
            ["admin", "maintain", "push", "triage", "pull"].find(
              (p) => c.permissions?.[p],
            ) ?? "pull";
        return {
          id: c.login,
          username: c.login,
          name: "",
          role,
          pending: false,
          invitationId: 0,
        };
      });
      // Only admins see invitations. Others still get the collaborators.
      if (invites.ok)
        for (const inv of invites.data)
          out.push({
            id: inv.invitee?.login ?? "",
            username: inv.invitee?.login ?? "",
            name: "",
            role: roleName(inv.permissions),
            pending: true,
            invitationId: inv.id,
          });
      return { ok: true, data: out };
    },

    // A new collaborator gets an invitation from GitHub, which they accept on GitHub.
    async setMember(input) {
      if (input.invitationId)
        return done(
          call("PATCH", `/invitations/${input.invitationId}`, {
            permissions: inviteName(input.role),
          }),
        );
      const who = ([input.id, input.username].find((x) => x) ?? "")
        .replace(/^@/, "")
        .trim();
      if (!login.test(who))
        return { ok: false, status: 400, message: "Enter a GitHub username" };
      if (!input.id) {
        const user = await providerRequest(
          a,
          "GET",
          `/users/${encodeURIComponent(who)}`,
        );
        if (!user.ok)
          return user.providerStatus === 404
            ? {
                ok: false,
                status: 400,
                message: `GitHub has no user named ${who}`,
              }
            : user;
      }
      return done(
        call("PUT", `/collaborators/${encodeURIComponent(who)}`, {
          permission: input.role,
        }),
      );
    },

    removeMember: (input) =>
      done(
        input.invitationId
          ? call("DELETE", `/invitations/${input.invitationId}`)
          : call("DELETE", `/collaborators/${encodeURIComponent(input.id)}`),
      ),
  };
}
