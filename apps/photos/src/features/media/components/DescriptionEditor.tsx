import { useState } from "react";
import { cn, inputClasses } from "@soroi/ui";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { useTRPC } from "~/platform/trpc-client";

// Saves when the field loses focus. Search finds the words.
export function DescriptionEditor({
  id,
  value,
}: {
  id: string;
  value: string;
}) {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const [text, setText] = useState(value);
  const save = useMutation(
    trpc.media.updateInfo.mutationOptions({
      onSuccess: () =>
        queryClient.invalidateQueries({
          queryKey: trpc.media.get.queryKey({ id }),
        }),
      onError: (error) => toast.error(error.message),
    }),
  );
  return (
    <textarea
      value={text}
      onChange={(event) => setText(event.target.value)}
      onBlur={() => {
        if (text.trim() !== value) save.mutate({ id, description: text });
      }}
      rows={2}
      placeholder="Add a description"
      aria-label="Description"
      className={cn(inputClasses, "resize-none py-2")}
    />
  );
}
