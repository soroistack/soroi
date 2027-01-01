import type { Priority } from "~/features/issues/issues";
import type { IssueDetail, Overview } from "~/features/issues/use-board-data";
import { useState } from "react";
import { RichTextEditor } from "~/features/editor/components/RichTextEditor";
import { AssigneePicker } from "~/features/issues/components/AssigneePicker";
import { LabelsPicker } from "~/features/issues/components/LabelsPicker";
import { PriorityPicker } from "~/features/issues/components/PriorityPicker";
import { StatusPicker } from "~/features/issues/components/StatusPicker";
import { useIssueMutations } from "~/features/issues/use-issue-mutations";
import { usePreloadIssuePage } from "~/features/issues/use-preload-issue-page";
import { Button } from "~/ui/Button";
import { Dialog } from "~/ui/Dialog";
import { FormError } from "~/ui/FormError";
import { Kbd } from "~/ui/Kbd";
import { Select } from "~/ui/Select";

export interface NewIssueDefaults {
  stateId?: string;
  teamId?: string;
  title?: string;
  description?: string;
}

export function NewIssueDialog({
  open,
  onOpenChange,
  overview,
  defaults,
  viewerId,
  onCreated,
  onCreatedStay,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  overview: Overview;
  defaults: NewIssueDefaults;
  viewerId: string;
  onCreated: (identifier: string) => void;
  onCreatedStay?: (created: IssueDetail) => void;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange} title="New issue" size="lg">
      {open && (
        <NewIssueForm
          overview={overview}
          defaults={defaults}
          viewerId={viewerId}
          canStay={onCreatedStay !== undefined}
          onDone={(created, stay) => {
            if (stay) onCreatedStay?.(created);
            else onCreated(created.identifier);
            onOpenChange(false);
          }}
        />
      )}
    </Dialog>
  );
}

function NewIssueForm({
  overview,
  defaults,
  viewerId,
  canStay,
  onDone,
}: {
  overview: Overview;
  defaults: NewIssueDefaults;
  viewerId: string;
  canStay: boolean;
  onDone: (created: IssueDetail, stay: boolean) => void;
}) {
  const [id] = useState(() => crypto.randomUUID());
  const firstTodo =
    overview.states.find((s) => s.kind === "unstarted") ?? overview.states[0];
  const [teamId, setTeamId] = useState(
    defaults.teamId ?? overview.teams[0]?.id ?? "",
  );
  const [stateId, setStateId] = useState(
    defaults.stateId ?? firstTodo?.id ?? "",
  );
  const [priority, setPriority] = useState<Priority>(0);
  const [assigneeId, setAssigneeId] = useState<string | null>(null);
  const [labelIds, setLabelIds] = useState<string[]>([]);
  const [title, setTitle] = useState(defaults.title ?? "");
  const [description, setDescription] = useState(defaults.description ?? "");
  const [uploading, setUploading] = useState(false);
  const { create } = useIssueMutations();
  const preloadPage = usePreloadIssuePage();

  const canSubmit = title.trim() !== "" && !create.isPending && !uploading;
  const submit = (stay: boolean) => {
    if (!canSubmit) return;
    preloadPage();
    create.mutate(
      {
        id,
        teamId,
        title,
        description,
        stateId,
        priority,
        assigneeId,
        labelIds,
      },
      { onSuccess: (created) => onDone(created, stay && canStay) },
    );
  };

  return (
    <form
      className="flex flex-col gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        submit(false);
      }}
      onKeyDown={(e) => {
        // The description editor sends its own Cmd+Enter and marks the event handled.
        if (e.defaultPrevented) return;
        if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) {
          e.preventDefault();
          submit(e.shiftKey);
        }
      }}
    >
      <input
        autoFocus
        value={title}
        onChange={(e) => setTitle(e.target.value)}
        placeholder="Issue title"
        aria-label="Title"
        maxLength={240}
        className="font-display placeholder:text-fg-subtle w-full bg-transparent text-xl font-medium tracking-tight outline-none"
      />
      <RichTextEditor
        value={description}
        onChange={setDescription}
        onSubmit={(e) => submit(e.shiftKey)}
        onUploading={setUploading}
        placeholder="Add a description…"
        label="Description"
        className="max-h-80 min-h-24 overflow-y-auto"
      />
      <div className="flex flex-wrap items-center gap-2">
        {overview.teams.length > 1 && (
          <Select
            value={teamId}
            onChange={(e) => setTeamId(e.target.value)}
            aria-label="Team"
            className="h-8 text-xs"
          >
            {overview.teams.map((t) => (
              <option key={t.id} value={t.id}>
                {t.key} · {t.name}
              </option>
            ))}
          </Select>
        )}
        <StatusPicker
          states={overview.states}
          value={stateId}
          onChange={setStateId}
        />
        <PriorityPicker value={priority} onChange={setPriority} />
        <AssigneePicker
          members={overview.members}
          value={assigneeId}
          onChange={setAssigneeId}
          viewerId={viewerId}
        />
        <LabelsPicker
          labels={overview.labels}
          value={labelIds}
          onChange={setLabelIds}
        />
      </div>
      <FormError message={create.error?.message ?? ""} />
      <div className="flex flex-wrap items-center justify-end gap-3 pt-2">
        {canStay && (
          <>
            <span className="text-fg-subtle hidden items-center gap-1 text-xs sm:inline-flex">
              <Kbd>Ctrl</Kbd>
              <Kbd>Shift</Kbd>
              <Kbd>Enter</Kbd>
            </span>
            <Button
              disabled={!canSubmit}
              onClick={() => submit(true)}
              type="button"
            >
              Create and stay
            </Button>
          </>
        )}
        <span className="text-fg-subtle hidden items-center gap-1 text-xs sm:inline-flex">
          <Kbd>Ctrl</Kbd>
          <Kbd>Enter</Kbd>
        </span>
        <Button type="submit" variant="primary" disabled={!canSubmit}>
          {create.isPending ? "Creating…" : "Create and open"}
        </Button>
      </div>
    </form>
  );
}
