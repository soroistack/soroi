import { useState } from "react";
import { Button, cn, inputClasses } from "@soroi/ui";
import {
  useMutation,
  useQueryClient,
  useSuspenseQuery,
} from "@tanstack/react-query";
import { toast } from "sonner";
import { useTRPC } from "~/platform/trpc-client";

export function ResultNameForm() {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const { data } = useSuspenseQuery(trpc.budget.get.queryOptions());
  const [name, setName] = useState(data.resultName);
  const save = useMutation(
    trpc.budget.saveResultName.mutationOptions({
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
        <h2 className="font-medium">Results</h2>
        <p className="text-fg-muted text-sm">
          What a result is for you, in one word. It is what the platforms count
          as a conversion.
        </p>
      </div>
      <form
        className="rounded-panel bg-surface flex flex-wrap items-end gap-3 p-6"
        onSubmit={(event) => {
          event.preventDefault();
          save.mutate({ resultName: name });
        }}
      >
        <label className="flex flex-col gap-1.5">
          <span className="text-sm font-medium">One result is a</span>
          <input
            value={name}
            onChange={(event) => setName(event.target.value)}
            placeholder="booking"
            maxLength={30}
            className={cn(inputClasses, "h-10 w-56")}
          />
        </label>
        <Button
          type="submit"
          variant="secondary"
          disabled={
            save.isPending ||
            name.trim() === "" ||
            name.trim().toLowerCase() === data.resultName
          }
        >
          Save
        </Button>
      </form>
    </section>
  );
}
