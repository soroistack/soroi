import { resolve, sep } from "node:path";
import { z } from "zod/v4";
import { userById } from "~/features/accounts/server/service";
import { providerName } from "~/features/integrations/integrations";
import { actingAccount, goneMessage } from "~/features/linked/server/accounts";
import { pushArgs, pushReport } from "~/features/linked/server/forward-args";
import { lockRepo } from "~/features/linked/server/lock";
import { openRemote } from "~/features/mirrors/server/remote";
import { repoById } from "~/features/repos/server/service";
import { git } from "~/platform/git";

export const forwardInput = z.object({
  repoId: z.number().int(),
  userId: z.string().nullable().optional(),
  // gitd's id for this push. The release after the push names it, so it frees only this push's lock.
  pushId: z.string().min(8),
  updates: z.array(
    z.object({ ref: z.string(), before: z.string(), after: z.string() }),
  ),
  // The quarantine of the pushed objects, from receive-pack's hook environment.
  objectDirectory: z.string(),
  alternateObjectDirectories: z.string().default(""),
});

const held = new Map<
  number,
  { pushId: string; release: () => void; timer: ReturnType<typeof setTimeout> }
>();

// A push keeps its lock until gitd reports it, or a minute at most, so a lost report cannot block fetches.
function hold(repoId: number, pushId: string, release: () => void) {
  const timer = setTimeout(() => releasePush(repoId, pushId), 60_000);
  timer.unref();
  held.set(repoId, { pushId, release, timer });
}

export function releasePush(repoId: number, pushId: string | undefined) {
  const h = held.get(repoId);
  if (!h || h.pushId !== pushId) return;
  clearTimeout(h.timer);
  held.delete(repoId);
  h.release();
}

async function isAncestor(
  dir: string,
  env: Record<string, string>,
  a: string,
  b: string,
) {
  return (await git(dir, ["merge-base", "--is-ancestor", a, b], { env })).ok;
}

function inside(dir: string, path: string) {
  const full = resolve(path);
  return full === dir || full.startsWith(dir + sep);
}

// Runs from receive-pack's pre-receive hook, through gitd. It pushes the received objects to the original
// before PlainGit updates any ref, all refs at once. The answer's message goes back to the client as
// "remote:" lines; ok false makes the hook decline the whole push.
export async function forwardPush(input: z.infer<typeof forwardInput>) {
  const repo = await repoById(input.repoId);
  if (!repo?.linkProvider)
    return { ok: false, message: "This repository is not linked." };
  const name = providerName(
    repo.linkProvider === "gitlab" ? "gitlab" : "github",
  );
  const dirs = [
    input.objectDirectory,
    ...input.alternateObjectDirectories.split(":").filter(Boolean),
  ];
  if (!dirs.every((d) => inside(repo.dir, d)))
    return {
      ok: false,
      message: "The pushed objects are not in this repository.",
    };
  const pusher = input.userId ? await userById(input.userId) : null;
  const acting = await actingAccount(repo, pusher);
  if (!acting) return { ok: false, message: `${goneMessage(repo)}.` };
  if (input.updates.length === 0) return { ok: true, message: "" };

  const opened = await openRemote(repo.linkUrl, acting.account.token).catch(
    (error: unknown) => {
      console.warn("linked push", repo.id, error);
      return null;
    },
  );
  if (!opened) return { ok: false, message: `Could not reach ${name}.` };

  const release = await lockRepo(repo.id);
  const env = {
    ...opened.env,
    GIT_OBJECT_DIRECTORY: input.objectDirectory,
    GIT_ALTERNATE_OBJECT_DIRECTORIES: input.alternateObjectDirectories,
  };
  let forwarded = false;
  try {
    const specs = await pushArgs(input.updates, (a, b) =>
      isAncestor(repo.dir, env, a, b),
    );
    const res = await git(
      repo.dir,
      [
        "push",
        "--atomic",
        "--porcelain",
        "--no-verify",
        ...specs.filter((s) => s.startsWith("--")),
        "--end-of-options",
        opened.url,
        ...specs.filter((s) => !s.startsWith("--")),
      ],
      { timeoutMs: 10 * 60_000, env },
    );
    const stdout = res.stdout.toString("utf8");
    const report = pushReport(stdout, res.ok ? "" : res.stderr);
    if (!res.ok) {
      console.warn("linked push rejected", repo.id, res.code);
      return {
        ok: false,
        message: [
          `${name} rejected the push:`,
          ...report.map((l) => `  ${l}`),
        ].join("\n"),
      };
    }
    forwarded = true;
    hold(repo.id, input.pushId, release);
    return { ok: true, message: `Pushed to ${name} (${repo.linkPath}).` };
  } finally {
    if (!forwarded) release();
  }
}
