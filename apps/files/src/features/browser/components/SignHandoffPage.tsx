import { useEffect, useRef, useState } from "react";
import { appLogos } from "@soroi/suite";
import { Button, buttonVariants } from "@soroi/ui";
import { useSuspenseQuery } from "@tanstack/react-query";
import { Link, getRouteApi } from "@tanstack/react-router";
import { sendToSign } from "~/features/browser/send-to-sign";
import { useTRPC } from "~/platform/trpc-client";

const route = getRouteApi("/sign");

export function SignHandoffPage() {
  const { path } = route.useSearch();
  const trpc = useTRPC();
  const { data } = useSuspenseQuery(trpc.nodes.byPath.queryOptions({ path }));
  const [error, setError] = useState<string | null>(null);
  const started = useRef(false);

  function send() {
    setError(null);
    sendToSign(data.item, { newTab: false }).catch((e: unknown) =>
      setError(
        e instanceof Error ? e.message : "Soroi Sign did not take the file.",
      ),
    );
  }

  // The page exists only to start this upload. Strict mode runs effects twice, the ref keeps one.
  useEffect(() => {
    if (started.current) return;
    started.current = true;
    send();
  });

  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col justify-center gap-6 px-4 py-16">
      <img src={appLogos.sign} alt="" className="size-10" />
      <div className="flex flex-col gap-2">
        <h1 className="font-display text-title font-medium tracking-tight">
          {error ? "Cannot send to Sign" : "Opening Soroi Sign"}
        </h1>
        <p className="text-fg-muted">
          {error ?? (
            <>
              Copying <strong className="text-fg">{data.item.name}</strong> to
              Soroi Sign…
            </>
          )}
        </p>
      </div>
      {error ? (
        <div className="flex gap-2">
          <Button variant="primary" onClick={send}>
            Try again
          </Button>
          <Link
            to="/file/$fileId"
            params={{ fileId: data.item.id }}
            className={buttonVariants()}
          >
            Open in Files
          </Link>
        </div>
      ) : null}
    </main>
  );
}
