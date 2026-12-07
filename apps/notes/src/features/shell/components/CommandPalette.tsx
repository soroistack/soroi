import type { PagePlan } from "~/features/pages/plan";
import { useEffect, useRef, useState } from "react";
import { suiteLinks } from "@soroi/suite";
import { onOpenSuiteSwitcher } from "@soroi/ui";
import { Kbd, Modal, cn } from "@soroi/ui";
import {
  keepPreviousData,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { useNavigate, useRouteContext } from "@tanstack/react-router";
import {
  Circle,
  CircleCheck,
  CornerDownLeft,
  FileText,
  ListPlus,
  Plus,
  Search,
} from "lucide-react";
import { toast } from "sonner";
import { pageTitle, putInList } from "~/features/pages/page-cache";
import { dueLabel, parseQuickTask, todayIn } from "~/features/tasks/tasks";
import { SOROI_DOMAIN } from "~/platform/suite-domain";
import { useTRPC } from "~/platform/trpc-client";

type Row =
  | {
      kind: "page";
      id: string;
      title: string;
      snippet: string | null;
      task: "open" | "done" | null;
    }
  | { kind: "create"; title: string }
  | { kind: "task"; title: string; date: string | null }
  | {
      kind: "app";
      id: string;
      name: string;
      job: string;
      href: string;
      logo: string;
    };

// ⌘K: jump to a page by title or text, create a page or a task, or switch to another Soroi app.
export function CommandPalette() {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const { session } = useRouteContext({ from: "/_app" });
  const [open, setOpen] = useState(false);
  const [text, setText] = useState("");
  const [index, setIndex] = useState(0);
  // Chrome sends hover events when rows move under a still pointer. Only a real move picks a row.
  const pointer = useRef("");
  const query = text.trim();
  const list = useQuery({ ...trpc.pages.list.queryOptions(), enabled: open });
  const search = useQuery({
    ...trpc.pages.search.queryOptions({ query }),
    enabled: open && query.length >= 2,
    placeholderData: keepPreviousData,
  });
  const create = useMutation(
    trpc.pages.create.mutationOptions({
      onSuccess: (created) => {
        putInList(queryClient, trpc, created);
        void navigate({ to: "/p/$pageId", params: { pageId: created.id } });
      },
      onError: (error) => toast.error(error.message),
    }),
  );
  const addTask = useMutation(
    trpc.pages.create.mutationOptions({
      onSuccess: (created) => {
        putInList(queryClient, trpc, created);
        toast(`Added to Tasks: ${pageTitle(created.title)}`);
      },
      onError: (error) => toast.error(error.message),
    }),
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
    const stop = onOpenSuiteSwitcher(() => setOpen(true));
    return () => {
      window.removeEventListener("keydown", onKey);
      stop();
    };
  }, []);

  const taskState = (plan: PagePlan | null) =>
    plan?.done === true
      ? ("done" as const)
      : plan?.done === false
        ? ("open" as const)
        : null;
  const today = todayIn(session.timeZone);
  const quickTask = parseQuickTask(query, today);
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  const byTitle = (list.data?.pages ?? []).filter((row) =>
    words.every((word) => row.title.toLowerCase().includes(word)),
  );
  const seen = new Set(byTitle.map((row) => row.id));
  const byText = query.length >= 2 ? (search.data ?? []) : [];
  const rows: Row[] = [
    ...byTitle.slice(0, 30).map((row) => ({
      kind: "page" as const,
      id: row.id,
      title: row.title,
      snippet: null,
      task: taskState(row.plan),
    })),
    ...byText
      .filter((row) => !seen.has(row.id))
      .map((row) => ({
        kind: "page" as const,
        id: row.id,
        title: row.title,
        snippet: row.snippet,
        task: taskState(row.plan),
      })),
    // Hidden while the text search runs, so a quick Enter opens a match instead of creating a page.
    ...(query && !(query.length >= 2 && search.isFetching)
      ? [
          { kind: "create" as const, title: query },
          {
            kind: "task" as const,
            title: quickTask.title,
            date: quickTask.date,
          },
        ]
      : []),
    ...suiteLinks("notes", SOROI_DOMAIN)
      .filter(
        (link) =>
          !link.current &&
          words.length > 0 &&
          words.every((word) =>
            `${link.name} ${link.job}`.toLowerCase().includes(word),
          ),
      )
      .map((link) => ({ kind: "app" as const, ...link })),
  ];
  const at = Math.min(index, rows.length - 1);

  function close() {
    setOpen(false);
    setText("");
    setIndex(0);
  }

  function choose(row: Row) {
    close();
    if (row.kind === "page") {
      void navigate({ to: "/p/$pageId", params: { pageId: row.id } });
    } else if (row.kind === "create") {
      create.mutate({ title: row.title });
    } else if (row.kind === "task") {
      addTask.mutate({
        title: row.title,
        plan: {
          when: row.date
            ? {
                date: row.date,
                time: null,
                endDate: null,
                endTime: null,
                remind: null,
              }
            : null,
          done: false,
        },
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
        className="rounded-control border-line-strong bg-raised/50 text-fg-subtle hover:text-fg flex h-8 cursor-pointer items-center gap-2 border pr-1.5 pl-2.5 text-sm transition-colors"
      >
        <Search className="size-3.5" />
        <span className="hidden sm:inline">Find a page</span>
        <Kbd>⌘K</Kbd>
      </button>
      {open ? (
        <Modal title="Find a page" onClose={close}>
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
            placeholder="Page title, text or app"
            aria-label="Search pages"
            className="border-line-strong focus-visible:border-accent/70 h-11 w-full rounded-none border-0 border-b bg-transparent px-1 text-base outline-none"
          />
          <ul className="-mx-2 flex max-h-96 flex-col overflow-y-auto">
            {list.isPending ? (
              <li className="text-fg-subtle px-3 py-2 text-sm">Loading…</li>
            ) : null}
            {rows.map((row, i) => (
              <li
                key={
                  row.kind === "create" || row.kind === "task"
                    ? row.kind
                    : row.id
                }
              >
                <button
                  type="button"
                  onMouseMove={(event) => {
                    const at = `${event.screenX},${event.screenY}`;
                    if (at === pointer.current) return;
                    pointer.current = at;
                    setIndex(i);
                  }}
                  onClick={() => choose(row)}
                  className={cn(
                    "rounded-control flex w-full cursor-pointer items-center gap-3 px-3 py-2 text-left",
                    i === at && "bg-raised",
                  )}
                >
                  {row.kind === "page" ? (
                    row.task === "open" ? (
                      <Circle className="text-fg-subtle size-4 shrink-0" />
                    ) : row.task === "done" ? (
                      <CircleCheck className="text-accent size-4 shrink-0" />
                    ) : (
                      <FileText className="text-fg-subtle size-4 shrink-0" />
                    )
                  ) : row.kind === "task" ? (
                    <ListPlus className="text-accent size-4 shrink-0" />
                  ) : row.kind === "create" ? (
                    <Plus className="text-accent size-4 shrink-0" />
                  ) : (
                    <img src={row.logo} alt="" className="size-5 rounded-md" />
                  )}
                  <span className="flex min-w-0 flex-1 flex-col">
                    <span className="truncate text-sm font-medium">
                      {row.kind === "page"
                        ? pageTitle(row.title)
                        : row.kind === "create"
                          ? `Create page “${row.title}”`
                          : row.kind === "task"
                            ? `Add task “${row.title}”${row.date ? `, due ${dueLabel(row.date, today).replace(/^(Today|Tomorrow)$/, (word) => word.toLowerCase())}` : ""}`
                            : row.name}
                    </span>
                    {row.kind === "page" && row.snippet ? (
                      <span className="text-fg-subtle text-caption truncate">
                        {row.snippet}
                      </span>
                    ) : row.kind === "app" ? (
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
