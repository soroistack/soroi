import type { Lookups, Overview } from "~/features/issues/use-board-data";
import { useState } from "react";
import { Menu } from "@base-ui/react/menu";
import { useSuspenseQuery } from "@tanstack/react-query";
import { displayName } from "~/features/accounts/accounts";
import { AssigneePicker } from "~/features/issues/components/AssigneePicker";
import { CopyMenuItem } from "~/features/issues/components/CopyMenuItem";
import { IssueActivity } from "~/features/issues/components/IssueActivity";
import { IssueBar } from "~/features/issues/components/IssueBar";
import { IssueDescriptionEditor } from "~/features/issues/components/IssueDescriptionEditor";
import { IssueProperty } from "~/features/issues/components/IssueProperty";
import { IssueTitleEditor } from "~/features/issues/components/IssueTitleEditor";
import { LabelsPicker } from "~/features/issues/components/LabelsPicker";
import { PriorityPicker } from "~/features/issues/components/PriorityPicker";
import { StatusPicker } from "~/features/issues/components/StatusPicker";
import {
  branchName,
  issuePath,
  issueTitleLine,
} from "~/features/issues/issues";
import { useIssueMutations } from "~/features/issues/use-issue-mutations";
import { useTRPC } from "~/platform/trpc-client";
import { Avatar } from "~/ui/Avatar";
import { CopyButton } from "~/ui/CopyButton";
import { Icon } from "~/ui/Icon";
import { useNow } from "~/ui/now-context";
import { popupClasses, popupItemClasses } from "~/ui/popup-classes";
import { relativeTime } from "~/ui/relative-time";

export function IssueView({
  issueRef,
  overview,
  lookup,
  viewerId,
  viewerEmail,
  canManage,
  baseUrl,
  onBack,
  onDeleted,
}: {
  issueRef: string;
  overview: Overview;
  lookup: Lookups;
  viewerId: string;
  viewerEmail: string;
  canManage: boolean;
  baseUrl: string;
  onBack: () => void;
  onDeleted: () => void;
}) {
  const trpc = useTRPC();
  const now = useNow();
  const { data: issue } = useSuspenseQuery(
    trpc.issues.get.queryOptions({ ref: issueRef }),
  );
  const { update, remove } = useIssueMutations();
  const [menuOpen, setMenuOpen] = useState(false);
  const team = lookup.team.get(issue.teamId);
  const creator = lookup.member.get(issue.creatorId);
  const save = (fields: Omit<Parameters<typeof update.mutate>[0], "id">) =>
    update.mutate({ id: issue.id, ...fields });

  return (
    <>
      <IssueBar team={team} identifier={issue.identifier} onBack={onBack}>
        <CopyButton
          text={`${baseUrl}${issuePath(issue.identifier)}`}
          label="Copy link"
        />
        <Menu.Root open={menuOpen} onOpenChange={setMenuOpen}>
          <Menu.Trigger
            aria-label="More actions"
            className="rounded-control text-fg-subtle hover:bg-raised hover:text-fg grid size-8 cursor-pointer place-items-center"
          >
            <Icon name="more" />
          </Menu.Trigger>
          <Menu.Portal>
            <Menu.Positioner sideOffset={6} align="end" className="z-50">
              <Menu.Popup className={`${popupClasses} min-w-44`}>
                <CopyMenuItem
                  label="Copy title"
                  text={issueTitleLine(issue.identifier, issue.title)}
                  onCopied={() => setMenuOpen(false)}
                />
                <CopyMenuItem
                  label="Copy branch name"
                  text={branchName(viewerEmail, issue.identifier, issue.title)}
                  onCopied={() => setMenuOpen(false)}
                />
                <Menu.Separator className="bg-raised mx-1 my-1 h-px" />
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
                    onDeleted();
                  }}
                >
                  <Icon name="trash" />
                  Delete issue
                </Menu.Item>
              </Menu.Popup>
            </Menu.Positioner>
          </Menu.Portal>
        </Menu.Root>
      </IssueBar>
      <div className="flex flex-col gap-6 lg:flex-row lg:items-start lg:gap-10">
        <div className="mx-auto flex w-full max-w-3xl min-w-0 flex-1 flex-col gap-6">
          <IssueTitleEditor
            key={`${issue.id}:${issue.title}`}
            title={issue.title}
            onSave={(title) => save({ title })}
          />
          <IssueDescriptionEditor
            key={issue.id}
            description={issue.description}
            onSave={(description) => save({ description })}
          />
          <IssueActivity
            issue={issue}
            lookup={lookup}
            viewerId={viewerId}
            canManage={canManage}
          />
        </div>
        <aside className="bg-raised/40 rounded-panel order-first flex shrink-0 flex-col gap-1 p-2 lg:sticky lg:top-20 lg:order-none lg:w-72">
          <IssueProperty name="Status">
            <StatusPicker
              look="row"
              states={overview.states}
              value={issue.stateId}
              onChange={(stateId) => save({ stateId })}
            />
          </IssueProperty>
          <IssueProperty name="Priority">
            <PriorityPicker
              look="row"
              value={issue.priority}
              onChange={(priority) => save({ priority })}
            />
          </IssueProperty>
          <IssueProperty name="Assignee">
            <AssigneePicker
              look="row"
              members={overview.members}
              value={issue.assigneeId}
              viewerId={viewerId}
              onChange={(assigneeId) => save({ assigneeId })}
            />
          </IssueProperty>
          <IssueProperty name="Labels">
            <LabelsPicker
              look="row"
              labels={overview.labels}
              value={issue.labelIds}
              onChange={(labelIds) => save({ labelIds })}
            />
          </IssueProperty>
          <div className="text-fg-subtle mt-3 flex flex-col gap-2 px-2.5 pb-2 text-xs">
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
