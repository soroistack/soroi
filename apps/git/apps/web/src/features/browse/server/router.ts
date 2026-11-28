import type { Viewer } from "~/features/accounts/accounts";
import type { Repo } from "~/features/repos/server/service";
import { z } from "zod/v4";
import { repoUrl } from "~/features/browse/browse";
import { blame } from "~/features/browse/server/blame";
import { readBlob } from "~/features/browse/server/blob";
import { compare } from "~/features/browse/server/compare";
import { commitDiff } from "~/features/browse/server/diff";
import { commitGraph } from "~/features/browse/server/graph";
import { grep } from "~/features/browse/server/grep";
import {
  commitBySha,
  commitCount,
  lastCommit,
  log,
} from "~/features/browse/server/log";
import { branches, resolveRefPath, tags } from "~/features/browse/server/refs";
import {
  allFiles,
  findReadme,
  pathKind,
  tree,
} from "~/features/browse/server/tree";
import { combine } from "~/features/checks/checks";
import { statusesFor, summaries } from "~/features/checks/server/service";
import { linkedOpen } from "~/features/linked/server/merge-requests";
import { linkStatus } from "~/features/linked/server/sync";
import { countOpen, listMrs } from "~/features/merge-requests/server/service";
import { mirrorStatus } from "~/features/mirrors/server/service";
import { roleAtLeast } from "~/features/repos/repos";
import { cloneUrls } from "~/features/repos/server/clone-urls";
import {
  defaultBranch,
  findRepo,
  isEmpty,
} from "~/features/repos/server/service";
import { createTRPCRouter, publicProcedure, trpcError } from "~/platform/trpc";

const repoInput = z.object({ ns: z.string(), name: z.string() });
const pathInput = repoInput.extend({ segments: z.array(z.string()) });

const commitsPerPage = 50;
const graphPerPage = 100;

async function readable(viewer: Viewer | null, ns: string, name: string) {
  const found = await findRepo(viewer, ns, name);
  if (!found) throw trpcError("NOT_FOUND", "Not found");
  return found;
}

async function resolved(
  viewer: Viewer | null,
  input: z.infer<typeof pathInput>,
) {
  const { repo, role } = await readable(viewer, input.ns, input.name);
  const segments =
    input.segments.length > 0
      ? input.segments
      : [await defaultBranch(repo.dir)];
  const res = await resolveRefPath(repo.dir, segments);
  if (!res) throw trpcError("NOT_FOUND", "Not found");
  return { repo, role, fullName: `${repo.namespace}/${repo.name}`, ...res };
}

// Branches with a commit from the last hour and no open merge request, like GitHub's "had recent
// pushes" banner. The commit date stands in for the push time.
async function recentBranches(repo: Repo, viewer: Viewer | null) {
  const [list, open, head] = await Promise.all([
    branches(repo.dir),
    repo.linkProvider
      ? linkedOpen(repo, viewer).then((o) => o.sources)
      : listMrs(repo.id, "open").then((l) => l.map((m) => m.sourceBranch)),
    defaultBranch(repo.dir),
  ]);
  const withMr = new Set(open);
  const cutoff = Date.now() / 1000 - 3600;
  return list
    .filter((b) => b.name !== head && !withMr.has(b.name) && b.date >= cutoff)
    .slice(0, 3);
}

const refInput = repoInput.extend({ ref: z.string() });

// The commit of a ref for the palette. An empty ref means the default branch.
const paletteCommit = (
  viewer: Viewer | null,
  input: z.infer<typeof refInput>,
) =>
  resolved(viewer, {
    ns: input.ns,
    name: input.name,
    segments: input.ref ? input.ref.split("/") : [],
  });

