import type { ItemData } from "@soroi/secrets-crypto";
import { useState } from "react";
import { Button, cn, inputClasses } from "@soroi/ui";
import { ShareVisitor } from "~/features/landing/components/ShareVisitor";
import { invoices } from "~/features/landing/demo-team";
import { FIRST_LINK } from "~/features/landing/first-box";
import { openShare, sealShare } from "~/features/shares/open-share";
import {
  SHARE_HOUR_LABELS,
  SHARE_HOURS,
} from "~/features/shares/share-options";

const VIEWS = [1, 3, 5] as const;

interface Link {
  shareId: string;
  key: string;
  // null after the last view, like on the server.
  sealed: string | null;
  viewsLeft: number;
  // null for the first link, which is made on the server and starts when the page is open.
  expiresAt: Date | null;
}

// Both ends of a share link. It seals and opens with the same code as the app, only the server is missing.
export function ShareDemo() {
  const [hours, setHours] = useState<(typeof SHARE_HOURS)[number]>(24);
  const [views, setViews] = useState<number>(3);
  const [link, setLink] = useState<Link>({
    ...FIRST_LINK,
    viewsLeft: 3,
    expiresAt: null,
  });
  const [opened, setOpened] = useState<ItemData | null>(null);

  function create() {
    setOpened(null);
    setLink({
      ...sealShare(invoices),
      viewsLeft: views,
      expiresAt: new Date(Date.now() + hours * 3_600_000),
    });
  }

  function open() {
    if (!link.sealed) return;
    setOpened(openShare(link.sealed, link.key, link.shareId));
    const viewsLeft = link.viewsLeft - 1;
    setLink({ ...link, viewsLeft, sealed: viewsLeft ? link.sealed : null });
  }

  return (
    <div className="secrets-panel rounded-panel flex flex-col gap-5 p-4 sm:p-6">
      <div className="flex flex-col gap-4">
        <p className="font-display text-base font-medium tracking-tight">
          Share {invoices.name}
        </p>
        <div className="flex flex-wrap items-end gap-3">
          <label className="flex min-w-28 flex-1 flex-col gap-1.5">
            <span className="text-sm font-medium">Expires after</span>
            <select
              value={hours}
              onChange={(event) =>
                setHours(
                  Number(event.target.value) as (typeof SHARE_HOURS)[number],
                )
              }
              className={cn(inputClasses, "h-10")}
            >
              {SHARE_HOURS.map((value) => (
                <option key={value} value={value}>
                  {SHARE_HOUR_LABELS[value]}
                </option>
              ))}
            </select>
          </label>
          <label className="flex min-w-28 flex-1 flex-col gap-1.5">
            <span className="text-sm font-medium">Views</span>
            <select
              value={views}
              onChange={(event) => setViews(Number(event.target.value))}
              className={cn(inputClasses, "h-10")}
            >
              {VIEWS.map((value) => (
                <option key={value} value={value}>
                  {value === 1 ? "1 view" : `${value} views`}
                </option>
              ))}
            </select>
          </label>
          <Button variant="primary" onClick={create} className="max-sm:w-full">
            Create link
          </Button>
        </div>
      </div>
      <ShareVisitor link={link} opened={opened} onOpen={open} />
    </div>
  );
}
