import type { ServerDetailData } from "~/features/servers/server-outputs";
import { Link } from "@tanstack/react-router";
import { sshLogin } from "~/features/servers/ssh-login";
import { Card } from "~/ui/Card";
import { CommandSnippet } from "~/ui/CommandSnippet";

export function ServerSshCard({ server }: { server: ServerDetailData }) {
  const address = server.addresses[0]?.address ?? null;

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
      {address ? (
        <CommandSnippet label="Log in to the server" code={sshLogin(address)} />
      ) : (
        <p className="text-fg-muted text-sm">No public IP.</p>
      )}
    </Card>
  );
}
