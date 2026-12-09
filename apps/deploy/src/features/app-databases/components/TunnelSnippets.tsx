import { useT } from "~/features/i18n/use-t";
import { CommandSnippet } from "~/ui/CommandSnippet";

interface TunnelSnippetsProps {
  snippets: { ssh: string; psql: string; url: string };
}

// Postgres listens only inside the server. An SSH tunnel brings it to localhost:15432.
export function TunnelSnippets({ snippets }: TunnelSnippetsProps) {
  const t = useT();
  return (
    <div className="flex flex-col gap-3">
      <CommandSnippet
        label={t("appDatabases.tunnelSnippets.n1OpenTheTunnel")}
        code={snippets.ssh}
      />
      <CommandSnippet
        label={t("appDatabases.tunnelSnippets.n2ConnectWithPsql")}
        code={snippets.psql}
      />
      <CommandSnippet
        label={t("appDatabases.tunnelSnippets.orConnectDbeeIn")}
        code={snippets.url}
      />
    </div>
  );
}
