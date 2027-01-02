import type { ItemData } from "@soroi/secrets-crypto";
import { useState } from "react";
import { Button, cn } from "@soroi/ui";
import { useLoaderData, useParams } from "@tanstack/react-router";
import { openShare } from "~/features/shares/open-share";
import { Logo } from "~/features/shell/components/Logo";
import { trpcClient } from "~/platform/trpc-client";
import { CopyButton } from "~/ui/CopyButton";
import { formatTime } from "~/ui/format-time";

export function SharePage() {
  const { shareId } = useParams({ from: "/s/$shareId" });
  const meta = useLoaderData({ from: "/s/$shareId" });
  const [secret, setSecret] = useState<ItemData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  // The key never reaches the server: browsers do not send the #fragment.
  async function show() {
    const key = window.location.hash.slice(1);
    if (!key)
      return setError(
        "The link has no key. Copy the whole link, with the part after #.",
      );
    setPending(true);
    try {
      const { sealed } = await trpcClient.shares.open.mutate({ shareId });
      setSecret(openShare(sealed, key, shareId));
      history.replaceState(null, "", window.location.pathname);
    } catch (caught) {
      setError(
        caught instanceof Error ? caught.message : "This link does not open.",
      );
    } finally {
      setPending(false);
    }
  }

  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-lg flex-col justify-center gap-8 px-4 py-16">
      <div className="flex items-center gap-2.5">
        <Logo />
        <span className="font-display text-base font-medium tracking-tight">
          Soroi Secrets
        </span>
      </div>
      {secret ? (
        <div className="flex flex-col gap-4">
          <h1 className="font-display text-title font-medium tracking-tight">
            {secret.name}
          </h1>
          <dl
            data-private
            className="rounded-panel bg-surface flex flex-col gap-3 p-4"
          >
            {[
              {
                key: "url",
                label: "URL",
                value: secret.urls[0] ?? "",
                mono: false,
                multiline: false,
              },
              {
                key: "username",
                label: "Username",
                value: secret.username,
                mono: false,
                multiline: false,
              },
              ...secret.fields.map((field) => ({
                key: `field-${field.id}`,
                label: field.label,
                value: field.value,
                mono: field.type === "secret",
                multiline: field.value.includes("\n"),
              })),
              {
                key: "notes",
                label: "Notes",
                value: secret.notes,
                mono: false,
                multiline: true,
              },
            ]
              .filter((row) => row.value)
              .map((row) => (
                <div key={row.key} className="flex items-start gap-3">
                  <dt className="text-fg-subtle text-caption w-20 shrink-0 pt-0.5">
                    {row.label}
                  </dt>
                  <dd
                    className={cn(
                      "min-w-0 flex-1 text-sm break-all",
                      row.mono && "font-mono",
                      row.multiline && "whitespace-pre-wrap",
                    )}
                  >
                    {row.value}
                  </dd>
                  <CopyButton
                    value={row.value}
                    label={row.label.toLowerCase()}
                  />
                </div>
              ))}
          </dl>
          <p className="text-fg-muted text-sm">
            Save it in your own password manager now. This page does not show it
            again.
          </p>
        </div>
      ) : meta.available ? (
        <div className="flex flex-col items-start gap-4">
          <h1 className="font-display text-title font-medium tracking-tight">
            Someone shared a secret with you
          </h1>
          <p className="text-fg-muted">
            Opening it uses one of {meta.viewsLeft}{" "}
            {meta.viewsLeft === 1 ? "view" : "views"}. The link works until{" "}
            {formatTime(meta.expiresAt!)}.
          </p>
          {error ? <p className="text-danger text-sm">{error}</p> : null}
          <Button
            variant="primary"
            loading={pending}
            onClick={() => void show()}
          >
            Show the secret
          </Button>
        </div>
      ) : (
        <div className="flex flex-col gap-2">
          <h1 className="font-display text-title font-medium tracking-tight">
            This link no longer works
          </h1>
          <p className="text-fg-muted">
            It expired or was used up. Ask the person who sent it for a new one.
          </p>
        </div>
      )}
    </main>
  );
}
