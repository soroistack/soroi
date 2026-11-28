import type {
  EditMode,
  PendingEdits,
} from "~/features/translations/translation-types";
import { useApplyEdits } from "~/features/translations/components/use-apply-edits";
import { DEFAULT_DRAFT_GROUP } from "~/features/translations/translations";
import { Button } from "~/ui/Button";
import { Input } from "~/ui/Input";

interface SaveFooterProps {
  slug: string;
  mode: EditMode;
  pending: PendingEdits;
  // Kept between saves, so a run of edits for one task needs the reason once.
  message: string;
  onMessageChange: (message: string) => void;
  onDiscard: () => void;
  onSaved: () => void;
}

export function SaveFooter({
  slug,
  mode,
  pending,
  message,
  onMessageChange,
  onDiscard,
  onSaved,
}: SaveFooterProps) {
  const apply = useApplyEdits(onSaved);
  const edits = [...pending.values()];
  const keys = new Set(edits.map((edit) => edit.key)).size;
  const texts = edits.length === 1 ? "1 text" : `${edits.length} texts`;
  const draft = mode === "draft";

  return (
    <form
      id="save-footer"
      className="border-line-strong bg-surface flex shrink-0 flex-col gap-2.5 border-t px-5 py-3"
      action={(form) =>
        apply.mutate({
          project: slug,
          message,
          edits: edits.map((edit) => ({
            type: "set" as const,
            key: edit.key,
            locale: edit.locale,
            value: edit.value,
            draft,
            draftGroup: draft
              ? String(form.get("group") || DEFAULT_DRAFT_GROUP)
              : undefined,
          })),
        })
      }
    >
      <p className="text-caption">
        <span className="font-medium">
          {texts} changed{draft ? " as drafts" : ""}
        </span>
        {keys > 1 ? (
          <span className="text-fg-muted"> in {keys} keys</span>
        ) : null}
      </p>
      <Input
        value={message}
        onChange={(event) => onMessageChange(event.currentTarget.value)}
        required
        minLength={3}
        placeholder="Why? e.g. Shorter button text, task ABC-42"
        aria-label="Why did these texts change?"
        className="h-9"
      />
      {draft ? (
        <label className="text-caption text-fg-muted flex items-center gap-3">
          <span className="shrink-0">Draft group</span>
          <Input
            name="group"
            defaultValue={DEFAULT_DRAFT_GROUP}
            title="Drafts in one group are published together."
            className="h-9"
          />
        </label>
      ) : null}
      <div className="flex items-center justify-end gap-2">
        <Button type="button" variant="ghost" size="sm" onClick={onDiscard}>
          Discard
        </Button>
        <Button
          type="submit"
          size="sm"
          variant={draft ? "draft" : "primary"}
          loading={apply.isPending}
          title="⌘ Enter or Ctrl Enter"
        >
          {draft ? "Save drafts" : "Save"}
        </Button>
      </div>
    </form>
  );
}
