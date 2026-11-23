import type { GraphData } from "../graph/types";

export type Workspace = { slug: string; name: string; role: "owner" | "member"; personal?: boolean };
export type Viewer = { username: string; isAdmin: boolean; theme: "system" | "light" | "dark"; workspaces: Workspace[] };

export type Repo = {
  id: number;
  namespace: string;
  name: string;
  description: string;
  isPrivate: boolean;
  createdAt: number;
  pushedAt: number | null;
  mirrorUrl?: string;
  mirrorSyncedAt?: number;
  mirrorError?: string;
};

export type RepoContext = Repo & {
  role: "read" | "write" | "admin";
  defaultBranch: string;
  empty: boolean;
  ref: string;
  cloneHttp: string;
  cloneSsh: string;
  branches: string[];
  tags: string[];
  openMrs: number;
};

export type Commit = {
  sha: string;
  parents: string[];
  authorName: string;
  authorEmail: string;
  authorDate: number;
  subject: string;
  body?: string;
};

export type TreeEntry = { name: string; path: string; kind: "dir" | "file" | "symlink" | "submodule"; size: number };
export type Readme = { path: string; html?: string; text?: string };
export type Blob = { path: string; size: number; kind: "text" | "image" | "binary" | "large"; lines?: string[]; markdown?: string };
export type Ref = { name: string; sha: string; subject: string; date: number; isDefault?: boolean };
export type DiffLine = { k: " " | "+" | "-"; o?: number; n?: number; t: string };
export type Hunk = { header: string; lines: DiffLine[] };
export type FileDiff = {
  oldPath: string;
  newPath: string;
  status: "added" | "deleted" | "modified" | "renamed";
  binary?: boolean;
  additions: number;
  deletions: number;
  truncated?: boolean;
  hunks: Hunk[];
};
export type Diff = { files: FileDiff[]; truncated?: boolean };
export type BlameChunk = { sha: string; author: string; authorDate: number; subject: string; startLine: number; lines: string[] };
export type SSHKey = { id: number; name: string; fingerprint: string; keyType: string; lastUsedAt: number | null; createdAt: number };
export type AccessToken = { id: number; name: string; lastUsedAt: number | null; createdAt: number };
export type CheckState = "pending" | "success" | "failure" | "error";
export type CheckStatus = { context: string; state: CheckState; description: string; target_url: string; created_at: number; updated_at: number };
export type StatusMap = Record<string, "pending" | "success" | "failure">;

export type MRState = "open" | "merged" | "closed";
export type MergeRequest = {
  number: number;
  title: string;
  description: string;
  sourceBranch: string;
  targetBranch: string;
  state: MRState;
  author: string;
  headSha: string;
  baseSha: string;
  mergeSha?: string;
  mergedBy?: string;
  createdAt: number;
  updatedAt: number;
  closedAt: number | null;
};
export type MRComment = { id: number; author: string; body: string; html: string; path?: string; side?: "old" | "new"; line?: number; commitSha?: string; createdAt: number };
export type Approval = { username: string; headSha: string; createdAt: number };
export type Mergeability = { state: "ok" | "conflict" | "merged" | "noSource" | "noTarget"; conflicts?: string[] };

export type WebhookDelivery = { id: number; event: string; status: number; error?: string; durationMs: number; createdAt: number };
export type Webhook = { id: number; url: string; hasSecret: boolean; events: string[]; active: boolean; createdAt: number; deliveries: WebhookDelivery[] };

export type JobState = "created" | "pending" | "running" | "success" | "failed" | "canceled" | "skipped";
export type PipelineState = "pending" | "running" | "success" | "failed" | "canceled";
export type Job = {
  id: number;
  pipelineId: number;
  name: string;
  stage: string;
  state: JobState;
  image?: string;
  exitCode?: number;
  logSize: number;
  createdAt: number;
  startedAt: number | null;
  finishedAt: number | null;
  runnerName?: string;
};
export type Pipeline = {
  id: number;
  ref: string;
  sha: string;
  state: PipelineState;
  error?: string;
  triggeredBy?: string;
  createdAt: number;
  startedAt: number | null;
  finishedAt: number | null;
  jobs: Job[];
};
export type RunningRef = { jobId: number; name: string; pipelineId: number; repo: string; startedAt: number };
export type Runner = {
  id: number;
  name: string;
  labels: string[];
  executor: string;
  version: string;
  capacity: number;
  lastSeenAt: number | null;
  createdAt: number;
  online: boolean;
  owner: string;
  scope: "all" | "selected" | "instance";
  projects: ProjectRef[];
  busy24h: number;
  running: RunningRef[];
};
export type ProjectRef = { id: number; fullName: string };
export type RunnerUsage = { online: number; total: number; slots: number; slotsInUse: number; percent: number; waitingJobs: number };
export type RunnersView = { token: string; runners: Runner[]; usage: RunnerUsage; projects: ProjectRef[]; isAdmin: boolean; baseUrl: string };
export type Integration = { id: number; provider: "github" | "gitlab"; baseUrl: string; login: string; createdAt: number };
export type RemoteRepo = { fullName: string; description: string; cloneUrl: string; webUrl: string; defaultBranch: string; private: boolean };

