import type { Pack, PackItem } from "~/features/emojis/components/read-pack";
import { useState } from "react";
import { Button } from "@soroi/ui";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { PackRow } from "~/features/emojis/components/PackRow";
import { uploadEmoji } from "~/features/emojis/components/upload-emoji";
import { useEmojis } from "~/features/emojis/components/use-emojis";
import { cleanName, nameProblems } from "~/features/emojis/emoji-name";
import { useTRPC } from "~/platform/trpc-client";

const SKIPPED_SHOWN = 50;

const count = (amount: number) =>
  `${amount} ${amount === 1 ? "emoji" : "emojis"}`;

export function PackReview({
  pack,
  onClose,
}: {
  pack: Pack;
  onClose: () => void;
}) {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const { emojis } = useEmojis();
  const problemsOf = (list: PackItem[]) =>
    nameProblems(
      list.map((item) => item.name),
      new Set(emojis.map((item) => item.name)),
    );
  const [items, setItems] = useState(() => {
    const problems = problemsOf(pack.items);
    return [
      ...pack.items.filter((_, i) => problems[i]),
      ...pack.items.filter((_, i) => !problems[i]),
    ];
  });
  const [progress, setProgress] = useState<string | null>(null);
  const problems = problemsOf(items);
  const ready = items.filter((_, i) => !problems[i]);
  const toFix = items.length - ready.length;

  function change(id: string, next: Partial<PackItem>) {
    setItems((current) =>
      current.map((item) => (item.id === id ? { ...item, ...next } : item)),
    );
  }

  function drop(item: PackItem) {
    URL.revokeObjectURL(item.preview);
    setItems((current) => current.filter((other) => other.id !== item.id));
  }

  function close() {
    for (const item of items) URL.revokeObjectURL(item.preview);
    onClose();
  }

  async function addAll() {
    let added = 0;
    for (const [i, item] of ready.entries()) {
      setProgress(`Adding ${i + 1} of ${ready.length}`);
      try {
        await uploadEmoji(cleanName(item.name), item.image);
        added++;
        drop(item);
      } catch (error) {
        change(item.id, {
          error: error instanceof Error ? error.message : "It did not upload.",
        });
      }
    }
    await queryClient.invalidateQueries(trpc.emojis.list.pathFilter());
    setProgress(null);
    if (added) toast.success(`Added ${count(added)}.`);
    if (added === items.length) onClose();
  }

  return (
    <form
      className="bg-surface/70 rounded-panel flex flex-col gap-4 p-4"
      onSubmit={(event) => {
        event.preventDefault();
        if (ready.length && !progress) void addAll();
      }}
    >
      <div className="flex flex-col gap-1 px-1">
        <h2 className="font-medium">
          {items.length ? `Check ${count(items.length)}` : "Nothing to add"}
        </h2>
        {items.length ? (
          <p className="text-fg-muted text-sm">
            The names come from the file names. Add only images you have the
            right to use.
          </p>
        ) : null}
      </div>
      {items.length ? (
        <ul className="flex max-h-96 flex-col gap-1 overflow-y-auto">
          {items.map((item, i) => (
            <PackRow
              key={item.id}
              item={item}
              problem={progress ? item.error : (problems[i] ?? item.error)}
              disabled={progress !== null}
              onName={(name) => change(item.id, { name, error: null })}
              onRemove={() => drop(item)}
            />
          ))}
        </ul>
      ) : null}
      {pack.skipped.length ? (
        <div className="text-caption flex flex-col gap-1 px-1">
          <p className="font-medium">
            Left out {pack.skipped.length}{" "}
            {pack.skipped.length === 1 ? "file" : "files"}
          </p>
          <ul className="text-fg-muted flex max-h-32 flex-col gap-0.5 overflow-y-auto">
            {pack.skipped.slice(0, SKIPPED_SHOWN).map((item, i) => (
              <li key={i} className="break-all">
                {item.file}: {item.reason}
              </li>
            ))}
            {pack.skipped.length > SKIPPED_SHOWN ? (
              <li>and {pack.skipped.length - SKIPPED_SHOWN} more</li>
            ) : null}
          </ul>
        </div>
      ) : null}
      <div className="flex flex-wrap items-center gap-2">
        {items.length ? (
          <Button
            type="submit"
            variant="primary"
            disabled={!ready.length}
            loading={progress !== null}
          >
            {progress ?? `Add ${count(ready.length)}`}
          </Button>
        ) : null}
        <Button variant="ghost" disabled={progress !== null} onClick={close}>
          {items.length ? "Cancel" : "Close"}
        </Button>
        {toFix && !progress ? (
          <p className="text-fg-muted text-caption">
            {toFix === 1 ? "1 name needs" : `${toFix} names need`} a fix first.
          </p>
        ) : null}
      </div>
    </form>
  );
}
