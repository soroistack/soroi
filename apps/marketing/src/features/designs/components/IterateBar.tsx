import type { DesignSpec } from "~/features/designs/spec";
import { useState } from "react";
import { Button, inputClasses } from "@soroi/ui";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Sparkles } from "lucide-react";
import { toast } from "sonner";
import { useTRPC } from "~/platform/trpc-client";

const QUICK = [
  "Bolder",
  "Calmer",
  "Darker",
  "Lighter",
  "Serif font",
  "Other colors",
];

// Asks the AI for 3 variants of the picked design.
export function IterateBar({
  postId,
  design,
  busy,
}: {
  postId: string;
  design: { id: string; spec: DesignSpec };
  busy: boolean;
}) {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const [text, setText] = useState("");
  const iterate = useMutation(
    trpc.posts.iterate.mutationOptions({
      onSuccess: async () => {
        setText("");
        await queryClient.invalidateQueries({
          queryKey: trpc.posts.get.queryKey({ postId }),
        });
      },
      onError: (error) => toast.error(error.message),
    }),
  );
  const run = (instruction: string) =>
    iterate.mutate({ postId, designId: design.id, instruction });

  return (
    <form
      action={() => run(text)}
      className="rounded-panel border-line bg-surface flex flex-col gap-3 border p-4"
    >
      <label htmlFor="iterate" className="text-sm">
        <span className="font-medium">Change “{design.spec.name}”</span>
        <span className="text-fg-subtle"> · the AI makes 3 variants of it</span>
      </label>
      <div className="flex gap-2">
        <input
          id="iterate"
          value={text}
          onChange={(event) => setText(event.target.value)}
          placeholder="Bigger headline, warmer colors, less busy…"
          className={`${inputClasses} h-10`}
          disabled={busy}
        />
        <Button
          type="submit"
          variant="primary"
          loading={iterate.isPending}
          disabled={busy}
        >
          <Sparkles />
          Make variants
        </Button>
      </div>
      <div className="flex flex-wrap gap-1.5">
        {QUICK.map((label) => (
          <Button
            key={label}
            size="sm"
            variant="ghost"
            disabled={busy}
            onClick={() => run(label.toLowerCase())}
          >
            {label}
          </Button>
        ))}
      </div>
    </form>
  );
}
