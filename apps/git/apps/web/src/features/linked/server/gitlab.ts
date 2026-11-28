import type { ProviderAccount } from "~/features/integrations/server/provider-api";
import type {
  ProviderOps,
  RemoteComment,
  RemotePr,
  Res,
} from "~/features/linked/server/provider";
import { providerRequest } from "~/features/integrations/server/provider-api";
import { gitlabMergeable } from "~/features/linked/server/mergeable";
import { unix } from "~/features/linked/server/provider";

interface GlUser {
  id: number;
  username: string;
  name: string;
}

interface GlMr {
  iid: number;
  title: string;
  description: string | null;
  state: string;
  draft?: boolean;
  author: GlUser | null;
  merge_user?: GlUser | null;
  merged_by?: GlUser | null;
  merge_commit_sha: string | null;
  squash_commit_sha?: string | null;
  source_branch: string;
  target_branch: string;
  source_project_id?: number;
  project_id?: number;
  sha: string;
  created_at: string;
  updated_at: string;
  merged_at?: string | null;
  closed_at?: string | null;
  web_url: string;
  detailed_merge_status?: string;
  merge_status?: string;
  has_conflicts?: boolean;
  diff_refs?: { base_sha: string } | null;
}

const username = /^[A-Za-z0-9_][A-Za-z0-9_.-]{0,254}$/;

