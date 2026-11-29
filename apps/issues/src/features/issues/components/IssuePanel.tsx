import type { ReactNode } from "react";
import type { Lookups, Overview } from "~/features/issues/use-board-data";
import { Suspense, useRef, useState } from "react";
import { Dialog } from "@base-ui/react/dialog";
import { Menu } from "@base-ui/react/menu";
import { useSuspenseQuery } from "@tanstack/react-query";
import { displayName } from "~/features/accounts/accounts";
import { AssigneePicker } from "~/features/issues/components/AssigneePicker";
import { CommentList } from "~/features/issues/components/CommentList";
import { LabelsPicker } from "~/features/issues/components/LabelsPicker";
import { PriorityPicker } from "~/features/issues/components/PriorityPicker";
import { StatusPicker } from "~/features/issues/components/StatusPicker";
import { useIssueMutations } from "~/features/issues/use-issue-mutations";
import { useTRPC } from "~/platform/trpc-client";
import { Avatar } from "~/ui/Avatar";
import { Button } from "~/ui/Button";
import { CopyButton } from "~/ui/CopyButton";
import { backdropClasses } from "~/ui/dialog-classes";
import { Icon } from "~/ui/Icon";
import { Markdown } from "~/ui/Markdown";
import { useNow } from "~/ui/now-context";
import { popupClasses, popupItemClasses } from "~/ui/popup-classes";
import { relativeTime } from "~/ui/relative-time";
import { TextArea } from "~/ui/TextArea";

const panelClasses =
  "fixed inset-y-0 right-0 z-50 flex w-full max-w-4xl flex-col border-l border-line-strong bg-surface text-fg shadow-lift outline-none transition-[translate,opacity] duration-300 ease-out data-ending-style:translate-x-6 data-ending-style:opacity-0 data-ending-style:duration-150 data-starting-style:translate-x-6 data-starting-style:opacity-0";

