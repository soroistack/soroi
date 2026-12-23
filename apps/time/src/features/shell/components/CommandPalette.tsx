import type { SuiteAppId } from "@soroi/suite";
import type { LucideIcon } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { cn, Kbd, Modal, onOpenSuiteSwitcher, useAppList } from "@soroi/ui";
import { useMutation, useQuery } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import {
  CornerDownLeft,
  FileDown,
  FolderKanban,
  MessageCircleQuestion,
  Play,
  LayoutGrid,
  Search,
  Sparkles,
  Square,
  Timer,
  Users,
} from "lucide-react";
import { toast } from "sonner";
import { useRefresh } from "~/features/entries/components/use-refresh";
import { ProjectDot } from "~/features/projects/components/ProjectDot";
import { useProjects } from "~/features/projects/components/use-projects";
import { useSession } from "~/features/session/components/use-session";
import { SOROI_DOMAIN } from "~/platform/suite-domain";
import { useTRPC } from "~/platform/trpc-client";

type Row =
  | { kind: "more"; id: string; label: string }
  | {
      kind: "action";
      id: string;
      label: string;
      icon: LucideIcon;
      run: () => void;
    }
  | { kind: "project"; id: string; label: string; color: string }
  | {
      kind: "app";
      id: string;
      name: string;
      job: string;
      href: string;
      logo: string;
    };

// ⌘K: start or stop the timer, start it on a project, open a page, or switch to another Soroi app.
export function CommandPalette({ pinnedApps }: { pinnedApps: SuiteAppId[] }) {
  const trpc = useTRPC();
  const navigate = useNavigate();
  const refresh = useRefresh();
  const { isAdmin } = useSession();
  const { projects } = useProjects();
  const [open, setOpen] = useState(false);
  const [text, setText] = useState("");
  const [index, setIndex] = useState(0);
  // Chrome sends hover events when rows move under a still pointer. Only a real move picks a row.
  const pointer = useRef("");
  const timer = useQuery({
    ...trpc.entries.timer.queryOptions(),
    enabled: open,
  });
  const onError = (error: { message: string }) => toast.error(error.message);
  const start = useMutation(
    trpc.entries.start.mutationOptions({ onSuccess: refresh, onError }),
  );
  const stop = useMutation(
    trpc.entries.stop.mutationOptions({ onSuccess: refresh, onError }),
  );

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
  const go = (to: string) => () => void navigate({ to });
  const running = timer.data?.running ?? null;
  const actions: Extract<Row, { kind: "action" }>[] = [
    running
      ? {
          kind: "action",
          id: "stop",
          label: "Stop the timer",
          icon: Square,
          run: () => stop.mutate(),
        }
      : {
          kind: "action",
          id: "start",
          label: "Start a timer",
          icon: Play,
          run: () => start.mutate({}),
        },
    {
      kind: "action",
      id: "timer",
      label: "Timer and week",
      icon: Timer,
      run: go("/"),
    },
    ...(isAdmin
      ? ([
          {
            kind: "action",
            id: "team",
            label: "Team",
            icon: Users,
            run: go("/team"),
          },
          {
            kind: "action",
            id: "export",
            label: "Export hours",
            icon: FileDown,
            run: go("/export"),
          },
          {
            kind: "action",
            id: "cleanup",
            label: "Clean up",
            icon: Sparkles,
            run: go("/cleanup"),
          },
        ] as const)
      : []),
    {
      kind: "action",
      id: "projects",
      label: "Projects",
      icon: FolderKanban,
      run: go("/projects"),
    },
    {
      kind: "action",
      id: "questions",
      label: "Questions",
      icon: MessageCircleQuestion,
      run: go("/questions"),
    },
  ];
  const apps = useAppList("time", SOROI_DOMAIN, pinnedApps, words.length > 0);
  const rows: Row[] = [
    ...actions.filter((row) => matches(row.label)),
    ...projects
      .filter(
        (item) =>
          !item.archived &&
          words.length > 0 &&
          matches(`${item.name} ${item.clientName ?? ""}`),
      )
      .slice(0, 8)
      .map((item) => ({
        kind: "project" as const,
        id: item.id,
        label: item.name,
        color: item.color,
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
    if (row.kind === "action") row.run();
    else if (row.kind === "project") start.mutate({ projectId: row.id });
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
            placeholder="Page, project or app"
            aria-label="Search pages, projects and apps"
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
                  ) : row.kind === "project" ? (
                    <span className="grid size-4 place-items-center">
                      <ProjectDot color={row.color} />
                    </span>
                  ) : row.kind === "more" ? (
                    <LayoutGrid className="text-fg-subtle size-4 shrink-0" />
                  ) : (
                    <img src={row.logo} alt="" className="size-5 rounded-md" />
                  )}
                  <span className="flex min-w-0 flex-1 flex-col">
                    <span className="truncate text-sm font-medium">
                      {row.kind === "app"
                        ? row.name
                        : row.kind === "project"
                          ? `Start on ${row.label}`
                          : row.label}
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
            Type a project name to start a timer on it.
          </p>
        </Modal>
      ) : null}
    </>
  );
}
