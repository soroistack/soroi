import type { AppDetailData } from "~/features/apps/components/app-detail-types";
import { Link } from "@tanstack/react-router";
import { containerSsh } from "~/features/apps/container-shell";
import { sshLogin } from "~/features/servers/ssh-login";
import { Card } from "~/ui/Card";
import { CommandSnippet } from "~/ui/CommandSnippet";

export function SshTab({ app }: { app: AppDetailData }) {
  const serverIp = app.server?.ipv4 ?? null;
  const live = app.currentDeployment;

  return (
    <Card
      title="SSH"
      description={
        <>
          Log in as root with one of your{" "}
          <Link to="/ssh-keys" className="text-fg hover:text-ion underline">
            SSH keys
          </Link>
          .
        </>
      }
    >
      <div className="flex flex-col gap-3">
        {live ? (
          <CommandSnippet
            label="SSH into the app's container"
            code={containerSsh({
              serverIp,
              slug: app.slug,
              deploymentId: live.id,
            })}
          />
        ) : (
          <p className="text-fg-muted text-sm">
            The app has no running container yet. Deploy it first.
          </p>
        )}
        <CommandSnippet label="SSH into the server" code={sshLogin(serverIp)} />
        {live ? (
          <p className="text-fg-muted text-sm">
            Each deploy starts a new container with a new name. The command uses
            the live one.{" "}
            {app.settings.dataPath
              ? `Only files in ${app.settings.dataPath} stay after the next deploy.`
              : "Files you change in the container are gone after the next deploy."}
          </p>
        ) : null}
      </div>
    </Card>
  );
}
