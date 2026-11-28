import { containerName } from "~/features/apps/engine/host-runtime";
import { sshTarget } from "~/features/servers/ssh-login";

// Each deploy starts a new container, so the command names the live deployment's container.
export function containerSsh(input: {
  serverIp: string | null;
  slug: string;
  deploymentId: string;
}) {
  const container = containerName(input.slug, input.deploymentId);
  return `ssh -t ${sshTarget(input.serverIp)} docker exec -it ${container} sh`;
}
