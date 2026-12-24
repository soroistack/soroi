import type { SuiteAppId } from "@soroi/suite";
import { useEffect, useState } from "react";
import { onOpenSuiteSwitcher, useAppList } from "@soroi/ui";
import { Kbd, Modal, cn } from "@soroi/ui";
import { useNavigate } from "@tanstack/react-router";
import { CornerDownLeft, LayoutGrid, Search } from "lucide-react";
import { toast } from "sonner";
import { KindIcon } from "~/features/items/components/KindIcon";
import { primaryValue } from "~/features/items/item-kinds";
import { useOpenItems } from "~/features/items/use-open-items";
import { SOROI_DOMAIN } from "~/platform/suite-domain";
import { trpcClient } from "~/platform/trpc-client";
import { copySecret } from "~/ui/copy-secret";

// ⌘K: find an item in any vault you can open. Enter copies its value, Shift+Enter opens it.
// Names are encrypted, so the search runs in this browser and needs the keys unlocked.
// The other Soroi apps follow the items, so ⌘K also switches apps.
export function CommandPalette({ pinnedApps }: { pinnedApps: SuiteAppId[] }) {
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [text, setText] = useState("");
  const [index, setIndex] = useState(0);
  const search = useOpenItems(open);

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

  const words = text.toLowerCase().split(/\s+/).filter(Boolean);
  const results = search.items
    .filter((row) => {
      const haystack =
        `${row.data.name} ${row.data.username} ${row.data.urls.join(" ")} ${row.vaultName}`.toLowerCase();
      return words.every((word) => haystack.includes(word));
    })
    .slice(0, 50);
  const list = useAppList(
    "secrets",
    SOROI_DOMAIN,
    pinnedApps,
    words.length > 0,
  );
  const apps = list.links.filter(
    (link) =>
      !link.current &&
      words.every((word) =>
        `${link.name} ${link.job}`.toLowerCase().includes(word),
      ),
  );
  const total = results.length + apps.length + (list.folded ? 1 : 0);
  const at = Math.min(index, total - 1);
  const selected = at < results.length ? results[at] : undefined;
  const selectedApp =
    at >= results.length ? apps[at - results.length] : undefined;
  const moreSelected = list.folded && at === total - 1;

  function close() {
    setOpen(false);
    setText("");
    setIndex(0);
    list.setExpanded(false);
  }

  function copy(row: (typeof results)[number]) {
    trpcClient.e2e.items.opened
      .mutate({ itemId: row.row.id, how: "copy" })
      .catch(() => undefined);
    copySecret(primaryValue(row.data)).then(
      () =>
        toast.success(`Copied ${row.data.name}. The clipboard clears in 30 s.`),
      () => toast.error("Could not copy."),
    );
    close();
  }

  function openRow(row: (typeof results)[number]) {
    close();
    if (row.vault.kind === "personal") {
      void navigate({ to: "/personal", hash: `item-${row.row.id}` });
      return;
    }
    void navigate({
      to: "/p/$projectId",
      params: { projectId: row.vault.id },
      hash: `item-${row.row.id}`,
    });
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="rounded-control border-line-strong bg-raised/50 text-fg-subtle hover:text-fg flex h-8 cursor-pointer items-center gap-2 border pr-1.5 pl-2.5 text-sm transition-colors"
      >
        <Search className="size-3.5" />
        <span className="hidden sm:inline">Find an item</span>
        <Kbd>⌘K</Kbd>
      </button>
      {open ? (
        <Modal title="Find an item" onClose={close}>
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
                setIndex((value) => Math.min(value + 1, total - 1));
              } else if (event.key === "ArrowUp") {
                event.preventDefault();
                setIndex((value) => Math.max(value - 1, 0));
              } else if (event.key === "Enter" && moreSelected) {
                event.preventDefault();
                list.setExpanded(true);
              } else if (event.key === "Enter" && selectedApp) {
                event.preventDefault();
                window.location.assign(selectedApp.href);
              } else if (event.key === "Enter" && selected) {
                event.preventDefault();
                if (event.shiftKey) openRow(selected);
                else copy(selected);
              }
            }}
            placeholder="Item, vault or app"
            aria-label="Search items"
            className="border-line-strong focus-visible:border-accent/70 h-11 w-full rounded-none border-0 border-b bg-transparent px-1 text-base outline-none"
          />
          <ul
            data-private
            className="-mx-2 flex max-h-96 flex-col overflow-y-auto"
          >
            {search.locked ? (
              <li className="text-fg-subtle px-3 py-2 text-sm">
                Unlock Secrets to search your items.
              </li>
            ) : search.loading ? (
              <li className="text-fg-subtle px-3 py-2 text-sm">Loading…</li>
            ) : results.length === 0 && words.length > 0 ? (
              <li className="text-fg-subtle px-3 py-2 text-sm">
                No items match.
              </li>
            ) : (
              results.map((row) => (
                <li key={row.row.id}>
                  <button
                    type="button"
                    onMouseEnter={() => setIndex(results.indexOf(row))}
                    onClick={(event) =>
                      event.shiftKey ? openRow(row) : copy(row)
                    }
                    className={cn(
                      "rounded-control flex w-full cursor-pointer items-center gap-3 px-3 py-2 text-left",
                      row === selected && "bg-raised",
                    )}
                  >
                    <KindIcon kind={row.data.kind} />
                    <span className="flex min-w-0 flex-1 flex-col">
                      <span className="truncate text-sm font-medium">
                        {row.data.name}
                      </span>
                      <span className="text-fg-subtle text-caption truncate">
                        {row.vaultName}
                        {row.data.username ? ` · ${row.data.username}` : ""}
                      </span>
                    </span>
                    {row === selected ? (
                      <CornerDownLeft className="text-fg-subtle size-3.5" />
                    ) : null}
                  </button>
                </li>
              ))
            )}
            {apps.length > 0 ? (
              <li className="text-fg-subtle text-caption px-3 pt-3 pb-1">
                Soroi apps
              </li>
            ) : null}
            {apps.map((link, i) => (
              <li key={link.id}>
                <a
                  href={link.href}
                  onMouseEnter={() => setIndex(results.length + i)}
                  className={cn(
                    "rounded-control flex w-full items-center gap-3 px-3 py-2",
                    link === selectedApp && "bg-raised",
                  )}
                >
                  <img src={link.logo} alt="" className="size-5 rounded-md" />
                  <span className="truncate text-sm font-medium">
                    {link.name}
                  </span>
                  <span className="text-fg-subtle text-caption truncate">
                    {link.job}
                  </span>
                </a>
              </li>
            ))}
            {list.folded ? (
              <li>
                <button
                  type="button"
                  onMouseEnter={() => setIndex(total - 1)}
                  onClick={() => list.setExpanded(true)}
                  className={cn(
                    "rounded-control flex w-full cursor-pointer items-center gap-3 px-3 py-2 text-left text-sm font-medium",
                    moreSelected && "bg-raised",
                  )}
                >
                  <LayoutGrid className="text-fg-subtle size-5 p-0.5" />
                  More apps
                </button>
              </li>
            ) : null}
          </ul>
          <p className="text-fg-subtle text-caption flex flex-wrap gap-x-4 gap-y-1">
            <span>
              <Kbd>Enter</Kbd> copy the value
            </span>
            <span>
              <Kbd>Shift</Kbd> <Kbd>Enter</Kbd> open
            </span>
            <span>Every copy is logged.</span>
          </p>
        </Modal>
      ) : null}
    </>
  );
}
