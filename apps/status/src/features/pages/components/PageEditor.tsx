import type { FormEvent } from "react";
import { useState } from "react";
import {
  Button,
  buttonVariants,
  ConfirmButton,
  PageHeader,
  TextField,
} from "@soroi/ui";
import {
  useMutation,
  useQueryClient,
  useSuspenseQuery,
} from "@tanstack/react-query";
import { Link, useNavigate } from "@tanstack/react-router";
import { ArrowLeft, ExternalLink } from "lucide-react";
import { toast } from "sonner";
import { BadgeSection } from "~/features/pages/components/BadgeSection";
import { PageMonitors } from "~/features/pages/components/PageMonitors";
import { publicPageUrl } from "~/features/pages/public-url";
import { slugProblem } from "~/features/pages/slug";
import { useTRPC } from "~/platform/trpc-client";

export function PageEditor({ pageId }: { pageId: string }) {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const { data: item } = useSuspenseQuery(
    trpc.pages.get.queryOptions({ id: pageId }),
  );
  const [title, setTitle] = useState(item.title);
  const [slug, setSlug] = useState(item.slug);
  const [problem, setProblem] = useState<string | null>(null);
  const refresh = () =>
    queryClient.invalidateQueries({ queryKey: trpc.pages.pathKey() });
  const update = useMutation(
    trpc.pages.update.mutationOptions({
      onError: (error) => setProblem(error.message),
      onSuccess: async () => {
        setProblem(null);
        await refresh();
      },
    }),
  );
  const remove = useMutation(
    trpc.pages.remove.mutationOptions({
      onError: (error) => toast.error(error.message),
      onSuccess: async () => {
        await refresh();
        void navigate({ to: "/pages" });
      },
    }),
  );
  const dirty = title !== item.title || slug !== item.slug;

  function save(event: FormEvent) {
    event.preventDefault();
    const issue = slugProblem(slug);
    if (issue) return setProblem(issue);
    update.mutate({
      id: item.id,
      values: { title, slug, published: item.published },
    });
  }

  return (
    <>
      <Link
        to="/pages"
        className="text-fg-muted hover:text-fg text-caption -mb-4 inline-flex w-fit items-center gap-1.5"
      >
        <ArrowLeft className="size-3.5" />
        Status pages
      </Link>
      <PageHeader
        title={item.title}
        description={
          <span className={item.published ? "text-state-ok" : undefined}>
            {item.published
              ? "Published. Anyone with the link sees it."
              : "Draft. Only members of this workspace see it."}
          </span>
        }
        actions={
          <>
            <a
              href={publicPageUrl(item.slug)}
              target="_blank"
              rel="noreferrer"
              className={buttonVariants({ size: "sm" })}
            >
              <ExternalLink />
              Open page
            </a>
            <Button
              size="sm"
              variant={item.published ? "secondary" : "primary"}
              loading={update.isPending}
              onClick={() =>
                update.mutate({
                  id: item.id,
                  values: {
                    title: item.title,
                    slug: item.slug,
                    published: !item.published,
                  },
                })
              }
            >
              {item.published ? "Unpublish" : "Publish"}
            </Button>
          </>
        }
      />
      <form
        onSubmit={save}
        className="rounded-panel bg-surface/70 flex flex-col gap-4 p-5"
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <TextField
            label="Title"
            value={title}
            onChange={(event) => setTitle(event.target.value)}
            required
            maxLength={80}
          />
          <TextField
            label="Address"
            value={slug}
            onChange={(event) => setSlug(event.target.value.toLowerCase())}
            required
            maxLength={40}
            spellCheck={false}
          />
        </div>
        <p className="text-fg-subtle text-caption font-mono break-all">
          {publicPageUrl(slug || "…")}
        </p>
        {problem ? <p className="text-danger text-sm">{problem}</p> : null}
        <div className="flex justify-end">
          <Button
            type="submit"
            size="sm"
            variant="primary"
            disabled={!dirty}
            loading={update.isPending}
          >
            Save
          </Button>
        </div>
      </form>
      <PageMonitors
        key={JSON.stringify(item.items)}
        pageId={item.id}
        items={item.items}
      />
      <BadgeSection
        slug={item.slug}
        title={item.title}
        published={item.published}
      />
      <div className="flex justify-end">
        <ConfirmButton
          size="sm"
          variant="ghost"
          confirmLabel="Delete the page and its address"
          onConfirm={() => remove.mutate({ id: item.id })}
          loading={remove.isPending}
        >
          Delete page
        </ConfirmButton>
      </div>
    </>
  );
}
