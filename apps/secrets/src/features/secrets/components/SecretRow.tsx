import type { SecretFormValues } from "~/features/secrets/components/SecretForm";
import type { SecretKind } from "~/features/secrets/secret-kinds";
import { useRef, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import {
  Copy,
  Download,
  Eye,
  EyeOff,
  Link2,
  Pencil,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";
import { KindIcon } from "~/features/secrets/components/KindIcon";
import { SecretForm } from "~/features/secrets/components/SecretForm";
import { KINDS, primaryField } from "~/features/secrets/secret-kinds";
import { ShareDialog } from "~/features/shares/components/ShareDialog";
import { trpcClient, useTRPC } from "~/platform/trpc-client";
import { cn } from "~/ui/class-names";
import { ConfirmButton } from "~/ui/ConfirmButton";
import { copyLater } from "~/ui/copy-later";
import { CopyButton } from "~/ui/CopyButton";
import { downloadText } from "~/ui/download-text";
import { formatRelative } from "~/ui/format-relative";

const HIDE_AFTER_MS = 30_000;

const ICON_BUTTON =
  "rounded-chip text-fg-subtle hover:bg-raised hover:text-fg grid size-8 shrink-0 cursor-pointer place-items-center transition-colors disabled:opacity-50";

export function SecretRow({
  projectId,
  secret,
  canEdit,
  now,
}: {
  projectId: string;
  secret: {
    id: string;
    kind: SecretKind;
    name: string;
    url: string | null;
    username: string | null;
    updatedAt: Date;
  };
  canEdit: boolean;
  now: Date;
}) {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const [revealed, setRevealed] = useState<SecretFormValues | null>(null);
  const [editing, setEditing] = useState<SecretFormValues | null>(null);
  const [sharing, setSharing] = useState(false);
  const hideTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const reveal = useMutation(trpc.secrets.reveal.mutationOptions());
  const remove = useMutation(
    trpc.secrets.delete.mutationOptions({
      onSuccess: async () => {
        toast.success(`Deleted ${secret.name}`);
        await queryClient.invalidateQueries();
      },
      onError: (error) => toast.error(error.message),
    }),
  );
  const kind = KINDS[secret.kind];

  async function show() {
    const result = await reveal.mutateAsync({
      projectId,
      secretId: secret.id,
      purpose: "reveal",
    });
    setRevealed(result);
    clearTimeout(hideTimer.current);
    hideTimer.current = setTimeout(() => setRevealed(null), HIDE_AFTER_MS);
  }

  function copyPrimary() {
    const value = trpcClient.secrets.reveal
      .mutate({ projectId, secretId: secret.id, purpose: "copy" })
      .then((result) => result.fields[primaryField(result.kind)] ?? "");
    copyLater(value).then(
      () =>
        toast.success(
          `Copied ${kind.hidden[0]!.label.toLowerCase()} of ${secret.name}`,
        ),
      () => toast.error("Could not copy."),
    );
  }

  async function edit() {
    const result =
      revealed ??
      (await reveal.mutateAsync({
        projectId,
        secretId: secret.id,
        purpose: "reveal",
      }));
    setEditing(result);
  }

  const host = secret.url
    ? secret.url.replace(/^https?:\/\//, "").replace(/\/.*$/, "")
    : null;

  return (
    <li
      id={`secret-${secret.id}`}
      className="border-line target:bg-accent/8 target:ring-accent/40 target:rounded-control flex scroll-mt-24 flex-col gap-3 border-b px-2 py-3 last:border-b-0 target:ring-1"
    >
      <div className="flex flex-wrap items-center gap-3">
        <KindIcon kind={secret.kind} />
        <div className="flex min-w-0 flex-1 basis-48 flex-col">
          <span className="truncate font-medium">{secret.name}</span>
          <span className="text-fg-subtle text-caption flex min-w-0 gap-1.5">
            {secret.username ? (
              <button
                type="button"
                onClick={() =>
                  void navigator.clipboard
                    .writeText(secret.username!)
                    .then(() => toast.success("Copied username"))
                }
                className="hover:text-fg cursor-pointer truncate"
                title="Copy username"
              >
                {secret.username}
              </button>
            ) : null}
            {secret.username && host ? <span aria-hidden>·</span> : null}
            {host ? (
              <a
                href={secret.url!}
                target="_blank"
                rel="noreferrer noopener"
                className="hover:text-fg truncate"
              >
                {host}
              </a>
            ) : null}
            {!secret.username && !host ? (
              <span>
                {kind.label}, changed {formatRelative(secret.updatedAt, now)}
              </span>
            ) : null}
          </span>
        </div>
        <span
          className="text-fg-subtle hidden font-mono text-sm tracking-widest sm:inline"
          aria-hidden
        >
          {revealed ? "" : "••••••••••"}
        </span>
        <div className="ml-auto flex items-center gap-0.5">
          <button
            type="button"
            className={ICON_BUTTON}
            onClick={() => (revealed ? setRevealed(null) : void show())}
            disabled={reveal.isPending}
            aria-label={revealed ? "Hide" : "Reveal"}
            title={revealed ? "Hide" : "Reveal (logged)"}
          >
            {revealed ? (
              <EyeOff className="size-4" />
            ) : (
              <Eye className="size-4" />
            )}
          </button>
          <button
            type="button"
            className={ICON_BUTTON}
            onClick={copyPrimary}
            aria-label="Copy"
            title="Copy (logged)"
          >
            <Copy className="size-4" />
          </button>
          <button
            type="button"
            className={ICON_BUTTON}
            onClick={() => setSharing(true)}
            aria-label="Share a link"
            title="Share a link"
          >
            <Link2 className="size-4" />
          </button>
          {canEdit ? (
            <>
              <button
                type="button"
                className={ICON_BUTTON}
                onClick={() => void edit()}
                aria-label="Edit"
                title="Edit"
              >
                <Pencil className="size-4" />
              </button>
              <ConfirmButton
                variant="ghost"
                size="icon"
                aria-label="Delete"
                title="Delete"
                loading={remove.isPending}
                confirmLabel={<Trash2 />}
                onConfirm={() =>
                  remove.mutate({ projectId, secretId: secret.id })
                }
              >
                <Trash2 />
              </ConfirmButton>
            </>
          ) : null}
        </div>
      </div>
      {revealed ? (
        <dl className="bg-raised/50 rounded-control border-line ml-11 flex flex-col gap-2 border p-3">
          {kind.hidden.map((field) =>
            revealed.fields[field.key] ? (
              <div key={field.key} className="flex items-start gap-3">
                <dt className="text-fg-subtle text-caption w-20 shrink-0 pt-0.5">
                  {field.label}
                </dt>
                <dd
                  className={cn(
                    "min-w-0 flex-1 text-sm break-all",
                    field.mono && "font-mono",
                    field.multiline && "whitespace-pre-wrap",
                  )}
                >
                  {revealed.fields[field.key]}
                </dd>
                <CopyButton
                  value={revealed.fields[field.key]!}
                  label={field.label.toLowerCase()}
                />
                {secret.kind === "env" ? (
                  <button
                    type="button"
                    className={ICON_BUTTON}
                    aria-label="Download .env"
                    title="Download .env"
                    onClick={() =>
                      downloadText(".env", revealed.fields[field.key]!)
                    }
                  >
                    <Download className="size-4" />
                  </button>
                ) : null}
              </div>
            ) : null,
          )}
          <p className="text-fg-subtle text-2xs">Hides again in 30 seconds.</p>
        </dl>
      ) : null}
      {editing ? (
        <SecretForm
          projectId={projectId}
          initial={editing}
          onClose={() => setEditing(null)}
        />
      ) : null}
      {sharing ? (
        <ShareDialog
          projectId={projectId}
          secretId={secret.id}
          secretName={secret.name}
          onClose={() => setSharing(false)}
        />
      ) : null}
    </li>
  );
}
