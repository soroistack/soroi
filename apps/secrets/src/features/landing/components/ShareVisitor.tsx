import type { ItemData } from "@soroi/secrets-crypto";
import { useState } from "react";
import { Button } from "@soroi/ui";
import { primaryValue } from "~/features/items/item-kinds";
import { formatTime } from "~/ui/format-time";
import { useIsClient } from "~/ui/use-is-client";

const TITLE = "font-display text-lg font-medium tracking-tight";

// What the person with the link sees. The texts are the ones of the share page.
export function ShareVisitor({
  link,
  opened,
  onOpen,
}: {
  link: {
    shareId: string;
    key: string;
    viewsLeft: number;
    expiresAt: Date | null;
  };
  opened: ItemData | null;
  onOpen: () => void;
}) {
  const isClient = useIsClient();
  const [dayFromNow] = useState(() => new Date(Date.now() + 86_400_000));
  return (
    <div aria-live="polite" className="flex min-h-64 flex-col gap-5">
      <p className="rounded-control bg-raised text-fg-subtle flex h-10 items-center overflow-hidden px-3 font-mono text-xs whitespace-nowrap">
        <span className="min-w-0 truncate">/s/{link.shareId}</span>
        <span className="text-accent font-semibold">
          #{link.key.slice(0, 14)}…
        </span>
      </p>
      {opened ? (
        <div
          key={link.viewsLeft}
          className="secrets-arrive flex flex-col gap-3"
        >
          <p className={TITLE}>{opened.name}</p>
          <dl className="flex flex-col gap-2 text-sm">
            <div className="flex gap-3">
              <dt className="text-fg-subtle text-caption w-20">Username</dt>
              <dd>{opened.username}</dd>
            </div>
            <div className="flex gap-3">
              <dt className="text-fg-subtle text-caption w-20">Password</dt>
              <dd className="font-mono">{primaryValue(opened)}</dd>
            </div>
          </dl>
          {link.viewsLeft > 0 ? (
            <Button className="mt-2 self-start" onClick={onOpen}>
              Open it again, {link.viewsLeft} left
            </Button>
          ) : (
            <p className="text-fg-muted pt-2">
              That was the last view. This link no longer works.
            </p>
          )}
        </div>
      ) : (
        <div
          key={link.shareId}
          className="secrets-arrive flex flex-col items-start gap-3"
        >
          <p className={TITLE}>Someone shared a secret with you</p>
          <p className="text-fg-muted">
            Opening it uses one of {link.viewsLeft}{" "}
            {link.viewsLeft === 1 ? "view" : "views"}. The link works until{" "}
            <span className={isClient ? undefined : "invisible"}>
              {isClient
                ? formatTime(link.expiresAt ?? dayFromNow)
                : "24 Dec 2026, 16:05"}
              .
            </span>
          </p>
          <Button className="mt-2" onClick={onOpen}>
            Show the secret
          </Button>
        </div>
      )}
    </div>
  );
}