export type WorkspaceMember = { userId: number; username: string; role: "owner" | "member" };

export type Collaborator = { userId: number; username: string; role: "read" | "write" | "admin" };

type Base = { title: string; status: number; viewer: Viewer | null; instance: { name: string }; redirect?: string };
type RepoBase = Base & { repo: RepoContext };

export type Page =
  | (Base & { kind: "redirect"; data: null })
  | (Base & { kind: "error"; data: { status: number; message: string } })
  | (Base & { kind: "home"; data: { repos: Repo[] } })
  | (Base & {
      kind: "landing";
      data: {
        repos: Repo[];
        signupAllowed: boolean;
        sshExample: string;
        baseUrl: string;
        binary: { url: string; platform: string; size?: number };
        sourceUrl: string;
      };
    })
  | (Base & { kind: "login"; data: { signupAllowed: boolean; next: string; providers: { id: string; name: string }[]; error: string } })
  | (Base & { kind: "signup"; data: { allowed: boolean; firstUser: boolean; providers: { id: string; name: string }[] } })
  | (Base & { kind: "newRepo"; data: { namespaces: string[]; selected: string; integrations: Integration[] } })
  | (Base & {
      kind: "settings";
      data: {
        tab: "keys" | "tokens" | "appearance" | "workspaces" | "integrations" | "runners" | "cli" | "account";
        keys?: SSHKey[];
        tokens?: AccessToken[];
        theme?: "system" | "light" | "dark";
        workspaces?: Workspace[];
        integrations?: Integration[];
        runners?: RunnersView;
        baseUrl?: string;
        pgitAvailable?: boolean;
        platform?: string;
        sourceUrl?: string;
        user?: { username: string; email: string; isAdmin: boolean };
      };
    })
  | (Base & {
      kind: "namespace";
      data: {
        namespace: { slug: string; kind: string; displayName: string };
        repos: Repo[];
        tab: "repos" | "members" | "settings";
        role?: "" | "owner" | "member";
        members?: WorkspaceMember[];
        personal?: boolean;
      };
    })
  | (Base & { kind: "newWorkspace"; data: null })
  | (RepoBase & { kind: "graph"; data: GraphData })
  | (RepoBase & {
      kind: "compare";
      data: {
        base: string;
        head: string;
        mode: "..." | "..";
        error: string;
        commits: Commit[];
        diff: Diff | null;
        baseSha?: string;
        headSha?: string;
        canOpenMr?: boolean;
        existingMr?: number;
      };
    })
  | (RepoBase & { kind: "pipelines"; data: { pipelines: Pipeline[]; canRun: boolean; configFile: string } })
  | (RepoBase & { kind: "pipeline"; data: { pipeline: Pipeline; canRun: boolean } })
  | (RepoBase & { kind: "job"; data: { job: Job; pipeline: Pipeline; log: string; canRun: boolean } })
  | (RepoBase & { kind: "emptyRepo"; data: null })
  | (RepoBase & {
      kind: "tree";
      data: { path: string; entries: TreeEntry[]; lastCommit: Commit | null; readme: Readme | null; commitCount?: number; recentBranches?: Ref[] };
    })
  | (RepoBase & { kind: "blob"; data: { path: string; blob: Blob; lastCommit: Commit | null } })
  | (RepoBase & { kind: "blame"; data: { path: string; chunks: BlameChunk[] } })
  | (RepoBase & { kind: "commits"; data: { path: string; commits: Commit[]; page: number; hasMore: boolean; statuses: StatusMap } })
  | (RepoBase & { kind: "commit"; data: { commit: Commit; diff: Diff; checks: CheckStatus[]; checkState: "" | "pending" | "success" | "failure" } })
  | (RepoBase & { kind: "branches"; data: { branches: Ref[] } })
  | (RepoBase & { kind: "tags"; data: { tags: Ref[] } })
  | (RepoBase & { kind: "repoSettings"; data: { collaborators: Collaborator[]; webhooks: Webhook[]; webhookEvents: string[] } })
  | (RepoBase & {
      kind: "mergeRequests";
      data: { state: MRState | "all"; mergeRequests: MergeRequest[]; counts: Record<MRState, number>; statuses: StatusMap };
    })
  | (RepoBase & {
      kind: "newMergeRequest";
      data: { source: string; target: string; commits: Commit[]; diff: Diff | null; existing?: number };
    })
  | (RepoBase & {
      kind: "mergeRequest";
      data: {
        tab: "conversation" | "changes" | "commits";
        mergeRequest: MergeRequest;
        descriptionHtml: string;
        commitCount: number;
        fileCount: number;
        comments: MRComment[];
        approvals: Approval[];
        checks: CheckStatus[];
        checkState: "" | "pending" | "success" | "failure";
        headSha: string;
        canWrite: boolean;
        canEdit: boolean;
        canMerge: boolean;
        canApprove: boolean;
        canComment: boolean;
        mergeability?: Mergeability;
        diff?: Diff;
        commits?: Commit[];
        statuses?: StatusMap;
      };
    });

export type PageOf<K extends Page["kind"]> = Extract<Page, { kind: K }>;
