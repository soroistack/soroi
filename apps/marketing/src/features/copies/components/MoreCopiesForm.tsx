import { useState } from "react";
import { Button, inputClasses } from "@soroi/ui";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Sparkles } from "lucide-react";
import { toast } from "sonner";
import { useTRPC } from "~/platform/trpc-client";

export function MoreCopiesForm({
  postId,
  busy,
}: {
  postId: string;
  busy: boolean;
}) {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const [text, setText] = useState("");
  const write = useMutation(
    trpc.posts.writeCopies.mutationOptions({
      onSuccess: async () => {
        setText("");
        await queryClient.invalidateQueries({
          queryKey: trpc.posts.get.queryKey({ postId }),
        });
      },
      onError: (error) => toast.error(error.message),
    }),
  );
  return (
    <form
      action={() => write.mutate({ postId, instruction: text })}
      className="flex flex-col gap-2"
    >
      <input
        value={text}
        onChange={(event) => setText(event.target.value)}
        placeholder="Shorter, mention the free trial…"
        aria-label="What should the new copies do?"
        className={`${inputClasses} h-9`}
        disabled={busy}
      />
      <Button
        type="submit"
        variant="secondary"
        loading={write.isPending}
        disabled={busy}
      >
        <Sparkles />
        Write 3 more
      </Button>
    </form>
  );
}
