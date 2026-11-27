import type { DeploySource } from "~/features/apps/host-protocol";

import type { HostContext } from "./host-context";
import { runChecked } from "../run-process";

type ImageSource = Extract<DeploySource, { kind: "image" }>;

// The registry host of an image reference. Docker Hub images have none.
export function registryOf(image: string) {
  const [first, ...rest] = image.split("/");
  if (
    first &&
    rest.length > 0 &&
    (first.includes(".") || first.includes(":") || first === "localhost")
  ) {
    return first;
  }
  return "docker.io";
}

// Pulls a pushed image and tags it as dokkr/<slug>:<deploymentId>, like a build. Returns the
// repo digest. Registry credentials go to a throwaway DOCKER_CONFIG through stdin, so they are
// never in argv and never stay on disk.
export async function pullImage(
  ctx: Pick<HostContext, "run" | "files" | "makeTempDir">,
  input: { source: ImageSource; tag: string; onLine: (line: string) => void },
) {
  const { source } = input;
  if (source.image.startsWith("-")) throw new Error("Invalid image reference.");
  const configDir = await ctx.makeTempDir();
  const env = { DOCKER_CONFIG: configDir };
  const redact = source.registryPassword ? [source.registryPassword] : [];
  try {
    if (source.registryUser && source.registryPassword) {
      input.onLine(`Logging in to ${registryOf(source.image)}`);
      await runChecked(
        ctx.run,
        "docker",
        [
          "login",
          "--username",
          source.registryUser,
          "--password-stdin",
          registryOf(source.image),
        ],
        { env, input: source.registryPassword, redact, timeoutMs: 60_000 },
      );
    }
    input.onLine(`Pulling ${source.image}`);
    await runChecked(ctx.run, "docker", ["pull", source.image], {
      env,
      redact,
      timeoutMs: 15 * 60_000,
      onLine: input.onLine,
    });
  } finally {
    await ctx.files.remove(configDir);
  }
  await runChecked(ctx.run, "docker", ["tag", source.image, input.tag]);
  const digests = await ctx.run("docker", [
    "image",
    "inspect",
    "--format",
    "{{json .RepoDigests}}",
    input.tag,
  ]);
  // Only the dokkr/ tag stays, so pruning frees the image later.
  if (source.image !== input.tag) {
    await ctx.run("docker", ["image", "rm", source.image]);
  }
  try {
    const list = JSON.parse(digests.stdout) as string[] | null;
    return list?.[0]?.split("@")[1] ?? null;
  } catch {
    return null;
  }
}
