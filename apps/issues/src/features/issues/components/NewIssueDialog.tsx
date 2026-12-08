import type { Editor } from "@tiptap/react";
import type { Priority } from "~/features/issues/issues";
import type { Overview } from "~/features/issues/use-board-data";
import { useRef, useState } from "react";
import { DictateButton } from "@soroi/ui";
import { RichTextEditor } from "~/features/editor/components/RichTextEditor";
import { insertDictation } from "~/features/editor/insert-dictation";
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
}

export function NewIssueDialog({
  open,
  onOpenChange,
  overview,
  defaults,
  viewerId,
  onCreated,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  overview: Overview;
  defaults: NewIssueDefaults;
  viewerId: string;
  onCreated: (identifier: string) => void;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange} title="New issue" size="lg">
      {open && (
        <NewIssueForm
          overview={overview}
          defaults={defaults}
          viewerId={viewerId}
          onDone={(identifier) => {
            onCreated(identifier);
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
  onDone,
}: {
  overview: Overview;
  defaults: NewIssueDefaults;
  viewerId: string;
  onDone: (identifier: string) => void;
}) {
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
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const editor = useRef<Editor | null>(null);
  const { create } = useIssueMutations();
  const preloadPage = usePreloadIssuePage();

  const submit = () => {
    if (!title.trim() || create.isPending) return;
    preloadPage();
    create.mutate(
      { teamId, title, description, stateId, priority, assigneeId, labelIds },
      { onSuccess: (created) => onDone(created.identifier) },
    );
  };

  return (
    <form
      className="flex flex-col gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        submit();
      }}
      onKeyDown={(e) => {
        // The description editor sends its own Cmd+Enter and marks the event handled.
        if (e.defaultPrevented) return;
        if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) {
          e.preventDefault();
          submit();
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
        onSubmit={submit}
        placeholder="Add a description…"
        label="Description"
        className="max-h-80 min-h-24 overflow-y-auto"
        editorRef={editor}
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
      <div className="flex items-center justify-end gap-3 pt-2">
        <DictateButton
          className="mr-auto"
          onText={(text) =>
            editor.current && insertDictation(editor.current, text)
          }
        />
        <span className="text-fg-subtle hidden items-center gap-1 text-xs sm:inline-flex">
          <Kbd>Ctrl</Kbd>
          <Kbd>Enter</Kbd>
        </span>
        <Button
          type="submit"
          variant="primary"
          disabled={!title.trim() || create.isPending}
        >
          {create.isPending ? "Creating…" : "Create issue"}
        </Button>
      </div>
    </form>
  );
}
