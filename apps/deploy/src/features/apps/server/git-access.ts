import type { DeploymentStatus, GitProvider } from "~/features/apps/apps";
import type { LoadedAppDeps } from "~/features/apps/server/app-deps";
import type { DbOrTx } from "~/platform/db";
import type { CommitState } from "~/providers/github/client";
import type { GitlabCommitState } from "~/providers/gitlab/client";
import { TRPCError } from "@trpc/server";
import { and, asc, eq } from "drizzle-orm";
import { z } from "zod/v4";
import { GitConnection } from "~/features/apps/server/schema";

export type GitConnectionRow = typeof GitConnection.$inferSelect;

export const COMMIT_STATUS_CONTEXT = "dokkr/deploy";

function notConfigured(provider: GitProvider) {
  return new TRPCError({
    code: "PRECONDITION_FAILED",
    message: `${provider === "github" ? "GitHub" : "GitLab"} is not set up on this Soroi Deploy server.`,
  });
}

function connectionLost(provider: GitProvider, cause?: unknown) {
  return new TRPCError({
    code: "PRECONDITION_FAILED",
    message:
      provider === "github"
        ? "Soroi Deploy cannot reach the repository. Check that its GitHub App is still installed with access to it."
        : "Soroi Deploy cannot reach GitLab with this connection. Connect GitLab again.",
    cause,
  });
}

export async function getConnection(
  db: DbOrTx,
  workspaceId: string,
  id: string,
) {
  if (!z.uuid().safeParse(id).success) return null;
  const [row] = await db
    .select()
    .from(GitConnection)
    .where(
      and(eq(GitConnection.id, id), eq(GitConnection.workspaceId, workspaceId)),
    );
  return row ?? null;
}

export async function requireConnection(
  db: DbOrTx,
  workspaceId: string,
  id: string,
) {
  const row = await getConnection(db, workspaceId, id);
  if (!row) {
    throw new TRPCError({
      code: "NOT_FOUND",
      message: "Git connection not found.",
    });
  }
  return row;
}

// What the UI and agents see. Never the refresh token.
export async function listConnections(db: DbOrTx, workspaceId: string) {
  return db
    .select({
      id: GitConnection.id,
      provider: GitConnection.provider,
      accountLogin: GitConnection.accountLogin,
      createdAt: GitConnection.createdAt,
    })
    .from(GitConnection)
    .where(eq(GitConnection.workspaceId, workspaceId))
    .orderBy(asc(GitConnection.createdAt));
}

// GitLab rotates the refresh token on every use, so the refresh runs under a row lock and
// stores the new one first. The access token lives only in memory.
export async function gitlabAccessToken(
  db: DbOrTx,
  connectionId: string,
  loaded: LoadedAppDeps,
) {
  const gitlab = loaded.git.gitlab;
  if (!gitlab) throw notConfigured("gitlab");
  return db.transaction(async (tx) => {
    const [row] = await tx
      .select({ encryptedRefreshToken: GitConnection.encryptedRefreshToken })
      .from(GitConnection)
      .where(eq(GitConnection.id, connectionId))
      .for("update");
    if (!row?.encryptedRefreshToken) throw connectionLost("gitlab");
    let fresh;
    try {
      fresh = await gitlab.refresh(
        loaded.box.decrypt(row.encryptedRefreshToken),
      );
    } catch (error) {
      throw connectionLost("gitlab", error);
    }
    await tx
      .update(GitConnection)
      .set({ encryptedRefreshToken: loaded.box.encrypt(fresh.refreshToken) })
      .where(eq(GitConnection.id, connectionId));
    return fresh.accessToken;
  });
}

async function githubInstallationToken(
  connection: GitConnectionRow,
  loaded: LoadedAppDeps,
  scope: { repositoryIds?: number[]; readOnly?: boolean } = {},
) {
  const github = loaded.git.github;
  if (!github) throw notConfigured("github");
  try {
    const minted = await github.createInstallationToken(
      connection.externalId,
      scope,
    );
    return minted.token;
  } catch (error) {
    throw connectionLost("github", error);
  }
}

export interface RepoSummary {
  id: string;
  fullName: string;
  defaultBranch: string | null;
  private: boolean;
  cloneUrl: string;
}

