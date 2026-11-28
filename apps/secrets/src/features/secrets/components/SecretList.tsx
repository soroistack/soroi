import { useState } from "react";
import { useSuspenseQuery } from "@tanstack/react-query";
import { KeyRound, Plus } from "lucide-react";
import { ExportMenu } from "~/features/secrets/components/ExportMenu";
import { SecretForm } from "~/features/secrets/components/SecretForm";
import { SecretRow } from "~/features/secrets/components/SecretRow";
import { SharesList } from "~/features/shares/components/SharesList";
import { useTRPC } from "~/platform/trpc-client";
import { Button } from "~/ui/Button";

export function SecretList({ projectId }: { projectId: string }) {
  const trpc = useTRPC();
  const { data } = useSuspenseQuery(
    trpc.secrets.list.queryOptions({ projectId }),
  );
  const [adding, setAdding] = useState(false);

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-fg-muted text-sm">
          {data.canEdit
            ? "You can read and change these secrets."
            : "You can read these secrets."}{" "}
          Every reveal and copy is logged.
        </p>
        <div className="flex gap-2">
          {data.secrets.length > 0 ? (
            <ExportMenu projectId={projectId} />
          ) : null}
          {data.canEdit ? (
            <Button variant="primary" onClick={() => setAdding(true)}>
              <Plus />
              Add secret
            </Button>
          ) : null}
        </div>
      </div>
      {data.secrets.length === 0 ? (
        <div className="rounded-panel border-line text-fg-muted flex flex-col items-center gap-3 border border-dashed px-6 py-16 text-center">
          <KeyRound className="text-fg-subtle size-8" />
          <p>No secrets yet. Add logins, API keys, env files and notes.</p>
        </div>
      ) : (
        <ul className="rounded-panel border-line bg-surface shadow-highlight flex flex-col border px-3 py-1">
          {data.secrets.map((secret) => (
            <SecretRow
              key={secret.id}
              projectId={projectId}
              secret={secret}
              canEdit={data.canEdit}
              now={data.now}
            />
          ))}
        </ul>
      )}
      <SharesList projectId={projectId} />
      {adding ? (
        <SecretForm projectId={projectId} onClose={() => setAdding(false)} />
      ) : null}
    </div>
  );
}
