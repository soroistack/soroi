import type { ReactNode } from "react";
import type { Columns } from "~/features/issues/board-order";
import type { NewIssueDefaults } from "~/features/issues/components/NewIssueDialog";
import type { BoardSearch } from "~/features/issues/issues";
import type { IssueDetail } from "~/features/issues/use-board-data";
import { useDeferredValue, useEffect, useRef, useState } from "react";
import { DndContext, DragOverlay } from "@dnd-kit/core";
import { focusFindField, useFindShortcut } from "@soroi/ui";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { BoardColumn } from "~/features/issues/components/BoardColumn";
import { IssueCard } from "~/features/issues/components/IssueCard";
import { NewIssueDialog } from "~/features/issues/components/NewIssueDialog";
import { issuePath, matchesQuery } from "~/features/issues/issues";
import { typing } from "~/features/issues/typing";
import { useBoardData } from "~/features/issues/use-board-data";
import { useBoardDrag } from "~/features/issues/use-board-drag";
import {
  scrollToCard,
  useCardKeyMoves,
} from "~/features/issues/use-card-key-moves";
import { useIssueMutations } from "~/features/issues/use-issue-mutations";
import { useLiveBoard } from "~/features/live/use-live-board";
import { useTRPC } from "~/platform/trpc-client";
import { Button } from "~/ui/Button";
import { Icon } from "~/ui/Icon";
import { inputClasses } from "~/ui/input-classes";
import { Kbd } from "~/ui/Kbd";