export async function listRepos(
  db: DbOrTx,
  connection: GitConnectionRow,
  loaded: LoadedAppDeps,
): Promise<RepoSummary[]> {
  if (connection.provider === "github") {
    const github = loaded.git.github;
    if (!github) throw notConfigured("github");
    const token = await githubInstallationToken(connection, loaded, {
      readOnly: true,
    });
    return github.listRepos(token);
  }
  const gitlab = loaded.git.gitlab;
  if (!gitlab) throw notConfigured("gitlab");
  const token = await gitlabAccessToken(db, connection.id, loaded);
  return gitlab.listProjects(token);
}

export async function resolveRepo(
  db: DbOrTx,
  connection: GitConnectionRow,
  fullName: string,
  loaded: LoadedAppDeps,
): Promise<RepoSummary> {
  try {
    if (connection.provider === "github") {
      const github = loaded.git.github;
      if (!github) throw notConfigured("github");
      const token = await githubInstallationToken(connection, loaded, {
        readOnly: true,
      });
      return await github.getRepo(token, fullName);
    }
    const gitlab = loaded.git.gitlab;
    if (!gitlab) throw notConfigured("gitlab");
    const token = await gitlabAccessToken(db, connection.id, loaded);
    return await gitlab.getProject(token, fullName);
  } catch (error) {
    if (error instanceof TRPCError) throw error;
    throw new TRPCError({
      code: "NOT_FOUND",
      message: `Soroi Deploy cannot see the repository "${fullName}" through this connection.`,
      cause: error,
    });
  }
}

export async function listBranches(
  db: DbOrTx,
  connection: GitConnectionRow,
  repo: RepoSummary,
  loaded: LoadedAppDeps,
) {
  if (connection.provider === "github") {
    const github = loaded.git.github;
    if (!github) throw notConfigured("github");
    const token = await githubInstallationToken(connection, loaded, {
      readOnly: true,
    });
    return github.listBranches(token, repo.fullName);
  }
  const gitlab = loaded.git.gitlab;
  if (!gitlab) throw notConfigured("gitlab");
  const token = await gitlabAccessToken(db, connection.id, loaded);
  return gitlab.listBranches(token, repo.id);
}

interface AppRepo {
  gitConnectionId: string | null;
  repoId: string | null;
  repoFullName: string | null;
  workspaceId: string;
}

async function connectionOf(db: DbOrTx, app: AppRepo) {
  if (!app.gitConnectionId || !app.repoId || !app.repoFullName) {
    throw new TRPCError({
      code: "PRECONDITION_FAILED",
      message: "This app has no repository. Connect one in its settings.",
    });
  }
  const connection = await getConnection(
    db,
    app.workspaceId,
    app.gitConnectionId,
  );
  if (!connection) {
    throw new TRPCError({
      code: "PRECONDITION_FAILED",
      message:
        "The app's git connection was removed. Connect the repository again.",
    });
  }
  return {
    connection,
    repoId: app.repoId,
    repoFullName: app.repoFullName,
  };
}

// ref is a branch name or a full commit SHA.
export async function getCommit(
  db: DbOrTx,
  app: AppRepo,
  ref: string,
  loaded: LoadedAppDeps,
) {
  const { connection, repoId, repoFullName } = await connectionOf(db, app);
  try {
    if (connection.provider === "github") {
      const github = loaded.git.github;
      if (!github) throw notConfigured("github");
      const token = await githubInstallationToken(connection, loaded, {
        repositoryIds: [Number(repoId)],
        readOnly: true,
      });
      return await github.getCommit(token, repoFullName, ref);
    }
    const gitlab = loaded.git.gitlab;
    if (!gitlab) throw notConfigured("gitlab");
    const token = await gitlabAccessToken(db, connection.id, loaded);
    return await gitlab.getCommit(token, repoId, ref);
  } catch (error) {
    if (error instanceof TRPCError) throw error;
    throw new TRPCError({
      code: "NOT_FOUND",
      message: `Soroi Deploy cannot find ${ref} in ${repoFullName}.`,
      cause: error,
    });
  }
}

