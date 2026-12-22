import type { SuiteAppId } from "@soroi/suite";
import type { LucideIcon } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { cn, Kbd, Modal, onOpenSuiteSwitcher, useAppList } from "@soroi/ui";
import { useNavigate } from "@tanstack/react-router";
import { CornerDownLeft, LayoutGrid, Search } from "lucide-react";
import { HIDDEN_PAGES, NAV_ITEMS } from "~/features/shell/nav-items";
import { SOROI_DOMAIN } from "~/platform/suite-domain";

type Row =
  | { kind: "more"; id: string; label: string }
  | { kind: "go"; id: string; label: string; icon: LucideIcon; to: string }
  | {
      kind: "app";
      id: string;
      name: string;
      job: string;
      href: string;
      logo: string;
    };

const actions: Extract<Row, { kind: "go" }>[] = [
  ...[...NAV_ITEMS, ...HIDDEN_PAGES].map((item) => ({
    kind: "go" as const,
    id: item.to,
    label: item.label,
    icon: item.icon,
    to: item.to,
  })),
  { kind: "go", id: "search", label: "Search", icon: Search, to: "/search" },
];

// ⌘K: go to a page, or switch to another Soroi app.
export function CommandPalette({ pinnedApps }: { pinnedApps: SuiteAppId[] }) {
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [text, setText] = useState("");
  const [index, setIndex] = useState(0);
  // Chrome sends hover events when rows move under a still pointer. Only a real move picks a row.
  const pointer = useRef("");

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
  const matches = (value: string) =>
    words.every((word) => value.toLowerCase().includes(word));
  const apps = useAppList("photos", SOROI_DOMAIN, pinnedApps, words.length > 0);
  const rows: Row[] = [
    ...actions.filter((row) => matches(row.label)),
    ...apps.links
      .filter((link) => !link.current && matches(`${link.name} ${link.job}`))
      .map((link) => ({ kind: "app" as const, ...link })),
    ...(apps.folded
      ? [{ kind: "more" as const, id: "more", label: "More apps" }]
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
    if (row.kind === "go") {
      void navigate({ to: row.to });
    } else {
      window.location.assign(row.href);
    }
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="rounded-control border-line-strong bg-raised/50 text-fg-subtle hover:text-fg flex h-8 cursor-pointer items-center gap-2 border pr-1.5 pl-2.5 text-sm transition-colors"
      >
        <Search className="size-3.5" />
        <span className="hidden sm:inline">Go to</span>
        <Kbd>⌘K</Kbd>
      </button>
      {open ? (
        <Modal title="Go to" onClose={close}>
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
            placeholder="Page or app"
            aria-label="Search pages and apps"
            className="border-line-strong focus-visible:border-accent/70 h-11 w-full rounded-none border-0 border-b bg-transparent px-1 text-base outline-none"
          />
          <ul className="-mx-2 flex max-h-96 flex-col overflow-y-auto">
            {rows.map((row, i) => (
              <li key={row.id}>
                <button
                  type="button"
                  onMouseMove={(event) => {
                    const spot = `${event.screenX},${event.screenY}`;
                    if (spot === pointer.current) return;
                    pointer.current = spot;
                    setIndex(i);
                  }}
                  onClick={() => choose(row)}
                  className={cn(
                    "rounded-control flex w-full cursor-pointer items-center gap-3 px-3 py-2 text-left",
                    i === at && "bg-raised",
                  )}
                >
                  {row.kind === "go" ? (
                    <row.icon className="text-fg-subtle size-4 shrink-0" />
                  ) : row.kind === "more" ? (
                    <LayoutGrid className="text-fg-subtle size-4 shrink-0" />
                  ) : (
                    <img src={row.logo} alt="" className="size-5 rounded-md" />
                  )}
                  <span className="flex min-w-0 flex-1 flex-col">
                    <span className="truncate text-sm font-medium">
                      {row.kind === "app" ? row.name : row.label}
                    </span>
                    {row.kind === "app" ? (
                      <span className="text-fg-subtle text-caption truncate">
                        {row.job}
                      </span>
                    ) : null}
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
              <Kbd>/</Kbd> search
            </span>
            <span>
              <Kbd>←</Kbd> <Kbd>→</Kbd> next photo
            </span>
            <span>
              <Kbd>F</Kbd> favorite
            </span>
            <span>
              <Kbd>I</Kbd> info
            </span>
            <span>
              <Kbd>Del</Kbd> trash
            </span>
          </p>
        </Modal>
      ) : null}
    </>
  );
}