export function BoardPage({
  search,
  setSearch,
  openIssue,
  viewerId,
}: {
  search: BoardSearch;
  setSearch: (patch: Partial<BoardSearch>) => void;
  openIssue: (identifier: string) => void;
  viewerId: string;
}) {
  const { overview, cards, lookup } = useBoardData();
  useLiveBoard();
  const { move } = useIssueMutations();
  const [newIssue, setNewIssue] = useState<NewIssueDefaults | null>(
    search.newTitle
      ? { title: search.newTitle, description: search.newText }
      : null,
  );
  const focusCardId = useRef<string | null>(null);
  const searchBox = useRef<HTMLInputElement>(null);
  // The box keeps its own text, so typing never waits for the router. The URL follows it.
  const [query, setQuery] = useState(search.q ?? "");
  const trpc = useTRPC();
  const text = useDeferredValue(query.trim());
  // client-query: the results follow the search text as the person types.
  const inText = useQuery({
    ...trpc.issues.search.queryOptions({ text }),
    enabled: text.length >= 2,
    placeholderData: keepPreviousData,
    select: (ids) => new Set(ids),
  });
  const textHits = text.length >= 2 ? inText.data : undefined;
  useFindShortcut(() => focusFindField(searchBox.current));

  const team = overview.teams.find((t) => t.key === search.team);
  const visible = cards.filter(
    (c) =>
      (!team || c.teamId === team.id) &&
      (!search.mine || c.assigneeId === viewerId) &&
      (matchesQuery(c, query) || Boolean(textHits?.has(c.id))),
  );
  // Triage shows only while it holds feedback.
  const columns = overview.states.filter(
    (s) =>
      s.kind !== "canceled" &&
      (s.kind !== "triage" || cards.some((c) => c.stateId === s.id)),
  );
  const collapsed = (stateId: string) =>
    !search.backlog &&
    columns.some((s) => s.id === stateId && s.kind === "backlog");
  const base: Columns = Object.fromEntries(
    columns.map((s) => [
      s.id,
      visible.filter((c) => c.stateId === s.id).map((c) => c.id),
    ]),
  );
  const drag = useBoardDrag({
    base,
    board: cards,
    collapsed,
    onMove: (m) => move.mutate(m),
  });
  useCardKeyMoves({
    items: drag.items,
    columns: columns.filter((s) => !collapsed(s.id)).map((s) => s.id),
    onMove: (m) => move.mutate(m),
  });
  const byId = new Map(cards.map((c) => [c.id, c]));
  const cardsIn = (stateId: string) =>
    (drag.items[stateId] ?? []).flatMap((id) => byId.get(id) ?? []);
  const lifted = drag.activeId ? byId.get(drag.activeId) : undefined;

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
        focusCardId.current =
          document.activeElement?.closest<HTMLElement>("[data-card-id]")
            ?.dataset.cardId ?? null;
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

  // Filters that would hide the new card turn off.
  const stayWith = (created: IssueDetail) => {
    const found = matchesQuery(created, query);
    if (!found) setQuery("");
    setSearch({
      team: created.teamId === team?.id ? search.team : undefined,
      mine: created.assigneeId === viewerId ? search.mine : undefined,
      q: found ? search.q : undefined,
      backlog: collapsed(created.stateId) ? true : search.backlog,
    });
    focusCardId.current = created.id;
  };

  // effect: once the dialog is closed, the new card takes focus when the board shows it.
  // After a cancel, the card that had focus before C gets it back.
  useEffect(() => {
    if (!focusCardId.current || newIssue) return;
    const card = document.querySelector(
      `[data-card-id="${focusCardId.current}"]`,
    );
    const link = card?.querySelector("a");
    if (!card || !link) return;
    const visibly = { focusVisible: true, preventScroll: true };
    link.focus(visibly);
    scrollToCard(card);
    focusCardId.current = null;
  });

  return (
    <div className="flex h-0 min-h-96 grow flex-col gap-5">
      <div className="flex flex-wrap items-center gap-3 px-4 sm:px-8">
        <nav
          aria-label="Teams"
          className="bg-raised/60 rounded-control flex items-center gap-0.5 p-0.5"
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
          className={`rounded-control text-caption inline-flex h-9 cursor-pointer items-center gap-2 px-3 transition-colors ${search.mine ? "bg-accent/15 text-fg" : "bg-raised/60 text-fg-muted hover:bg-raised hover:text-fg"}`}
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
              if (e.key !== "Escape") return;
              setQuery("");
              setSearch({ q: undefined });
              e.currentTarget.blur();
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

      <DndContext {...drag.context}>
        <div className="flex min-h-0 flex-1 snap-x scroll-px-4 gap-2 overflow-x-auto px-4 sm:scroll-px-8 sm:px-8">
          {columns.map((state) => {
            const columnCards = cardsIn(state.id);
            return (
              <BoardColumn
                key={state.id}
                state={state}
                cards={columnCards}
                lookup={lookup}
                viewerId={viewerId}
                collapsed={collapsed(state.id)}
                onToggle={() =>
                  setSearch({ backlog: search.backlog ? undefined : true })
                }
                targeted={columnCards.some((c) => c.id === drag.activeId)}
                onOpen={openIssue}
                onAdd={() =>
                  setNewIssue({ stateId: state.id, teamId: team?.id })
                }
              />
            );
          })}
        </div>
        <DragOverlay>
          {lifted && (
            <IssueCard
              card={lifted}
              lookup={lookup}
              viewerId={viewerId}
              href={issuePath(lifted.identifier)}
              lifted
            />
          )}
        </DragOverlay>
      </DndContext>

      <NewIssueDialog
        open={newIssue !== null}
        onOpenChange={(open) => {
          if (open) return;
          setNewIssue(null);
          if (search.newTitle)
            setSearch({ newTitle: undefined, newText: undefined });
        }}
        overview={overview}
        defaults={newIssue ?? {}}
        viewerId={viewerId}
        onCreated={openIssue}
        onCreatedStay={stayWith}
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
      className={`rounded-chip text-caption inline-flex h-8 cursor-pointer items-center gap-1.5 px-3 font-medium transition-colors ${active ? "bg-selected text-fg" : "text-fg-muted hover:text-fg"}`}
    >
      {children}
    </button>
  );
}