export function IssuePanel({
  issueRef,
  overview,
  lookup,
  viewerId,
  canManage,
  baseUrl,
  onClose,
}: {
  issueRef: string | undefined;
  overview: Overview;
  lookup: Lookups;
  viewerId: string;
  canManage: boolean;
  baseUrl: string;
  onClose: () => void;
}) {
  // The panel itself takes focus on open, so no button shows a focus ring before the person acts.
  const popup = useRef<HTMLDivElement>(null);
  // The closed issue stays rendered until the exit animation ends, so the panel does not go blank.
  const [closing, setClosing] = useState<string>();
  const shown = issueRef ?? closing;
  return (
    <Dialog.Root
      open={Boolean(issueRef)}
      onOpenChange={(open) => {
        if (open) return;
        setClosing(issueRef);
        onClose();
      }}
      onOpenChangeComplete={(open) => {
        if (!open) setClosing(undefined);
      }}
    >
      <Dialog.Portal>
        <Dialog.Backdrop className={backdropClasses} />
        <Dialog.Popup
          ref={popup}
          initialFocus={popup}
          tabIndex={-1}
          className={panelClasses}
          aria-label="Issue"
        >
          {shown && (
            <Suspense fallback={<PanelMessage text="Opening…" />}>
              <IssueBody
                issueRef={shown}
                overview={overview}
                lookup={lookup}
                viewerId={viewerId}
                canManage={canManage}
                baseUrl={baseUrl}
                onClose={onClose}
              />
            </Suspense>
          )}
        </Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

function PanelMessage({ text }: { text: string }) {
  return <p className="text-fg-subtle p-6 text-sm">{text}</p>;
}

function IssueBody({
  issueRef,
  overview,
  lookup,
  viewerId,
  canManage,
  baseUrl,
  onClose,
}: {
  issueRef: string;
  overview: Overview;
  lookup: Lookups;
  viewerId: string;
  canManage: boolean;
  baseUrl: string;
  onClose: () => void;
}) {
  const trpc = useTRPC();
  const now = useNow();
  const { data: issue } = useSuspenseQuery(
    trpc.issues.get.queryOptions({ ref: issueRef }),
  );
  const { update, remove } = useIssueMutations();
  const team = lookup.team.get(issue.teamId);
  const creator = lookup.member.get(issue.creatorId);
  const save = (fields: Omit<Parameters<typeof update.mutate>[0], "id">) =>
    update.mutate({ id: issue.id, ...fields });

  return (
    <>
      <header className="border-line flex h-14 shrink-0 items-center gap-2 border-b px-4 sm:px-6">
        <span className="text-fg-muted text-sm">{team?.name}</span>
        <Icon name="arrow" className="text-fg-subtle size-3" />
        <Dialog.Title className="font-mono text-sm">
          {issue.identifier}
        </Dialog.Title>
        <div className="ml-auto flex items-center gap-1">
          <CopyButton
            text={`${baseUrl}/?issue=${issue.identifier}`}
            label="Copy link"
          />
          <Menu.Root>
            <Menu.Trigger
              aria-label="More actions"
              className="rounded-control text-fg-subtle hover:bg-raised hover:text-fg grid size-8 cursor-pointer place-items-center"
            >
              <Icon name="more" />
            </Menu.Trigger>
            <Menu.Portal>
              <Menu.Positioner sideOffset={6} align="end" className="z-50">
                <Menu.Popup className={`${popupClasses} min-w-44`}>
                  <Menu.Item
                    className={`${popupItemClasses} text-danger data-highlighted:bg-danger/12 data-highlighted:text-danger`}
                    onClick={() => {
                      if (
                        !window.confirm(
                          `Delete ${issue.identifier}? This cannot be undone.`,
                        )
                      )
                        return;
                      remove.mutate({ id: issue.id });
                      onClose();
                    }}
                  >
                    <Icon name="trash" />
                    Delete issue
                  </Menu.Item>
                </Menu.Popup>
              </Menu.Positioner>
            </Menu.Portal>
          </Menu.Root>
          <Dialog.Close
            aria-label="Close"
            className="rounded-control text-fg-subtle hover:bg-raised hover:text-fg grid size-8 cursor-pointer place-items-center"
          >
            <Icon name="cross" />
          </Dialog.Close>
        </div>
      </header>
      <div className="flex min-h-0 flex-1 flex-col overflow-y-auto lg:flex-row">
        <div className="flex min-w-0 flex-1 flex-col gap-6 px-4 py-6 sm:px-6">
          <TitleEditor
            key={`${issue.id}:${issue.title}`}
            title={issue.title}
            onSave={(title) => save({ title })}
          />
          <DescriptionEditor
            key={`${issue.id}:${issue.description}`}
            description={issue.description}
            onSave={(description) => save({ description })}
          />
          <CommentList
            issue={issue}
            lookup={lookup}
            viewerId={viewerId}
            canManage={canManage}
          />
        </div>
        <aside className="border-line order-first flex shrink-0 flex-col gap-1 border-b px-2 py-4 sm:px-4 lg:order-none lg:w-72 lg:border-b-0 lg:border-l">
          <Property name="Status">
            <StatusPicker
              look="row"
              states={overview.states}
              value={issue.stateId}
              onChange={(stateId) => save({ stateId })}
            />
          </Property>
          <Property name="Priority">
            <PriorityPicker
              look="row"
              value={issue.priority}
              onChange={(priority) => save({ priority })}
            />
          </Property>
          <Property name="Assignee">
            <AssigneePicker
              look="row"
              members={overview.members}
              value={issue.assigneeId}
              viewerId={viewerId}
              onChange={(assigneeId) => save({ assigneeId })}
            />
          </Property>
          <Property name="Labels">
            <LabelsPicker
              look="row"
              labels={overview.labels}
              value={issue.labelIds}
              onChange={(labelIds) => save({ labelIds })}
            />
          </Property>
          <div className="border-line text-fg-subtle mt-3 flex flex-col gap-2 border-t px-2.5 pt-4 text-xs">
            <span className="flex items-center gap-2">
              <Avatar user={creator ?? null} />
              Created by {creator ? displayName(creator) : "a former member"}
            </span>
            <span>
              Created {relativeTime(issue.createdAt.getTime() / 1000, now)}
            </span>
            <span>
              Updated {relativeTime(issue.updatedAt.getTime() / 1000, now)}
            </span>
          </div>
        </aside>
      </div>
    </>
  );
}

function Property({ name, children }: { name: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-0.5">
      <span className="text-fg-subtle px-2.5 pt-1 text-xs">{name}</span>
      {children}
    </div>
  );
}

function TitleEditor({
  title,
  onSave,
}: {
  title: string;
  onSave: (title: string) => void;
}) {
  const [value, setValue] = useState(title);
  const commit = () => {
    const next = value.trim();
    if (next && next !== title) onSave(next);
    else setValue(title);
  };
  return (
    <textarea
      value={value}
      rows={1}
      aria-label="Title"
      onChange={(e) => setValue(e.target.value.replace(/\n/g, " "))}
      onBlur={commit}
      onKeyDown={(e) => {
        if (e.key === "Enter") {
          e.preventDefault();
          e.currentTarget.blur();
        }
        if (e.key === "Escape") setValue(title);
      }}
      className="font-display rounded-control focus-visible:bg-raised/50 field-sizing-content w-full resize-none bg-transparent text-2xl leading-tight font-medium tracking-tight outline-none"
    />
  );
}

function DescriptionEditor({
  description,
  onSave,
}: {
  description: string;
  onSave: (description: string) => void;
}) {
  const [editing, setEditing] = useState(false);
  const [value, setValue] = useState(description);
  if (editing) {
    const commit = () => {
      if (value !== description) onSave(value);
      setEditing(false);
    };
    return (
      <div className="flex flex-col gap-2">
        <TextArea
          autoFocus
          value={value}
          rows={10}
          aria-label="Description"
          placeholder="Add a description. Markdown works."
          onChange={(e) => setValue(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) commit();
            if (e.key === "Escape") {
              e.stopPropagation();
              setValue(description);
              setEditing(false);
            }
          }}
        />
        <div className="flex justify-end gap-2">
          <Button
            size="sm"
            variant="ghost"
            onClick={() => {
              setValue(description);
              setEditing(false);
            }}
          >
            Cancel
          </Button>
          <Button size="sm" variant="primary" onClick={commit}>
            Save
          </Button>
        </div>
      </div>
    );
  }
  return (
    <button
      type="button"
      onClick={() => setEditing(true)}
      className="rounded-control hover:bg-raised/40 -mx-2 cursor-text px-2 py-1 text-left transition-colors"
      aria-label="Edit description"
    >
      {description.trim() ? (
        <Markdown text={description} />
      ) : (
        <span className="text-fg-subtle text-sm">Add a description…</span>
      )}
    </button>
  );
}
