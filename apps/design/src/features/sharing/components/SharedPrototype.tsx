import { useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { Copy, Download, LogIn } from "lucide-react";
import { ScaledFrame } from "~/features/frames/components/ScaledFrame";
import { frameUrl } from "~/features/frames/frames";
import { useLiveVersion } from "~/features/live/use-live-version";
import { fileNameOf } from "~/features/prototypes/prototypes";
import { copyText, downloadHtml } from "~/features/sharing/clipboard";
import { SharedHeader } from "~/features/sharing/components/SharedHeader";
import { accountLoginUrl } from "~/platform/account-links";
import { useTRPC } from "~/platform/trpc-client";
import { Button } from "~/ui/Button";
import { buttonVariants } from "~/ui/button-variants";

// What a signed-out visitor of a share link sees: the options, their HTML and a way in.
export function SharedPrototype({ token }: { token: string }) {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const { data } = useSuspenseQuery(
    trpc.prototypes.shared.queryOptions({ token }),
  );

  useLiveVersion(data.id, token, (version) => {
    if (version !== data.version)
      void queryClient.invalidateQueries({
        queryKey: trpc.prototypes.shared.queryKey({ token }),
      });
  });

  async function html(optionId: string) {
    const row = await queryClient.fetchQuery(
      trpc.prototypes.sharedOption.queryOptions({ token, optionId }),
    );
    return row.html;
  }

  return (
    <div className="flex min-h-dvh flex-col">
      <SharedHeader>
        <a
          href={accountLoginUrl(`/s/${token}`)}
          className={buttonVariants({
            size: "sm",
            variant: data.access === "edit" ? "primary" : "secondary",
          })}
        >
          <LogIn />
          {data.access === "edit"
            ? "Sign in to edit"
            : "Sign in to keep a copy"}
        </a>
      </SharedHeader>
      <main className="mx-auto flex w-full max-w-7xl flex-col gap-8 px-4 py-8 sm:px-8">
        <div className="flex flex-col gap-2">
          <p className="text-fg-subtle text-caption">Shared prototype</p>
          <h1 className="text-title font-semibold tracking-tight">
            {data.title}
          </h1>
          {data.brief ? (
            <p className="text-fg-muted max-w-3xl text-sm whitespace-pre-wrap">
              {data.brief}
            </p>
          ) : null}
        </div>
        {data.options.length === 0 ? (
          <p className="text-fg-subtle text-sm">No options yet.</p>
        ) : (
          <ul className="grid gap-5 md:grid-cols-2 2xl:grid-cols-3">
            {data.options.map((option, index) => (
              <li key={option.id}>
                <article className="bg-surface rounded-panel flex flex-col gap-3 p-2.5">
                  <Link
                    to="/s/$token/$optionId"
                    params={{ token, optionId: option.id }}
                    className="rounded-control relative block aspect-video overflow-hidden"
                    aria-label={`Open ${option.name}`}
                  >
                    <ScaledFrame
                      src={frameUrl(option.id, option.version, token)}
                      title={option.name}
                      width={1440}
                      className="size-full"
                    />
                  </Link>
                  <div className="flex items-start gap-3 px-1">
                    <span className="bg-accent text-accent-ink rounded-chip grid size-6 shrink-0 place-items-center font-mono text-xs">
                      {String.fromCharCode(65 + index)}
                    </span>
                    <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                      <h2 className="truncate text-sm font-medium">
                        {option.name}
                      </h2>
                      {option.note ? (
                        <p className="text-fg-muted text-caption line-clamp-2">
                          {option.note}
                        </p>
                      ) : null}
                    </div>
                    <Button
                      size="icon"
                      variant="ghost"
                      title="Copy HTML"
                      onClick={() =>
                        void html(option.id).then((text) =>
                          copyText(text, "HTML copied"),
                        )
                      }
                    >
                      <Copy />
                    </Button>
                    <Button
                      size="icon"
                      variant="ghost"
                      title="Download .html"
                      onClick={() =>
                        void html(option.id).then((text) =>
                          downloadHtml(
                            text,
                            fileNameOf(data.title, option.name),
                          ),
                        )
                      }
                    >
                      <Download />
                    </Button>
                  </div>
                </article>
              </li>
            ))}
          </ul>
        )}
      </main>
    </div>
  );
}
