import type { LabelView } from "~/features/threads/server/service";
import { useState } from "react";
import { Button, ConfirmButton, cn } from "@soroi/ui";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { useBox } from "~/features/mailbox/components/use-box";
import { fieldLook } from "~/features/shell/look";
import { useTRPC } from "~/platform/trpc-client";

export function LabelRow({ label }: { label: LabelView }) {
  const trpc = useTRPC();
  const box = useBox();
  const queryClient = useQueryClient();
  const [name, setName] = useState(label.name);
  const options = {
    onSuccess: () => queryClient.invalidateQueries(trpc.threads.pathFilter()),
    onError: (error: { message: string }) => toast.error(error.message),
  };
  const rename = useMutation(trpc.threads.renameLabel.mutationOptions(options));
  const remove = useMutation(trpc.threads.deleteLabel.mutationOptions(options));
  const changed = name.trim() !== label.name && name.trim() !== "";
  return (
    <li>
      <form
        className="flex items-center gap-2"
        onSubmit={(event) => {
          event.preventDefault();
          if (changed) rename.mutate({ box, id: label.id, name });
        }}
      >
        <input
          value={name}
          onChange={(event) => setName(event.target.value)}
          aria-label={`Name of ${label.name}`}
          maxLength={100}
          className={cn(fieldLook, "h-9 max-w-80")}
        />
        {changed ? (
          <Button type="submit" size="sm" loading={rename.isPending}>
            Rename
          </Button>
        ) : null}
        <ConfirmButton
          size="sm"
          variant="ghost"
          confirmLabel="Delete, the mail stays"
          loading={remove.isPending}
          onConfirm={() => remove.mutate({ box, id: label.id })}
        >
          Delete
        </ConfirmButton>
      </form>
    </li>
  );
}
