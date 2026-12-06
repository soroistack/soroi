import type { OptionSummary } from "~/features/prototypes/prototypes";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { Copy, CopyPlus, Download, Sparkles, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { ScaledFrame } from "~/features/frames/components/ScaledFrame";
import { frameUrl } from "~/features/frames/frames";
import { moreLikePrompt } from "~/features/prompts/prompts";
import { fileNameOf } from "~/features/prototypes/prototypes";
import { copyText, downloadHtml } from "~/features/sharing/clipboard";
import { useTRPC } from "~/platform/trpc-client";
import { Button } from "~/ui/Button";

export function OptionCard({
  prototype,
  option,
  letter,
  editable,
}: {
  prototype: { id: string; title: string; brief: string };
  option: Omit<OptionSummary, "updatedAt"> & { updatedAt: Date | string };
  letter: string;
  editable: boolean;
}) {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const refresh = () =>
    queryClient.invalidateQueries({
      queryKey: trpc.prototypes.get.queryKey({ prototypeId: prototype.id }),
    });
  const duplicate = useMutation(
    trpc.prototypes.duplicateOption.mutationOptions({
      onSuccess: refresh,
      onError: (error) => toast.error(error.message),
    }),
  );
  const remove = useMutation(
    trpc.prototypes.deleteOption.mutationOptions({
      onSuccess: refresh,
      onError: (error) => toast.error(error.message),
    }),
  );

  async function html() {
    const row = await queryClient.fetchQuery(
      trpc.prototypes.option.queryOptions({ optionId: option.id }),
    );
    return row.html;
  }

  return (
    <article className="bg-surface rounded-panel flex flex-col gap-3 p-2.5">
      <Link
        to="/p/$prototypeId/o/$optionId"
        params={{ prototypeId: prototype.id, optionId: option.id }}
        className="rounded-control group relative block aspect-video overflow-hidden"
        aria-label={`Open ${option.name}`}
      >
        <ScaledFrame
          src={frameUrl(option.id, option.version)}
          title={option.name}
          width={1440}
          className="size-full"
        />
        <span className="bg-fg/0 group-hover:bg-fg/5 absolute inset-0 transition-colors" />
      </Link>
      <div className="flex items-start gap-3 px-1">
        <span className="bg-accent text-accent-ink rounded-chip grid size-6 shrink-0 place-items-center font-mono text-xs">
          {letter}
        </span>
        <div className="flex min-w-0 flex-1 flex-col gap-0.5">
          <h3 className="truncate text-sm font-medium">{option.name}</h3>
          {option.note ? (
            <p className="text-fg-muted text-caption line-clamp-2">
              {option.note}
            </p>
          ) : null}
          {option.updatedVia ? (
            <p className="text-fg-subtle text-2xs">
              Last change by {option.updatedVia}
            </p>
          ) : null}
        </div>
      </div>
      <div className="flex flex-wrap gap-0.5 px-0.5">
        <Button
          size="sm"
          variant="ghost"
          onClick={() =>
            void html().then((text) => copyText(text, "HTML copied"))
          }
        >
          <Copy />
          HTML
        </Button>
        <Button
          size="icon"
          variant="ghost"
          title="Download .html"
          onClick={() =>
            void html().then((text) =>
              downloadHtml(text, fileNameOf(prototype.title, option.name)),
            )
          }
        >
          <Download />
        </Button>
        {editable ? (
          <>
            <Button
              size="icon"
              variant="ghost"
              title="Prompt for more options like this one"
              onClick={() =>
                copyText(
                  moreLikePrompt(prototype, option, 3),
                  "Prompt copied. Paste it into your agent.",
                )
              }
            >
              <Sparkles />
            </Button>
            <Button
              size="icon"
              variant="ghost"
              title="Duplicate, to try a change by hand"
              loading={duplicate.isPending}
              onClick={() => duplicate.mutate({ optionId: option.id })}
            >
              <CopyPlus />
            </Button>
            <Button
              size="icon"
              variant="ghost"
              title="Delete"
              className="ml-auto"
              loading={remove.isPending}
              onClick={() => {
                if (
                  window.confirm(
                    `Delete ${option.name}? This cannot be undone.`,
                  )
                )
                  remove.mutate({ optionId: option.id });
              }}
            >
              <Trash2 />
            </Button>
          </>
        ) : null}
      </div>
    </article>
  );
}
