import { Button, PageHeader } from "@soroi/ui";
import { useMutation, useSuspenseQuery } from "@tanstack/react-query";
import { Link, useNavigate } from "@tanstack/react-router";
import { Plus } from "lucide-react";
import { toast } from "sonner";
import { PostCanvas } from "~/features/designs/components/PostCanvas";
import { SAMPLE_COPY, SAMPLE_SPECS } from "~/features/languages/sample-copy";
import { useTRPC } from "~/platform/trpc-client";

export function LanguagesPage() {
  const trpc = useTRPC();
  const navigate = useNavigate();
  const { data: languages } = useSuspenseQuery(
    trpc.languages.list.queryOptions(),
  );
  const create = useMutation(
    trpc.languages.create.mutationOptions({
      onSuccess: (created) =>
        void navigate({
          to: "/languages/$languageId",
          params: { languageId: created.id },
        }),
      onError: (error) => toast.error(error.message),
    }),
  );
  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-8 px-4 py-6 sm:px-10 sm:py-10">
      <PageHeader
        title="Design languages"
        description="A design language is what every post of a brand shares: colors, fonts, corners, a footer and the voice. Pick one on a post and every design follows it. Change it here and all its posts change with it."
        actions={
          <Button
            variant="primary"
            loading={create.isPending}
            onClick={() => create.mutate()}
          >
            <Plus />
            New design language
          </Button>
        }
      />
      {languages.length === 0 ? (
        <div className="rounded-panel border-line-strong flex flex-col items-start gap-2 border border-dashed p-8">
          <p className="font-display text-lg font-medium tracking-tight">
            Make your posts look like one brand
          </p>
          <p className="text-fg-muted max-w-prose text-sm">
            Copy the colors and fonts from your last good post. Add the line
            that ends every post, like your website. Then describe the voice, so
            the AI writes like you.
          </p>
        </div>
      ) : (
        <ul className="grid grid-cols-1 gap-x-6 gap-y-8 sm:grid-cols-2 lg:grid-cols-3">
          {languages.map((language) => (
            <li key={language.id}>
              <Link
                to="/languages/$languageId"
                params={{ languageId: language.id }}
                className="group flex flex-col gap-3"
              >
                <div className="design-card rounded-panel overflow-hidden transition-transform duration-200 ease-out group-hover:-translate-y-0.5">
                  <PostCanvas
                    spec={SAMPLE_SPECS[0]!}
                    copy={SAMPLE_COPY}
                    brand=""
                    language={language}
                    width={1080}
                    height={1350}
                  />
                </div>
                <span className="flex items-center justify-between gap-3 px-0.5">
                  <span className="group-hover:text-accent truncate font-medium transition-colors">
                    {language.name}
                  </span>
                  <span className="flex shrink-0 gap-1" aria-hidden>
                    {Object.values(language.colors).map((color, i) => (
                      <span
                        key={i}
                        className="border-line size-3.5 rounded-full border"
                        style={{ background: color }}
                      />
                    ))}
                  </span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
