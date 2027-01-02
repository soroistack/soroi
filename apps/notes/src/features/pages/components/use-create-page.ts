import type { PagePlan } from "~/features/pages/plan";
import { useQueryClient } from "@tanstack/react-query";
import { useNavigate, useRouter } from "@tanstack/react-router";
import { toast } from "sonner";
import { emptyDoc } from "~/features/pages/doc";
import { dropFromList, putInList } from "~/features/pages/page-cache";
import { trackCreate } from "~/features/pages/pending-creates";
import { trpcClient, useTRPC } from "~/platform/trpc-client";

// Makes a page at once: the browser picks the id, fills the caches and opens the page, and the
// server saves it in the background. The list gets the row after the page is open, so the new
// row never flashes in the list first. A failed save removes the page again.
export function useCreatePage() {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const router = useRouter();

  // The page code loads on the first open. Buttons call this on touch or hover, so it is ready.
  const preload = () =>
    void router
      .loadRouteChunk(router.routesById["/_app/p/$pageId"])
      ?.catch(() => undefined);

  function createPage({
    title = "",
    plan = null,
    open = false,
  }: {
    title?: string;
    plan?: PagePlan | null;
    open?: boolean;
  }) {
    const id = crypto.randomUUID();
    const now = new Date();
    const row = { id, title, plan, createdAt: now, updatedAt: now };
    // The URL changes before the page has rendered, so list rows wait for that render.
    const shown = open
      ? new Promise<void>((resolve) => {
          const stop = router.subscribe("onRendered", () => {
            stop();
            resolve();
          });
        })
      : Promise.resolve();
    if (open) {
      queryClient.setQueryData(trpc.pages.get.queryKey({ pageId: id }), {
        page: { id, title, doc: emptyDoc, shareId: null, plan, updatedAt: now },
        guest: false,
        sharedBy: null,
        backlinks: [],
        now,
      });
      queryClient.setQueryData(trpc.access.list.queryKey({ pageId: id }), []);
      void navigate({ to: "/p/$pageId", params: { pageId: id } });
    }
    void shown.then(() => putInList(queryClient, trpc, row));

    const saved = trpcClient.pages.create.mutate({ id, title, plan });
    trackCreate(id, saved);
    saved.then(
      (created) => shown.then(() => putInList(queryClient, trpc, created)),
      (error: Error) => {
        dropFromList(queryClient, trpc, id);
        queryClient.removeQueries({
          queryKey: trpc.pages.get.queryKey({ pageId: id }),
        });
        queryClient.removeQueries({
          queryKey: trpc.access.list.queryKey({ pageId: id }),
        });
        toast.error(`Not created: ${error.message}`);
        if (router.state.location.pathname === `/p/${id}`) {
          void navigate({ to: "/", replace: true });
        }
      },
    );
    return { id, saved };
  }

  return { createPage, preload };
}
