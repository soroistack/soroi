import type { ServerDetailData } from "~/features/servers/server-outputs";
import { Link } from "@tanstack/react-router";
import { Rich } from "~/features/i18n/components/Rich";
import { useT } from "~/features/i18n/use-t";
import { sshLogin } from "~/features/servers/ssh-login";
import { Card } from "~/ui/Card";
import { CommandSnippet } from "~/ui/CommandSnippet";

export function ServerSshCard({ server }: { server: ServerDetailData }) {
  const t = useT();
  const address = server.addresses[0]?.address ?? null;

  return (
    <Card
      title={t("servers.serverSshCard.ssh")}
      description={
        <Rich
          id="servers.serverSshCard.logInAsRoot"
          tags={{
            link: (children) => (
              <Link to="/ssh-keys" className="text-fg hover:text-ion underline">
                {children}
              </Link>
            ),
          }}
        />
      }
    >
      {address ? (
        <CommandSnippet
          label={t("servers.serverSshCard.logInToThe")}
          code={sshLogin(address)}
        />
      ) : (
        <p className="text-fg-muted text-sm">
          {t("servers.serverSshCard.noPublicIp")}
        </p>
      )}
    </Card>
  );
}
