import type { SuiteAppId } from "@soroi/suite";
import type { LucideIcon } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import {
  cn,
  Kbd,
  Modal,
  onOpenSuiteSwitcher,
  useAppList,
  useFindShortcut,
} from "@soroi/ui";
import { useQuery } from "@tanstack/react-query";
import { useNavigate, useRouterState } from "@tanstack/react-router";
import { CornerDownLeft, LayoutGrid, Search, Video } from "lucide-react";
import { meetingTitle } from "~/features/meetings/meeting-input";
import { SOROI_DOMAIN } from "~/platform/suite-domain";
import { useTRPC } from "~/platform/trpc-client";

type Row =
  | { kind: "more"; id: string; label: string }
  | { kind: "action"; id: string; label: string; icon: LucideIcon; to: string }
  | { kind: "meeting"; id: string; label: string; code: string }
  | {
      kind: "app";
      id: string;
      name: string;
      job: string;
      href: string;
      logo: string;
    };

const ACTIONS: Extract<Row, { kind: "action" }>[] = [
  {
    kind: "action",
    id: "meetings",
    label: "Meetings",
    icon: Video,
    to: "/",
  },
];

// ⌘K: open a meeting, or switch to another Soroi app.
export function CommandPalette({ pinnedApps }: { pinnedApps: SuiteAppId[] }) {
  const trpc = useTRPC();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const pathname = useRouterState({
    select: (state) => state.location.pathname,
  });
  // Ctrl+F on the list of meetings opens this search in place of the browser find bar.
  useFindShortcut(() => setOpen(true), pathname === "/");
  const [text, setText] = useState("");
  const [index, setIndex] = useState(0);
  // Chrome sends hover events when rows move under a still pointer. Only a real move picks a row.
  const pointer = useRef("");
  const meetings = useQuery({
    ...trpc.meetings.list.queryOptions(),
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
    const stopListening = onOpenSuiteSwitcher(() => setOpen(true));
    return () => {
      window.removeEventListener("keydown", onKey);
      stopListening();
    };
  }, []);

  const words = text.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const matches = (value: string) =>
    words.every((word) => value.toLowerCase().includes(word));
  const apps = useAppList("meet", SOROI_DOMAIN, pinnedApps, words.length > 0);
  const rows: Row[] = [
    ...ACTIONS.filter((row) => matches(row.label)),
    ...[...(meetings.data?.upcoming ?? []), ...(meetings.data?.recent ?? [])]
      .filter(
        (item) =>
          words.length > 0 && matches(`${meetingTitle(item)} ${item.code}`),
      )
      .slice(0, 8)
      .map((item) => ({
        kind: "meeting" as const,
        id: item.id,
        label: meetingTitle(item),
        code: item.code,
      })),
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
    if (row.kind === "action") void navigate({ to: row.to });
    else if (row.kind === "meeting")
      void navigate({ to: "/$code", params: { code: row.code } });
    else window.location.assign(row.href);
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
            placeholder="Meeting or app"
            aria-label="Search meetings and apps"
            className="border-line-strong focus-visible:border-accent/70 h-11 w-full rounded-none border-0 border-b bg-transparent px-1 text-base outline-none"
          />
          <ul className="-mx-2 flex max-h-96 flex-col overflow-y-auto">
            {rows.map((row, i) => (
              <li key={`${row.kind}-${row.id}`}>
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
                  {row.kind === "action" ? (
                    <row.icon className="text-fg-subtle size-4 shrink-0" />
                  ) : row.kind === "meeting" ? (
                    <Video className="text-fg-subtle size-4 shrink-0" />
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
          <p className="text-fg-subtle text-caption">
            Type a meeting title or code to join it.
          </p>
        </Modal>
      ) : null}
    </>
  );
}
