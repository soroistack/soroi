import type { ReactNode } from "react";
import type { NewIssueDefaults } from "~/features/issues/components/NewIssueDialog";
import type { BoardSearch } from "~/features/issues/issues";
import type { Card } from "~/features/issues/use-board-data";
import { useEffect, useRef, useState } from "react";
import { BoardColumn } from "~/features/issues/components/BoardColumn";
import { IssuePanel } from "~/features/issues/components/IssuePanel";
import { NewIssueDialog } from "~/features/issues/components/NewIssueDialog";
import { matchesQuery } from "~/features/issues/issues";
import { useBoardData } from "~/features/issues/use-board-data";
import { useIssueMutations } from "~/features/issues/use-issue-mutations";
import { useLiveBoard } from "~/features/live/use-live-board";
import { Button } from "~/ui/Button";
import { Icon } from "~/ui/Icon";
import { inputClasses } from "~/ui/input-classes";
import { Kbd } from "~/ui/Kbd";

const typing = (target: EventTarget | null) =>
  target instanceof HTMLElement &&
  (target.isContentEditable ||
    ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName));

export function BoardPage({
  search,
  setSearch,
  viewerId,
  canManage,
  baseUrl,
}: {
  search: BoardSearch;
  setSearch: (patch: Partial<BoardSearch>) => void;
  viewerId: string;
  canManage: boolean;
  baseUrl: string;
}) {
  const { overview, cards, lookup } = useBoardData();
  useLiveBoard();
  const { move } = useIssueMutations();
  const [draggedId, setDraggedId] = useState<string | null>(null);
  const [newIssue, setNewIssue] = useState<NewIssueDefaults | null>(null);
  const searchBox = useRef<HTMLInputElement>(null);
  // The box keeps its own text, so typing never waits for the router. The URL follows it.
  const [query, setQuery] = useState(search.q ?? "");

  const team = overview.teams.find((t) => t.key === search.team);
  const visible = cards.filter(
    (c) =>
      (!team || c.teamId === team.id) &&
      (!search.mine || c.assigneeId === viewerId) &&
      matchesQuery(c, query),
  );
  const columns = overview.states.filter((s) => s.kind !== "canceled");
  const hrefOf = (card: Card) => `/?issue=${card.identifier}`;

  // effect: board shortcuts listen on the document, because focus can be anywhere on the page.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (
        e.defaultPrevented ||
        e.metaKey ||
        e.ctrlKey ||
        e.altKey ||
        typing(e.target)
      )
        return;
      if (document.querySelector("[role=dialog]")) return;
      if (e.key === "c") {
        e.preventDefault();
        setNewIssue({ teamId: team?.id });
      }
      if (e.key === "/") {
        e.preventDefault();
        searchBox.current?.focus();
      }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [team?.id]);

  const drop = (stateId: string, index: number) => {
    const id = draggedId;
    setDraggedId(null);
    if (!id) return;
    const others = visible.filter((c) => c.stateId === stateId && c.id !== id);
    const before = others[index - 1];
    const after = others[index];
    const current = cards.find((c) => c.id === id);
    const unchanged =
      current?.stateId === stateId &&
      visible.filter((c) => c.stateId === stateId).indexOf(current) === index;
    if (unchanged) return;
    move.mutate({
      id,
      stateId,
      beforeId: before?.id ?? null,
      afterId: after?.id ?? null,
    });
  };

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center gap-3 px-4 sm:px-8">
        <nav
          aria-label="Teams"
          className="border-line bg-raised/40 rounded-control flex items-center gap-0.5 border p-0.5"
        >
          <TeamTab
            active={!team}
            onClick={() => setSearch({ team: undefined })}
          >
            All teams
          </TeamTab>
          {overview.teams.map((t) => (
            <TeamTab
              key={t.id}
              active={team?.id === t.id}
              onClick={() => setSearch({ team: t.key })}
            >
              <span className="text-fg-subtle font-mono text-xs">{t.key}</span>
              {t.name}
            </TeamTab>
          ))}
        </nav>
        <button
          type="button"
          aria-pressed={Boolean(search.mine)}
          onClick={() => setSearch({ mine: search.mine ? undefined : true })}
          className={`rounded-control text-caption inline-flex h-9 cursor-pointer items-center gap-2 border px-3 transition-colors ${search.mine ? "border-accent/50 bg-accent/12 text-fg" : "border-line text-fg-muted hover:text-fg"}`}
        >
          <Icon name="user" className="size-3.5" />
          Mine
        </button>
        <label className="relative flex min-w-48 flex-1 items-center sm:max-w-72">
          <span className="sr-only">Search issues</span>
          <Icon
            name="search"
            className="text-fg-subtle pointer-events-none absolute left-3 size-3.5"
          />
          <input
            ref={searchBox}
            type="search"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setSearch({ q: e.target.value || undefined });
            }}
            onKeyDown={(e) => {
              if (e.key === "Escape") e.currentTarget.blur();
            }}
            placeholder="Search"
            className={`h-9 w-full pr-9 pl-8 [&::-webkit-search-cancel-button]:appearance-none ${inputClasses}`}
          />
          <span className="pointer-events-none absolute right-2.5">
            <Kbd>/</Kbd>
          </span>
        </label>
        <Button
          variant="primary"
          size="sm"
          className="ml-auto h-9"
          onClick={() => setNewIssue({ teamId: team?.id })}
        >
          <Icon name="plus" className="size-3.5" />
          New issue
          <span className="bg-accent-ink/15 rounded-chip px-1.5 font-mono text-xs">
            C
          </span>
        </Button>
      </div>

      <div className="flex snap-x scroll-px-4 gap-4 overflow-x-auto px-4 pb-8 sm:scroll-px-8 sm:px-8">
        {columns.map((state) => (
          <BoardColumn
            key={state.id}
            state={state}
            cards={visible.filter((c) => c.stateId === state.id)}
            lookup={lookup}
            draggedId={draggedId}
            hrefOf={hrefOf}
            onOpen={(card) => setSearch({ issue: card.identifier })}
            onAdd={() => setNewIssue({ stateId: state.id, teamId: team?.id })}
            onDragStart={(card) => setDraggedId(card.id)}
            onDragEnd={() => setDraggedId(null)}
            onDrop={(index) => drop(state.id, index)}
          />
        ))}
      </div>

      <NewIssueDialog
        open={newIssue !== null}
        onOpenChange={(open) => !open && setNewIssue(null)}
        overview={overview}
        defaults={newIssue ?? {}}
        viewerId={viewerId}
        onCreated={(identifier) => setSearch({ issue: identifier })}
      />
      <IssuePanel
        issueRef={search.issue}
        cards={cards}
        overview={overview}
        lookup={lookup}
        viewerId={viewerId}
        canManage={canManage}
        baseUrl={baseUrl}
        onClose={() => setSearch({ issue: undefined })}
      />
    </div>
  );
}

function TeamTab({
  active,
  onClick,
  children,
}: {
  active: boolean;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      aria-current={active ? "page" : undefined}
      onClick={onClick}
      className={`rounded-chip text-caption inline-flex h-8 cursor-pointer items-center gap-1.5 px-3 font-medium transition-colors ${active ? "bg-surface text-fg shadow-card" : "text-fg-muted hover:text-fg"}`}
    >
      {children}
    </button>
  );
}
