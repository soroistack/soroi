import type { LucideIcon } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { suiteLinks } from "@soroi/suite";
import { cn, Kbd, Modal, onOpenSuiteSwitcher } from "@soroi/ui";
import { useSuspenseQuery } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import {
  ArrowLeft,
  AtSign,
  CornerDownLeft,
  Hash,
  List,
  MessageCircle,
  Search,
  Smile,
  User,
  UserPlus,
  Users,
} from "lucide-react";
import { useMembers } from "~/features/members/components/use-members";
import { useSpace } from "~/features/personal/components/space-context";
import { useRoomLink } from "~/features/personal/components/use-room-link";
import { useSpaceApi } from "~/features/personal/components/use-space-api";
import { useSession } from "~/features/session/components/use-session";
import { SOROI_DOMAIN } from "~/platform/suite-domain";

type PageRow = {
  kind: "page";
  id: string;
  label: string;
  icon: LucideIcon;
  to: string;
};

type Row =
  | PageRow
  | { kind: "channel"; id: string; label: string; icon: LucideIcon }
  | {
      kind: "app";
      id: string;
      name: string;
      job: string;
      href: string;
      logo: string;
    };

const workspacePages: PageRow[] = [
  {
    kind: "page",
    id: "activity",
    label: "Activity",
    icon: AtSign,
    to: "/activity",
  },
  {
    kind: "page",
    id: "channels",
    label: "All channels",
    icon: List,
    to: "/channels",
  },
  { kind: "page", id: "emojis", label: "Emojis", icon: Smile, to: "/emojis" },
  {
    kind: "page",
    id: "personal",
    label: "Personal chats",
    icon: MessageCircle,
    to: "/personal",
  },
];

const personalPages: PageRow[] = [
  {
    kind: "page",
    id: "personal",
    label: "People and requests",
    icon: UserPlus,
    to: "/personal",
  },
  {
    kind: "page",
    id: "activity",
    label: "Activity",
    icon: AtSign,
    to: "/personal/activity",
  },
];

// ⌘K: jump to a channel, a direct message or a page, or switch to another Soroi app.
export function CommandPalette() {
  const trpc = useSpaceApi();
  const navigate = useNavigate();
  const space = useSpace();
  const roomLink = useRoomLink();
  const { workspace } = useSession();
  const { data } = useSuspenseQuery(trpc.channels.sidebar.queryOptions());
  const { nameOf } = useMembers();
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
    const stopListening = onOpenSuiteSwitcher(() => setOpen(true));
    return () => {
      window.removeEventListener("keydown", onKey);
      stopListening();
    };
  }, []);

  const words = text.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const matches = (value: string) =>
    words.every((word) => value.toLowerCase().includes(word));
  const rows: Row[] = [
    ...data.channels.map((item) => ({
      kind: "channel" as const,
      id: item.id,
      label: `#${item.name}`,
      icon: Hash,
    })),
    ...data.directs.map((item) => ({
      kind: "channel" as const,
      id: item.id,
      label:
        item.kind === "group"
          ? (item.name ?? "")
          : item.people.map(nameOf).join(", "),
      icon: item.kind === "group" ? Users : User,
    })),
    ...(space === "personal" ? personalPages : workspacePages),
    ...(space === "personal" && workspace
      ? [
          {
            kind: "page" as const,
            id: "workspace",
            label: workspace.name,
            icon: ArrowLeft,
            to: "/" as const,
          },
        ]
      : []),
  ].filter((row) => matches(row.label));
  const apps = suiteLinks("chat", SOROI_DOMAIN)
    .filter(
      (link) =>
        !link.current &&
        words.length > 0 &&
        matches(`${link.name} ${link.job}`),
    )
    .map((link) => ({ kind: "app" as const, ...link }));
  const all: Row[] = [...rows, ...apps];
  const at = Math.min(index, all.length - 1);

  function close() {
    setOpen(false);
    setText("");
    setIndex(0);
  }

  function choose(row: Row) {
    close();
    if (row.kind === "channel") void navigate(roomLink(row.id));
    else if (row.kind === "page") void navigate({ to: row.to });
    else window.location.assign(row.href);
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="rounded-control bg-raised/50 text-fg-subtle hover:text-fg flex h-8 cursor-pointer items-center gap-2 pr-1.5 pl-2.5 text-sm transition-colors"
      >
        <Search className="size-3.5" />
        <span className="hidden sm:inline">Jump to</span>
        <Kbd>⌘K</Kbd>
      </button>
      {open ? (
        <Modal title="Jump to" onClose={close}>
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
                setIndex((value) => Math.min(value + 1, all.length - 1));
              } else if (event.key === "ArrowUp") {
                event.preventDefault();
                setIndex((value) => Math.max(value - 1, 0));
              } else if (event.key === "Enter" && all[at]) {
                event.preventDefault();
                choose(all[at]);
              }
            }}
            placeholder="Channel, person or app"
            aria-label="Search channels, people and apps"
            className="border-line-strong focus-visible:border-accent/70 h-11 w-full rounded-none border-0 border-b bg-transparent px-1 text-base outline-none"
          />
          <ul className="-mx-2 flex max-h-96 flex-col overflow-y-auto">
            {all.map((row, i) => (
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
                  {row.kind === "app" ? (
                    <img src={row.logo} alt="" className="size-5 rounded-md" />
                  ) : (
                    <row.icon className="text-fg-subtle size-4 shrink-0" />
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
        </Modal>
      ) : null}
    </>
  );
}
