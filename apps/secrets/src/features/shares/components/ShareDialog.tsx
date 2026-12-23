import type { ItemData } from "@soroi/secrets-crypto";
import { useState } from "react";
import { Button, Modal, cn, inputClasses } from "@soroi/ui";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { sealShare } from "~/features/shares/open-share";
import {
  SHARE_HOUR_LABELS,
  SHARE_HOURS,
} from "~/features/shares/share-options";
import { useTRPC } from "~/platform/trpc-client";
import { CopyButton } from "~/ui/CopyButton";

const VIEWS = [1, 3, 5] as const;

export function ShareDialog({
  vaultId,
  itemId,
  data,
  onClose,
}: {
  vaultId: string;
  itemId: string;
  data: ItemData;
  onClose: () => void;
}) {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const [link, setLink] = useState<string | null>(null);
  const create = useMutation(trpc.shares.create.mutationOptions());

  async function submit(hours: (typeof SHARE_HOURS)[number], views: number) {
    const { shareId, key, sealed } = sealShare(data);
    await create.mutateAsync({ shareId, vaultId, itemId, sealed, hours, views });
    setLink(`${window.location.origin}/s/${shareId}#${key}`);
    await queryClient.invalidateQueries(
      trpc.shares.list.queryFilter({ vaultId }),
    );
  }

  return (
    <Modal title={`Share ${data.name}`} onClose={onClose}>
      {link ? (
        <div className="flex flex-col gap-3">
          <div className="bg-raised rounded-control flex items-center gap-2 py-1 pr-1 pl-3">
            <code className="min-w-0 flex-1 truncate font-mono text-sm">
              {link}
            </code>
            <CopyButton value={link} label="link" />
          </div>
          <p className="text-fg-muted text-sm">
            Send it to one person. The key is the part after #. Soroi does not
            keep it, so this is the only time you see the link.
          </p>
          <div className="flex justify-end">
            <Button onClick={onClose}>Done</Button>
          </div>
        </div>
      ) : (
        <form
          className="flex flex-col gap-4"
          onSubmit={(event) => {
            event.preventDefault();
            const form = new FormData(event.currentTarget);
            void submit(
              Number(form.get("hours")) as (typeof SHARE_HOURS)[number],
              Number(form.get("views")),
            ).catch(() => undefined);
          }}
        >
          <p className="text-fg-muted text-sm">
            A link for someone without access, like a contractor. It stops
            working after it expires or after its last view.
          </p>
          <div className="grid grid-cols-2 gap-3">
            <label className="flex flex-col gap-1.5">
              <span className="text-sm font-medium">Expires after</span>
              <select
                name="hours"
                defaultValue={24}
                className={cn(inputClasses, "h-10")}
              >
                {SHARE_HOURS.map((hours) => (
                  <option key={hours} value={hours}>
                    {SHARE_HOUR_LABELS[hours]}
                  </option>
                ))}
              </select>
            </label>
            <label className="flex flex-col gap-1.5">
              <span className="text-sm font-medium">Views</span>
              <select
                name="views"
                defaultValue={1}
                className={cn(inputClasses, "h-10")}
              >
                {VIEWS.map((views) => (
                  <option key={views} value={views}>
                    {views === 1 ? "1 view" : `${views} views`}
                  </option>
                ))}
              </select>
            </label>
          </div>
          {create.error ? (
            <p className="text-danger text-sm">{create.error.message}</p>
          ) : null}
          <div className="flex justify-end gap-2">
            <Button variant="ghost" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" loading={create.isPending}>
              Create link
            </Button>
          </div>
        </form>
      )}
    </Modal>
  );
}
