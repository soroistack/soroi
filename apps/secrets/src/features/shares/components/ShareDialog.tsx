import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import {
  SHARE_HOUR_LABELS,
  SHARE_HOURS,
} from "~/features/shares/share-options";
import { useTRPC } from "~/platform/trpc-client";
import { Button } from "~/ui/Button";
import { cn } from "~/ui/class-names";
import { CodeBlock } from "~/ui/CodeBlock";
import { inputClasses } from "~/ui/input-classes";
import { Modal } from "~/ui/Modal";

const VIEWS = [1, 3, 5] as const;

export function ShareDialog({
  projectId,
  secretId,
  secretName,
  onClose,
}: {
  projectId: string;
  secretId: string;
  secretName: string;
  onClose: () => void;
}) {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const [link, setLink] = useState<string | null>(null);
  const create = useMutation(
    trpc.shares.create.mutationOptions({
      onSuccess: async ({ id, key }) => {
        setLink(`${window.location.origin}/s/${id}#${key}`);
        await queryClient.invalidateQueries(
          trpc.shares.list.queryFilter({ projectId }),
        );
      },
    }),
  );

  return (
    <Modal title={`Share ${secretName}`} onClose={onClose}>
      {link ? (
        <div className="flex flex-col gap-3">
          <CodeBlock code={link} label="link" />
          <p className="text-fg-muted text-sm">
            Send it to one person. The key is the part after #. Kura does not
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
            create.mutate({
              projectId,
              secretId,
              hours: Number(form.get("hours")) as (typeof SHARE_HOURS)[number],
              views: Number(form.get("views")),
            });
          }}
        >
          <p className="text-fg-muted text-sm">
            A link for someone outside the project, like a contractor. It stops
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