export const browseRouter = createTRPCRouter({
  // The commit graph of all branches, or of one branch.
  graph: publicProcedure
    .input(
      repoInput.extend({
        branch: z.string().default(""),
        page: z.number().int().min(1).default(1),
      }),
    )
    .query(async ({ ctx, input }) => {
      const { repo } = await readable(ctx.viewer, input.ns, input.name);
      const [head, list] = await Promise.all([
        defaultBranch(repo.dir),
        branches(repo.dir),
      ]);
      if (input.branch && !list.some((b) => b.name === input.branch))
        throw trpcError("NOT_FOUND", "Not found");
      const graph = await commitGraph(
        repo.dir,
        input.branch,
        head,
        (input.page - 1) * graphPerPage,
        graphPerPage,
      );
      return { ...graph, page: input.page, branch: input.branch };
    }),

  // Every file at a ref, for the file finder in the ⌘K palette.
  files: publicProcedure.input(refInput).query(async ({ ctx, input }) => {
    const r = await paletteCommit(ctx.viewer, input);
    return allFiles(r.repo.dir, r.commit);
  }),

  // Lines of code at a ref, for the code search in the ⌘K palette.
  search: publicProcedure
    .input(refInput.extend({ q: z.string().max(200) }))
    .query(async ({ ctx, input }) => {
      const r = await paletteCommit(ctx.viewer, input);
      return grep(r.repo.dir, r.commit, input.q);
    }),

  // The repo header that every repo page shows.
  repo: publicProcedure.input(repoInput).query(async ({ ctx, input }) => {
    const { repo, role } = await readable(ctx.viewer, input.ns, input.name);
    const empty = await isEmpty(repo.dir);
    const [head, branchList, tagList, openMrs] = await Promise.all([
      defaultBranch(repo.dir),
      empty ? [] : branches(repo.dir),
      empty ? [] : tags(repo.dir),
      repo.linkProvider
        ? linkedOpen(repo, ctx.viewer).then((o) => o.count)
        : countOpen(repo.id),
    ]);
    const urls = cloneUrls(repo.namespace, repo.name);
    return {
      namespace: repo.namespace,
      name: repo.name,
      fullName: `${repo.namespace}/${repo.name}`,
      description: repo.description,
      isPrivate: repo.isPrivate,
      isMirror: repo.mirrorUrl !== "",
      role,
      defaultBranch: head,
      empty,
      cloneHttp: urls.http,
      cloneSsh: urls.ssh,
      branches: branchList.map((b) => b.name),
      tags: tagList.map((t) => t.name),
      openMrs,
      mirror: repo.mirrorUrl ? await mirrorStatus(repo.id) : null,
      linked: repo.linkProvider
        ? {
            provider: repo.linkProvider,
            path: repo.linkPath,
            webUrl: repo.linkWebUrl,
            ...(await linkStatus(repo.id)),
          }
        : null,
    };
  }),

  tree: publicProcedure.input(pathInput).query(async ({ ctx, input }) => {
    const r = await resolved(ctx.viewer, input);
    // A file URL under /tree/ moves to /blob/, like GitHub does.
    const kind = await pathKind(r.repo.dir, r.commit, r.path);
    if (kind === "file")
      return {
        kind: "redirect" as const,
        href: repoUrl(r.fullName, "blob", r.ref, r.path),
      };
    const entries = kind ? await tree(r.repo.dir, r.commit, r.path) : null;
    if (!entries) throw trpcError("NOT_FOUND", "Not found");
    const [last, readme, count] = await Promise.all([
      lastCommit(r.repo.dir, r.commit, r.path),
      findReadme(r.repo.dir, r.commit, entries),
      r.path ? Promise.resolve(0) : commitCount(r.repo.dir, r.commit),
    ]);
    const showRecent =
      !r.path && roleAtLeast(r.role, "write") && !r.repo.mirrorUrl;
    return {
      kind: "tree" as const,
      ref: r.ref,
      path: r.path,
      entries,
      lastCommit: last,
      readme,
      commitCount: count,
      recentBranches: showRecent
        ? await recentBranches(r.repo, ctx.viewer)
        : [],
    };
  }),

  blob: publicProcedure.input(pathInput).query(async ({ ctx, input }) => {
    const r = await resolved(ctx.viewer, input);
    const kind = await pathKind(r.repo.dir, r.commit, r.path);
    if (kind === "dir")
      return {
        kind: "redirect" as const,
        href: repoUrl(r.fullName, "tree", r.ref, r.path),
      };
    const blob = kind ? await readBlob(r.repo.dir, r.commit, r.path) : null;
    if (!blob) throw trpcError("NOT_FOUND", "Not found");
    const last = await lastCommit(r.repo.dir, r.commit, r.path);
    return {
      kind: "blob" as const,
      ref: r.ref,
      path: r.path,
      blob,
      lastCommit: last,
    };
  }),

  blame: publicProcedure.input(pathInput).query(async ({ ctx, input }) => {
    const r = await resolved(ctx.viewer, input);
    const res = await blame(r.repo.dir, r.commit, r.path);
    if (!res.ok && res.reason === "large")
      throw trpcError("BAD_REQUEST", "This file is too large to blame");
    if (!res.ok) throw trpcError("NOT_FOUND", "Not found");
    return { ref: r.ref, path: r.path, chunks: res.chunks };
  }),

  commits: publicProcedure
    .input(pathInput.extend({ page: z.number().int().min(1).default(1) }))
    .query(async ({ ctx, input }) => {
      const r = await resolved(ctx.viewer, input);
      const { commits, hasMore } = await log(
        r.repo.dir,
        r.commit,
        r.path,
        (input.page - 1) * commitsPerPage,
        commitsPerPage,
      );
      const statuses = await summaries(
        r.repo.id,
        commits.map((c) => c.sha),
      );
      return {
        ref: r.ref,
        path: r.path,
        commits,
        statuses,
        page: input.page,
        hasMore,
      };
    }),

  commit: publicProcedure
    .input(repoInput.extend({ sha: z.string() }))
    .query(async ({ ctx, input }) => {
      const { repo } = await readable(ctx.viewer, input.ns, input.name);
      const commit = await commitBySha(repo.dir, input.sha);
      if (!commit) throw trpcError("NOT_FOUND", "Not found");
      const [diff, checks] = await Promise.all([
        commitDiff(repo.dir, commit.sha),
        statusesFor(repo.id, commit.sha),
      ]);
      return {
        commit,
        diff,
        checks,
        checkState: combine(checks.map((c) => c.state)),
      };
    }),

  compare: publicProcedure
    .input(repoInput.extend({ spec: z.string() }))
    .query(async ({ ctx, input }) => {
      const { repo, role } = await readable(ctx.viewer, input.ns, input.name);
      return compare(repo, input.spec, roleAtLeast(role, "write"));
    }),

  branches: publicProcedure.input(repoInput).query(async ({ ctx, input }) => {
    const { repo } = await readable(ctx.viewer, input.ns, input.name);
    return branches(repo.dir);
  }),

  tags: publicProcedure.input(repoInput).query(async ({ ctx, input }) => {
    const { repo } = await readable(ctx.viewer, input.ns, input.name);
    return tags(repo.dir);
  }),
});
