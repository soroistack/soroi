import type { SuiteAppId } from "@soroi/suite";
import type { Platform } from "~/features/platforms/platform";
import { useEffect, useRef, useState } from "react";
import { Kbd, Modal, cn, onOpenSuiteSwitcher, useAppList } from "@soroi/ui";
import { useQuery } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { CornerDownLeft, LayoutGrid, Search } from "lucide-react";
import { PlatformMark } from "~/features/platforms/components/PlatformMark";
import { SOROI_DOMAIN } from "~/platform/suite-domain";
import { useTRPC } from "~/platform/trpc-client";

type Row =
  | { kind: "more"; id: string; name: string }
  | {
      kind: "campaign";
      id: string;
      accountId: string;
      name: string;
      platform: Platform;
      accountName: string;
    }
  | {
      kind: "app";
      id: string;
      name: string;
      job: string;
      href: string;
      logo: string;
    };

// ⌘K: jump to a campaign by name, or switch to another Soroi app.
export function CommandPalette({ pinnedApps }: { pinnedApps: SuiteAppId[] }) {
  const trpc = useTRPC();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [text, setText] = useState("");
  const [index, setIndex] = useState(0);
  // Chrome sends hover events when rows move under a still pointer. Only a real move picks a row.
  const pointer = useRef("");
  const table = useQuery({
    ...trpc.campaigns.table.queryOptions({ range: "month" }),
    enabled: open,
  });

  // A global shortcut needs a window listener.
  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (
        (event.metaKey || event.ctrlKey) &&
        !event.shiftKey &&
        !event.altKey &&
        event.key.toLowerCase() === "k"
      ) {
        event.preventDefault();
        setOpen((value) => !value);
      }
    }
    window.addEventListener("keydown", onKey);
    // The suite button in the header opens this palette, which lists the apps too.
    const stop = onOpenSuiteSwitcher(() => setOpen(true));
    return () => {
      window.removeEventListener("keydown", onKey);
      stop();
    };
  }, []);

  const words = text.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const apps = useAppList("ads", SOROI_DOMAIN, pinnedApps, words.length > 0);
  const rows: Row[] = [
    ...(table.data?.rows ?? [])
      .filter((row) =>
        words.every((word) =>
          `${row.name} ${row.accountName} ${row.kind}`
            .toLowerCase()
            .includes(word),
        ),
      )
      .slice(0, 30)
      .map((row) => ({
        kind: "campaign" as const,
        id: row.id,
        accountId: row.accountId,
        name: row.name,
        platform: row.platform,
        accountName: row.accountName,
      })),
    ...apps.links
      .filter(
        (link) =>
          !link.current &&
          words.every((word) =>
            `${link.name} ${link.job}`.toLowerCase().includes(word),
          ),
      )
      .map((link) => ({ kind: "app" as const, ...link })),
    ...(apps.folded
      ? [{ kind: "more" as const, id: "more", name: "More apps" }]
      : []),
  ];
  const at = Math.min(index, rows.length - 1);

  function close() {
    setOpen(false);
    setText("");
    setIndex(0);
    apps.setExpanded(false);
  }

  function choose(row: Row) {
    if (row.kind === "more") return apps.setExpanded(true);
    close();
    if (row.kind === "campaign") {
      void navigate({
        to: "/c/$accountId/$campaignId",
        params: { accountId: row.accountId, campaignId: row.id },
      });
    } else {
      window.location.assign(row.href);
    }
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="rounded-control bg-raised/60 text-fg-subtle hover:text-fg flex h-8 cursor-pointer items-center gap-2 pr-1.5 pl-2.5 text-sm transition-colors"
      >
        <Search className="size-3.5" />
        <span className="hidden sm:inline md:hidden xl:inline">
          Find a campaign
        </span>
        <Kbd>⌘K</Kbd>
      </button>
      {open ? (
        <Modal title="Find a campaign" onClose={close}>
          <input
            autoFocus
            value={text}
            onChange={(event) => {
              setText(event.target.value);
              setIndex(0);
            }}
            onKeyDown={(event) => {
              if (event.key === "ArrowDown") {
                event.preventDefault();
                setIndex((value) => Math.min(value + 1, rows.length - 1));
              } else if (event.key === "ArrowUp") {
                event.preventDefault();
                setIndex((value) => Math.max(value - 1, 0));
              } else if (event.key === "Enter" && rows[at]) {
                event.preventDefault();
                choose(rows[at]);
              }
            }}
            placeholder="Campaign or app"
            aria-label="Search campaigns"
            className="border-line-strong focus-visible:border-accent/70 h-11 w-full rounded-none border-0 border-b bg-transparent px-1 text-base outline-none"
          />
          <ul className="-mx-2 flex max-h-96 flex-col overflow-y-auto">
            {table.isPending ? (
              <li className="text-fg-subtle px-3 py-2 text-sm">Loading…</li>
            ) : null}
            {rows.map((row, i) => (
              <li key={`${row.kind}:${row.id}`}>
                <button
                  type="button"
                  onMouseMove={(event) => {
                    const where = `${event.screenX},${event.screenY}`;
                    if (where === pointer.current) return;
                    pointer.current = where;
                    setIndex(i);
                  }}
                  onClick={() => choose(row)}
                  className={cn(
                    "rounded-control flex w-full cursor-pointer items-center gap-3 px-3 py-2 text-left",
                    i === at && "bg-raised",
                  )}
                >
                  {row.kind === "campaign" ? (
                    <PlatformMark platform={row.platform} />
                  ) : row.kind === "more" ? (
                    <LayoutGrid className="text-fg-subtle size-4 shrink-0" />
                  ) : (
                    <img src={row.logo} alt="" className="size-5 rounded-md" />
                  )}
                  <span className="flex min-w-0 flex-1 flex-col">
                    <span className="truncate text-sm font-medium">
                      {row.name}
                    </span>
                    {row.kind === "more" ? null : (
                      <span className="text-fg-subtle text-caption truncate">
                        {row.kind === "campaign" ? row.accountName : row.job}
                      </span>
                    )}
                  </span>
                  {i === at ? (
                    <CornerDownLeft className="text-fg-subtle size-3.5" />
                  ) : null}
                </button>
              </li>
            ))}
          </ul>
          <p className="text-fg-subtle text-caption flex flex-wrap gap-x-4 gap-y-1">
            <span>
              <Kbd>↑</Kbd> <Kbd>↓</Kbd> move
            </span>
            <span>
              <Kbd>Enter</Kbd> open
            </span>
            <span>Type an app name to switch apps.</span>
          </p>
        </Modal>
      ) : null}
    </>
  );
}
