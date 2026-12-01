import type { HostContext } from "./host-context";
import { runChecked } from "../run-process";

// The agent binary doubles as git's askpass program. git runs it with a prompt as the only argument,
// and the token reaches it through the environment. The token is never in argv, a file or .git/config.
export const ASKPASS_ENV = "DOKKR_GIT_ASKPASS";

export function askpassAnswer(
  prompt: string,
  env: Record<string, string | undefined>,
) {
  if (env[ASKPASS_ENV] !== "1") return null;
  if (prompt.startsWith("Username")) return env.DOKKR_GIT_USERNAME ?? "";
  if (prompt.startsWith("Password")) return env.DOKKR_GIT_TOKEN ?? "";
  return "";
}

// Only plain HTTPS URLs: no credentials, and no ext:: or file:// transports that run or read local things.
export function cloneUrl(repoUrl: string) {
  const url = new URL(repoUrl);
  if (url.protocol !== "https:")
    throw new Error("The repository URL must use HTTPS.");
  if (url.username || url.password) {
    throw new Error("The repository URL must not contain credentials.");
  }
  url.hash = "";
  url.search = "";
  return url.toString();
}

// GitHub App installation tokens use x-access-token; GitLab OAuth tokens use oauth2.
function tokenUser(url: string) {
  return new URL(url).hostname.includes("gitlab") ? "oauth2" : "x-access-token";
}

export async function cloneAtCommit(
  ctx: Pick<HostContext, "run" | "files" | "askpassPath">,
  input: {
    repoUrl: string;
    commitSha: string;
    token: string;
    dir: string;
    onLine: (line: string) => void;
  },
) {
  const url = cloneUrl(input.repoUrl);
  const env = {
    GIT_ASKPASS: ctx.askpassPath,
    [ASKPASS_ENV]: "1",
    DOKKR_GIT_USERNAME: tokenUser(url),
    DOKKR_GIT_TOKEN: input.token,
    GIT_TERMINAL_PROMPT: "0",
    GIT_CONFIG_NOSYSTEM: "1",
    GIT_CONFIG_GLOBAL: "/dev/null",
    GIT_ALLOW_PROTOCOL: "https",
    GIT_LFS_SKIP_SMUDGE: "1",
  };
  const git = (args: string[], timeoutMs = 60_000) =>
    runChecked(ctx.run, "git", args, {
      env,
      timeoutMs,
      onLine: input.onLine,
      redact: [input.token],
    });
  await git(["init", "--quiet", input.dir]);
  await git(["-C", input.dir, "remote", "add", "origin", url]);
  await git(
    [
      "-C",
      input.dir,
      "-c",
      "credential.helper=",
      "fetch",
      "--depth",
      "1",
      "--no-tags",
      "origin",
      input.commitSha,
    ],
    10 * 60_000,
  );
  await git(["-C", input.dir, "checkout", "--quiet", "--detach", "FETCH_HEAD"]);
  await assertNoEscapingSymlinks(ctx, input.dir);
  // The build context needs no history, and a Dockerfile COPY . . must not copy .git.
  await ctx.files.remove(`${input.dir}/.git`);
}

// The build reads the checkout as root. A symlink that leads out of it would put host files,
// e.g. other apps' data or the agent token, into the image. Broken links are harmless.
export async function assertNoEscapingSymlinks(
  ctx: Pick<HostContext, "files">,
  dir: string,
) {
  const root = await ctx.files.realPath(dir);
  if (root === null) throw new Error("The checkout is missing.");
  for (const link of await ctx.files.symlinks(dir)) {
    const target = await ctx.files.realPath(link);
    if (target !== null && target !== root && !target.startsWith(`${root}/`)) {
      throw new Error(
        `The symlink "${link.slice(dir.length + 1, dir.length + 121)}" leaves the repository.`,
      );
    }
  }
}
