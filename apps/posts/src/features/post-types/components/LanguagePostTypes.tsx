import type { Language } from "~/features/languages/language";
import { ConfirmButton } from "@soroi/ui";
import {
  useMutation,
  useQueryClient,
  useSuspenseQuery,
} from "@tanstack/react-query";
import { toast } from "sonner";
import { PostCanvas } from "~/features/designs/components/PostCanvas";
import { formatById } from "~/features/export/formats";
import { SAMPLE_COPY } from "~/features/languages/sample-copy";
import { useTRPC } from "~/platform/trpc-client";

// The kinds of post this brand makes. New designs in the language can start from them.
export function LanguagePostTypes({ language }: { language: Language }) {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const { data } = useSuspenseQuery(
    trpc.postTypes.list.queryOptions({ languageId: language.id }),
  );
  const own = data.filter((type) => type.languageId === language.id);
  const remove = useMutation(
    trpc.postTypes.delete.mutationOptions({
      onSuccess: () =>
        queryClient.invalidateQueries({
          queryKey: trpc.postTypes.list.queryKey(),
        }),
      onError: (error) => toast.error(error.message),
    }),
  );
  return (
    <section className="flex flex-col gap-3">
      <div className="flex flex-col gap-1">
        <h2 className="text-sm font-semibold">Post types</h2>
        <p className="text-fg-muted text-caption">
          {own.length === 0
            ? "None yet. In the editor, Save as a post type turns a design into one."
            : "New designs in this language can start from these."}
        </p>
      </div>
      {own.length > 0 ? (
        <ul className="grid grid-cols-3 gap-3">
          {own.map((type) => {
            const size = formatById(type.spec.base);
            return (
              <li key={type.id} className="flex flex-col gap-1.5">
                <div className="design-card rounded-control overflow-hidden">
                  <PostCanvas
                    spec={type.spec}
                    copy={SAMPLE_COPY}
                    brand=""
                    language={language}
                    width={size.width}
                    height={size.height}
                    formatId={size.id}
                  />
                </div>
                <div className="flex items-center justify-between gap-1">
                  <span className="text-caption truncate">{type.name}</span>
                  <ConfirmButton
                    size="sm"
                    variant="ghost"
                    confirmLabel="Sure?"
                    onConfirm={() => remove.mutate({ id: type.id })}
                  >
                    Delete
                  </ConfirmButton>
                </div>
              </li>
            );
          })}
        </ul>
      ) : null}
    </section>
  );
}
