import { useState } from "react";
import {
  useMutation,
  useQueryClient,
  useSuspenseQuery,
} from "@tanstack/react-query";
import { Link, useNavigate } from "@tanstack/react-router";
import { ArrowLeft, CopyPlus, LogOut, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { useLiveVersion } from "~/features/live/use-live-version";
import { newOptionsPrompt } from "~/features/prompts/prompts";
import { OptionCard } from "~/features/prototypes/components/OptionCard";
import { PromptBlock } from "~/features/prototypes/components/PromptBlock";
import { PrototypeHeader } from "~/features/prototypes/components/PrototypeHeader";
import { ShareDialog } from "~/features/prototypes/components/ShareDialog";
import { canEdit } from "~/features/prototypes/prototypes";
import { Segmented } from "~/features/tweak/components/Segmented";
import { useTRPC } from "~/platform/trpc-client";
import { Button } from "~/ui/Button";

export function PrototypePage({ prototypeId }: { prototypeId: string }) {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const { data: prototype } = useSuspenseQuery(
    trpc.prototypes.get.queryOptions({ prototypeId }),
  );
  const [count, setCount] = useState<"3" | "5">(
    prototype.options.length > 0 ? "3" : "5",
  );
  const editable = canEdit(prototype.access);
  const owner = prototype.access === "owner";

  useLiveVersion(prototypeId, null, (version) => {
    if (version !== prototype.version)
      void queryClient.invalidateQueries({
        queryKey: trpc.prototypes.get.queryKey({ prototypeId }),
      });
  });

  const remove = useMutation(
    trpc.prototypes.delete.mutationOptions({
      onSuccess: () => navigate({ to: "/" }),
      onError: (error) => toast.error(error.message),
    }),
  );
  const leave = useMutation(
    trpc.prototypes.leave.mutationOptions({
      onSuccess: () => navigate({ to: "/" }),
    }),
  );
  const copy = useMutation(
    trpc.prototypes.copy.mutationOptions({
      onSuccess: (created) => {
        toast.success("Copied to your workspace.");
        void navigate({
          to: "/p/$prototypeId",
          params: { prototypeId: created.id },
        });
      },
      onError: (error) => toast.error(error.message),
    }),
  );

  return (
    <main className="mx-auto flex w-full max-w-7xl flex-col gap-8 px-4 py-8 sm:px-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          to="/"
          className="text-fg-muted hover:text-fg flex items-center gap-1.5 text-sm"
        >
          <ArrowLeft className="size-4" />
          Prototypes
        </Link>
        <div className="flex flex-wrap items-center gap-2">
          {owner && prototype.shares ? (
            <ShareDialog prototypeId={prototype.id} shares={prototype.shares} />
          ) : null}
          {!owner ? (
            <Button
              size="sm"
              loading={copy.isPending}
              onClick={() => copy.mutate({ prototypeId })}
            >
              <CopyPlus />
              Make a copy
            </Button>
          ) : null}
          {!owner ? (
            <Button
              size="sm"
              variant="ghost"
              onClick={() => leave.mutate({ prototypeId })}
            >
              <LogOut />
              Remove from my list
            </Button>
          ) : (
            <Button
              size="icon"
              variant="ghost"
              title="Delete prototype"
              onClick={() => {
                if (
                  window.confirm(
                    `Delete "${prototype.title}" and all its options?`,
                  )
                )
                  remove.mutate({ prototypeId });
              }}
            >
              <Trash2 />
            </Button>
          )}
        </div>
      </div>

      <PrototypeHeader prototype={prototype} editable={editable} />

      {editable ? (
        <section className="flex flex-col gap-2">
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-sm font-medium">
              {prototype.options.length === 0
                ? "Ask your agent for the first options"
                : "Ask your agent for more options"}
            </h2>
            <div className="w-24">
              <Segmented
                label="How many options"
                value={count}
                options={[
                  { value: "3", label: "3" },
                  { value: "5", label: "5" },
                ]}
                onChange={setCount}
              />
            </div>
          </div>
          <PromptBlock prompt={newOptionsPrompt(prototype, Number(count))} />
        </section>
      ) : null}

      {prototype.options.length > 0 ? (
        <ul className="grid gap-5 md:grid-cols-2 2xl:grid-cols-3">
          {prototype.options.map((option, index) => (
            <li key={option.id}>
              <OptionCard
                prototype={prototype}
                option={option}
                letter={String.fromCharCode(65 + index)}
                editable={editable}
              />
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-fg-subtle text-sm">
          No options yet. They show up here the moment your agent saves them.
        </p>
      )}
    </main>
  );
}
