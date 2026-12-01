import type { CopyInput } from "~/features/copies/copy";
import type { Language } from "~/features/languages/language";
import {
  useMutation,
  useQueryClient,
  useSuspenseQuery,
} from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { Plus } from "lucide-react";
import { toast } from "sonner";
import { PostCanvas } from "~/features/designs/components/PostCanvas";
import { formatById } from "~/features/export/formats";
import { useTRPC } from "~/platform/trpc-client";

// Starts a design by hand: a blank canvas or one of the brand's post types. Opens the editor.
export function StartDesign({
  post,
  copy,
  language,
}: {
  post: { id: string; brand: string; languageId: string | null };
  copy: CopyInput | null;
  language: Language | null;
}) {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const { data: types } = useSuspenseQuery(
    trpc.postTypes.list.queryOptions({ languageId: post.languageId }),
  );
  const start = useMutation(
    trpc.posts.startDesign.mutationOptions({
      onSuccess: async ({ id }) => {
        await queryClient.invalidateQueries({
          queryKey: trpc.posts.get.queryKey({ postId: post.id }),
        });
        void navigate({
          to: "/p/$postId/d/$designId",
          params: { postId: post.id, designId: id },
        });
      },
      onError: (error) => toast.error(error.message),
    }),
  );
  return (
    <section className="rounded-panel border-line-strong flex flex-col gap-3 border border-dashed p-5">
      <h2 className="text-sm font-semibold">Start a design</h2>
      <ul className="grid grid-cols-3 gap-3 sm:grid-cols-4">
        <li>
          <button
            type="button"
            disabled={start.isPending}
            onClick={() => start.mutate({ postId: post.id, postTypeId: null })}
            aria-label="Start from a blank canvas"
            className="border-line-strong text-fg-muted hover:text-fg hover:border-fg-subtle rounded-control flex aspect-4/5 w-full cursor-pointer flex-col items-center justify-center gap-1 border border-dashed text-sm transition-colors"
          >
            <Plus className="size-5" />
            Blank
          </button>
        </li>
        {types.map((type) => {
          const size = formatById(type.spec.base);
          return (
            <li key={type.id}>
              <button
                type="button"
                aria-label={`Start from ${type.name}`}
                disabled={start.isPending}
                onClick={() =>
                  start.mutate({ postId: post.id, postTypeId: type.id })
                }
                className="group flex w-full cursor-pointer flex-col gap-1.5 text-left"
              >
                <span className="design-card rounded-control overflow-hidden transition-transform group-hover:-translate-y-0.5">
                  <PostCanvas
                    spec={type.spec}
                    copy={copy}
                    brand={post.brand}
                    language={language}
                    width={size.width}
                    height={size.height}
                    formatId={size.id}
                  />
                </span>
                <span className="text-fg-muted text-caption truncate">
                  {type.name}
                </span>
              </button>
            </li>
          );
        })}
      </ul>
      {types.length === 0 ? (
        <p className="text-fg-subtle text-caption">
          A design you like can become a post type: open it and use Save as a
          post type.
        </p>
      ) : null}
    </section>
  );
}
