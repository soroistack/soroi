import type { AppDetailData } from "~/features/apps/components/app-detail-types";
import { Link } from "@tanstack/react-router";
import { containerSsh } from "~/features/apps/container-shell";
import { Rich } from "~/features/i18n/components/Rich";
import { useT } from "~/features/i18n/use-t";
import { sshLogin } from "~/features/servers/ssh-login";
import { Card } from "~/ui/Card";
import { CommandSnippet } from "~/ui/CommandSnippet";

export function SshTab({ app }: { app: AppDetailData }) {
  const t = useT();
  const serverIp = app.server?.ipv4 ?? null;
  const live = app.currentDeployment;

  return (
    <Card
      title={t("apps.sshTab.ssh")}
      description={
        <Rich
          id="apps.sshTab.logInAsRoot"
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
      <div className="flex flex-col gap-3">
        {live ? (
          <CommandSnippet
            label={t("apps.sshTab.sshIntoTheApp")}
            code={containerSsh({
              serverIp,
              slug: app.slug,
              deploymentId: live.id,
            })}
          />
        ) : (
          <p className="text-fg-muted text-sm">
            {t("apps.sshTab.theAppHasNo")}
          </p>
        )}
        <CommandSnippet
          label={t("apps.sshTab.sshIntoTheServer")}
          code={sshLogin(serverIp)}
        />
        {live ? (
          <p className="text-fg-muted text-sm">
            {t("apps.sshTab.eachDeployStartsA")}
            {app.settings.dataPath
              ? t("apps.sshTab.onlyFilesIn", { path: app.settings.dataPath })
              : t("apps.sshTab.filesYouChangeIn")}
          </p>
        ) : null}
      </div>
    </Card>
  );
}
