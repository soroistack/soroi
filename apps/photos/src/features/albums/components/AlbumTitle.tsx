import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { useTRPC } from "~/platform/trpc-client";

// The owner renames the album in place. Enter or leaving the field saves.
export function AlbumTitle({
  id,
  title,
  canEdit,
}: {
  id: string;
  title: string;
  canEdit: boolean;
}) {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const [text, setText] = useState(title);
  const save = useMutation(
    trpc.albums.update.mutationOptions({
      onSuccess: () => queryClient.invalidateQueries(),
      onError: (error) => toast.error(error.message),
    }),
  );
  if (!canEdit) return <>{title}</>;
  return (
    <input
      value={text}
      onChange={(event) => setText(event.target.value)}
      onBlur={() => {
        if (text.trim() && text.trim() !== title)
          save.mutate({ id, title: text });
        else setText(title);
      }}
      onKeyDown={(event) => {
        if (event.key === "Enter") event.currentTarget.blur();
      }}
      aria-label="Album name"
      className="hover:bg-raised/60 focus-visible:bg-raised rounded-control -mx-2 w-full max-w-2xl bg-transparent px-2 outline-none"
    />
  );
}
