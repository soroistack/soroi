import type { SocialBrandData } from "~/platform/router-types";
import { useState } from "react";
import { Button, cn, inputClasses } from "@soroi/ui";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { useTRPC } from "~/platform/trpc-client";

export function BriefForm({ brand }: { brand: SocialBrandData }) {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const [text, setText] = useState(brand.brief);
  const save = useMutation(
    trpc.social.saveBrief.mutationOptions({
      onSuccess: async () => {
        await queryClient.invalidateQueries();
        toast.success("Saved.");
      },
      onError: (error) => toast.error(error.message),
    }),
  );
  return (
    <section className="flex flex-col gap-3">
      <div className="flex flex-col gap-1">
        <h2 className="font-medium">Brief</h2>
        <p className="text-fg-muted text-sm">
          What your agent looks for and how it writes. It reads this before each
          run.
        </p>
      </div>
      <form
        className="rounded-panel bg-surface flex flex-col items-start gap-3 p-6"
        onSubmit={(event) => {
          event.preventDefault();
          save.mutate({ brandId: brand.id, text });
        }}
      >
        <textarea
          value={text}
          onChange={(event) => setText(event.target.value)}
          aria-label="Brief"
          placeholder="What it is, with a link. Which questions it answers. Which places to skip. How you write."
          maxLength={5000}
          className={cn(
            inputClasses,
            "field-sizing-content min-h-32 w-full resize-none py-2.5",
          )}
        />
        <Button
          type="submit"
          variant="secondary"
          disabled={save.isPending || text.trim() === brand.brief}
        >
          Save
        </Button>
      </form>
    </section>
  );
}
