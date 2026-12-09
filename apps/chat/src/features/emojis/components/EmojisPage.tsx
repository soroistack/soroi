import type { PackResult } from "~/features/emojis/components/import-pack";
import { useState } from "react";
import { ConfirmButton, PageHeader } from "@soroi/ui";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { AddEmojiForm } from "~/features/emojis/components/AddEmojiForm";
import { ImportPackButton } from "~/features/emojis/components/ImportPackButton";
import { useEmojis } from "~/features/emojis/components/use-emojis";
import { emojiUrl } from "~/features/emojis/emoji-name";
import { useMembers } from "~/features/members/components/use-members";
import { useSession } from "~/features/session/components/use-session";
import { useTRPC } from "~/platform/trpc-client";

export function EmojisPage() {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const session = useSession();
  const { nameOf } = useMembers();
  const { emojis } = useEmojis();
  const [result, setResult] = useState<PackResult | null>(null);
  const remove = useMutation(
    trpc.emojis.delete.mutationOptions({
      onSuccess: () =>
        queryClient.invalidateQueries(trpc.emojis.list.pathFilter()),
      onError: (error) => toast.error(error.message),
    }),
  );

  return (
    <div className="flex-1 overflow-y-auto">
      <div className="mx-auto flex w-full max-w-3xl flex-col gap-6 px-4 py-8 sm:px-6">
        <PageHeader
          title="Emojis"
          description="The workspace's own emojis. Type them as :name: in messages, or react with them."
          actions={<ImportPackButton onDone={setResult} />}
        />
        <AddEmojiForm />
        {result ? (
          <div className="bg-surface/70 rounded-panel flex flex-col gap-2 px-5 py-4 text-sm">
            <p className="font-medium">
              Added {result.added.length}{" "}
              {result.added.length === 1 ? "emoji" : "emojis"}
              {result.skipped.length
                ? `, skipped ${result.skipped.length}.`
                : "."}
            </p>
            {result.skipped.length ? (
              <ul className="text-fg-muted text-caption flex max-h-48 flex-col gap-0.5 overflow-y-auto">
                {result.skipped.map((item) => (
                  <li key={item.file}>
                    {item.file}: {item.reason}
                  </li>
                ))}
              </ul>
            ) : null}
          </div>
        ) : null}
        {emojis.length === 0 ? (
          <p className="text-fg-muted bg-surface/70 rounded-panel px-5 py-6 text-sm">
            No emojis yet. Add one above, or import a zip of PNG, GIF or WebP
            images. Each file name becomes the :name:.
          </p>
        ) : (
          <ul className="flex flex-col">
            {emojis.map((item) => (
              <li
                key={item.id}
                className="hover:bg-surface/60 rounded-control flex items-center gap-3 px-3 py-2"
              >
                <img
                  src={emojiUrl(item)}
                  alt=""
                  loading="lazy"
                  className="size-8 object-contain"
                />
                <span className="min-w-0 flex-1 truncate font-mono text-sm">
                  :{item.name}:
                </span>
                <span className="text-fg-subtle text-caption hidden sm:block">
                  {nameOf(item.creatorId)}
                </span>
                {item.creatorId === session.user.id || session.isAdmin ? (
                  <ConfirmButton
                    size="sm"
                    variant="ghost"
                    confirmLabel="Delete"
                    onConfirm={() => remove.mutate({ id: item.id })}
                  >
                    Delete
                  </ConfirmButton>
                ) : null}
              </li>
            ))}
          </ul>
        )}
        <p className="text-fg-subtle text-caption px-3">
          Standard emojis are{" "}
          <a
            href="https://github.com/googlefonts/noto-emoji"
            target="_blank"
            rel="noopener noreferrer"
            className="underline decoration-current/30 underline-offset-2 hover:decoration-current"
          >
            Noto Emoji
          </a>{" "}
          by Google: images under Apache 2.0, animations under{" "}
          <a
            href="https://creativecommons.org/licenses/by/4.0/"
            target="_blank"
            rel="noopener noreferrer"
            className="underline decoration-current/30 underline-offset-2 hover:decoration-current"
          >
            CC BY 4.0
          </a>
          , made smaller.
        </p>
      </div>
    </div>
  );
}