// A fresh read-only token for one clone. The caller puts it into the command and forgets it.
export async function mintCloneToken(
  db: DbOrTx,
  app: AppRepo,
  loaded: LoadedAppDeps,
) {
  const { connection, repoId } = await connectionOf(db, app);
  if (connection.provider === "github") {
    return githubInstallationToken(connection, loaded, {
      repositoryIds: [Number(repoId)],
      readOnly: true,
    });
  }
  return gitlabAccessToken(db, connection.id, loaded);
}

// The installation token may only write Actions secrets of this one repository. GitHub refuses
// it while the GitHub App lacks the "Secrets" permission.
export async function saveGithubActionsSecret(
  connection: GitConnectionRow,
  repo: RepoSummary,
  secret: { name: string; value: string },
  loaded: LoadedAppDeps,
) {
  const github = loaded.git.github;
  if (connection.provider !== "github" || !github) {
    throw notConfigured("github");
  }
  try {
    const minted = await github.createInstallationToken(connection.externalId, {
      repositoryIds: [Number(repo.id)],
      secretsWrite: true,
    });
    await github.setActionsSecret(minted.token, {
      fullName: repo.fullName,
      name: secret.name,
      value: secret.value,
    });
  } catch (error) {
    throw new TRPCError({
      code: "PRECONDITION_FAILED",
      message: `Soroi Deploy could not save the secret ${secret.name} in ${repo.fullName}. Its GitHub App needs the "Secrets: Read and write" permission, accepted on the installation. The app's deploy token did not change.`,
      cause: error,
    });
  }
}

const GITHUB_STATES: Partial<Record<DeploymentStatus, CommitState>> = {
  queued: "pending",
  building: "pending",
  releasing: "pending",
  live: "success",
  failed: "failure",
  cancelled: "error",
};

const GITLAB_STATES: Partial<Record<DeploymentStatus, GitlabCommitState>> = {
  queued: "pending",
  building: "running",
  releasing: "running",
  live: "success",
  failed: "failed",
  cancelled: "canceled",
};

const DESCRIPTIONS: Partial<Record<DeploymentStatus, string>> = {
  queued: "Waiting to deploy",
  building: "Building",
  releasing: "Releasing",
  live: "Live",
  failed: "Deploy failed",
  cancelled: "Cancelled: a newer push replaced it",
};

// Posts the deployment status to the commit. Best effort: a failure is logged, never thrown.
export async function reportCommitStatus(
  db: DbOrTx,
  input: {
    app: AppRepo & { id: string; gitProvider: GitProvider | null };
    deployment: {
      id: string;
      commitSha: string | null;
      status: DeploymentStatus;
    };
  },
  loaded: LoadedAppDeps,
) {
  const { app, deployment } = input;
  if (!deployment.commitSha || !app.gitProvider) return;
  const description = DESCRIPTIONS[deployment.status];
  if (!description) return;
  const targetUrl = `${loaded.baseUrl}/apps/${app.id}?deployment=${deployment.id}`;
  try {
    const { connection, repoId, repoFullName } = await connectionOf(db, app);
    if (connection.provider === "github") {
      const state = GITHUB_STATES[deployment.status];
      const github = loaded.git.github;
      if (!state || !github) return;
      const token = await githubInstallationToken(connection, loaded, {
        repositoryIds: [Number(repoId)],
      });
      await github.createCommitStatus(token, {
        fullName: repoFullName,
        sha: deployment.commitSha,
        state,
        description,
        targetUrl,
        context: COMMIT_STATUS_CONTEXT,
      });
      return;
    }
    const state = GITLAB_STATES[deployment.status];
    const gitlab = loaded.git.gitlab;
    if (!state || !gitlab) return;
    const token = await gitlabAccessToken(db, connection.id, loaded);
    await gitlab.setCommitStatus(token, {
      projectId: repoId,
      sha: deployment.commitSha,
      state,
      description,
      targetUrl,
      name: COMMIT_STATUS_CONTEXT,
    });
  } catch (error) {
    console.error(
      `Soroi Deploy could not post the commit status of deployment ${deployment.id}.`,
      error instanceof Error ? error.message : "unknown error",
    );
  }
}