export function gitlabOps(
  a: ProviderAccount,
  project: number | string,
): ProviderOps {
  const base = `/projects/${encodeURIComponent(String(project))}`;
  const call = <T>(method: string, p: string, body?: unknown) =>
    providerRequest<T>(a, method, base + p, body);
  const done = async (res: Promise<Res<unknown>>): Promise<Res<null>> => {
    const r = await res;
    return r.ok ? { ok: true, data: null } : r;
  };

  const toPr = (m: GlMr): RemotePr => {
    const state =
      m.state === "merged"
        ? "merged"
        : m.state === "opened" || m.state === "locked"
          ? "open"
          : "closed";
    const fork =
      m.source_project_id &&
      m.project_id &&
      m.source_project_id !== m.project_id;
    const merger = m.merge_user ?? m.merged_by;
    return {
      number: m.iid,
      title: m.title,
      description: m.description ?? "",
      state,
      sourceBranch: fork ? `fork:${m.source_branch}` : m.source_branch,
      targetBranch: m.target_branch,
      author: m.author?.username ?? "",
      mergedBy: state === "merged" ? (merger?.username ?? "") : "",
      headSha: m.sha,
      baseSha: m.diff_refs?.base_sha ?? "",
      mergeSha:
        state === "merged"
          ? ([m.merge_commit_sha, m.squash_commit_sha].find((x) => x) ?? "")
          : "",
      createdAt: unix(m.created_at),
      updatedAt: unix(m.updated_at),
      closedAt:
        state === "merged"
          ? unix(m.merged_at) || null
          : m.closed_at
            ? unix(m.closed_at)
            : null,
      url: m.web_url,
      mergeable: gitlabMergeable(m),
    };
  };

  return {
    async lookup() {
      const r = await call<{
        id: number;
        path_with_namespace: string;
        http_url_to_repo: string;
        web_url: string;
        default_branch: string | null;
        description: string | null;
      }>("GET", "");
      if (!r.ok) return r;
      return {
        ok: true,
        data: {
          path: r.data.path_with_namespace,
          projectId: r.data.id,
          cloneUrl: r.data.http_url_to_repo,
          webUrl: r.data.web_url,
          defaultBranch: r.data.default_branch ?? "",
          description: r.data.description ?? "",
        },
      };
    },

    async list() {
      const r = await call<GlMr[]>(
        "GET",
        "/merge_requests?state=all&order_by=created_at&sort=desc&per_page=100",
      );
      return r.ok ? { ok: true, data: r.data.map(toPr) } : r;
    },

    async get(n) {
      const r = await call<GlMr>("GET", `/merge_requests/${n}`);
      return r.ok ? { ok: true, data: toPr(r.data) } : r;
    },

    async comments(n) {
      const r = await call<
        {
          id: number;
          body: string;
          system: boolean;
          author: GlUser | null;
          created_at: string;
          position?: {
            new_path: string;
            old_path: string;
            new_line: number | null;
            old_line: number | null;
            head_sha: string;
          } | null;
        }[]
      >(
        "GET",
        `/merge_requests/${n}/notes?sort=asc&order_by=created_at&per_page=100`,
      );
      if (!r.ok) return r;
      const out: RemoteComment[] = [];
      for (const note of r.data) {
        // System notes are GitLab's own event lines, like "added 1 commit".
        if (note.system) continue;
        const c: RemoteComment = {
          id: note.id,
          author: note.author?.username ?? "",
          body: note.body,
          path: "",
          side: "",
          line: 0,
          commitSha: "",
          createdAt: unix(note.created_at),
        };
        const p = note.position;
        if (p?.new_line)
          Object.assign(c, {
            path: p.new_path,
            side: "new",
            line: p.new_line,
            commitSha: p.head_sha,
          });
        else if (p?.old_line)
          Object.assign(c, {
            path: p.old_path,
            side: "old",
            line: p.old_line,
            commitSha: p.head_sha,
          });
        out.push(c);
      }
      return { ok: true, data: out };
    },

    async approvals(n) {
      const r = await call<{ approved_by: { user: GlUser }[] }>(
        "GET",
        `/merge_requests/${n}/approvals`,
      );
      if (!r.ok) return r;
      return {
        ok: true,
        data: r.data.approved_by.map((x) => ({
          username: x.user.username,
          headSha: "",
          createdAt: 0,
        })),
      };
    },

    comment: (n, body) =>
      done(call("POST", `/merge_requests/${n}/notes`, { body })),

    approve: (pr, on) =>
      done(
        on
          ? call("POST", `/merge_requests/${pr.number}/approve`, {
              sha: pr.headSha,
            })
          : call("POST", `/merge_requests/${pr.number}/unapprove`),
      ),

    // The head SHA makes GitLab refuse the merge when the branch moved after PlainGit showed it.
    merge: (pr, opts) =>
      done(
        call("PUT", `/merge_requests/${pr.number}/merge`, {
          squash: opts.squash,
          should_remove_source_branch: opts.deleteSource,
          sha: pr.headSha,
        }),
      ),

    update: (n, changes) =>
      done(
        call("PUT", `/merge_requests/${n}`, {
          title: changes.title,
          description: changes.description,
          state_event:
            changes.state === "closed"
              ? "close"
              : changes.state === "open"
                ? "reopen"
                : undefined,
        }),
      ),

    async create(input) {
      const r = await call<{ iid: number }>("POST", "/merge_requests", {
        title: input.title,
        description: input.description,
        source_branch: input.source,
        target_branch: input.target,
      });
      return r.ok ? { ok: true, data: r.data.iid } : r;
    },

    // The project's direct members. Members that come from a parent group are managed on GitLab.
    async members() {
      const r = await call<(GlUser & { access_level: number })[]>(
        "GET",
        "/members?per_page=100",
      );
      if (!r.ok) return r;
      return {
        ok: true,
        data: r.data.map((m) => ({
          id: String(m.id),
          username: m.username,
          name: m.name,
          role: String(m.access_level),
          pending: false,
          invitationId: 0,
        })),
      };
    },

    async setMember(input) {
      const level = Number(input.role);
      if (input.id)
        return done(
          call("PUT", `/members/${encodeURIComponent(input.id)}`, {
            access_level: level,
          }),
        );
      const who = (input.username ?? "").replace(/^@/, "").trim();
      if (!username.test(who))
        return { ok: false, status: 400, message: "Enter a GitLab username" };
      const users = await providerRequest<GlUser[]>(
        a,
        "GET",
        `/users?username=${encodeURIComponent(who)}`,
      );
      if (!users.ok) return users;
      const user = users.data[0];
      if (!user)
        return {
          ok: false,
          status: 400,
          message: `GitLab has no user named ${who}`,
        };
      return done(
        call("POST", "/members", { user_id: user.id, access_level: level }),
      );
    },

    removeMember: (input) =>
      done(call("DELETE", `/members/${encodeURIComponent(input.id)}`)),
  };
}
