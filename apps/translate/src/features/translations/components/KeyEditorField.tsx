import type { KeyboardEvent, ReactNode } from "react";
import type { EditMode } from "~/features/translations/translation-types";
import { useNavigate } from "@tanstack/react-router";
import { cn } from "~/ui/class-names";

interface KeyEditorFieldProps {
  keyName: string;
  locale: { code: string; name: string };
  isSource: boolean;
  live: string | null;
  draft: string | null;
  draftGroup: string | null;
  mode: EditMode;
  // The unsaved text, or null when the field has no pending edit.
  pending: string | null;
  previousKey: string | undefined;
  nextKey: string | undefined;
  // Null drops the pending edit.
  onChange: (value: string | null) => void;
  // Shown under the field, e.g. that the text may be out of sync.
  notice?: ReactNode;
}

export function KeyEditorField({
  keyName,
  locale,
  isSource,
  live,
  draft,
  draftGroup,
  mode,
  pending,
  previousKey,
  nextKey,
  onChange,
  notice,
}: KeyEditorFieldProps) {
  const navigate = useNavigate({ from: "/p/$project/" });
  // A draft edit starts from the current draft, so a second edit refines it.
  const base = mode === "draft" ? (draft ?? live ?? "") : (live ?? "");
  const changed = pending !== null;
  const fieldId = `field-${locale.code}`;

  function onKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if ((event.metaKey || event.ctrlKey) && event.key === "Enter") {
      event.preventDefault();
      document.querySelector<HTMLFormElement>("#save-footer")?.requestSubmit();
    }
    if (event.key === "Escape" && changed) {
      event.preventDefault();
      onChange(null);
    }
    if (
      event.altKey &&
      (event.key === "ArrowUp" || event.key === "ArrowDown")
    ) {
      const target = event.key === "ArrowUp" ? previousKey : nextKey;
      if (!target) return;
      event.preventDefault();
      // The editor remounts for the new key, so the same language field gets focus again.
      void navigate({
        search: (prev) => ({ ...prev, key: target }),
        replace: true,
        resetScroll: false,
      }).then(() =>
        document
          .querySelector<HTMLTextAreaElement>(
            `[data-editor-field="${locale.code}"]`,
          )
          ?.focus(),
      );
    }
  }

  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex items-center gap-2">
        <label
          htmlFor={fieldId}
          className="text-caption flex items-center gap-1.5"
        >
          <span className="text-fg-muted font-mono uppercase">
            {locale.code}
          </span>
          <span>{locale.name}</span>
          {isSource ? <span className="text-fg-subtle">· source</span> : null}
        </label>
        <span className="ml-auto flex items-center gap-2">
          {changed ? (
            <button
              type="button"
              onClick={() => onChange(null)}
              className="text-2xs text-accent cursor-pointer hover:underline"
            >
              Undo
            </button>
          ) : null}
          {mode === "draft" && draft !== null && !changed ? (
            <span className="text-2xs text-plasma">Draft · {draftGroup}</span>
          ) : null}
        </span>
      </div>
      <textarea
        id={fieldId}
        data-editor-field={locale.code}
        rows={1}
        value={pending ?? base}
        placeholder={
          mode === "draft" ? "Draft text" : `No ${locale.name} text yet`
        }
        onChange={(event) => {
          const value = event.currentTarget.value;
          onChange(value === base ? null : value);
        }}
        onKeyDown={onKeyDown}
        aria-describedby={`${fieldId}-key`}
        className={cn(
          "bg-raised/40 border-line-strong text-fg placeholder:text-fg-subtle rounded-control focus-visible:shadow-focus block field-sizing-content min-h-11 w-full resize-none border px-3 py-2.5 text-sm transition-[border-color,box-shadow] focus-visible:outline-none",
          mode === "draft"
            ? "focus-visible:border-plasma/70"
            : "focus-visible:border-accent/70",
          changed &&
            (mode === "draft" ? "border-plasma/60" : "border-accent/60"),
        )}
      />
      <span id={`${fieldId}-key`} className="sr-only">
        {keyName}
      </span>
      {changed ? null : notice}
      {mode === "live" && draft !== null ? (
        <p className="text-caption border-plasma/30 bg-plasma/6 rounded-lg border px-3 py-2">
          <span className="text-2xs text-plasma block">
            Draft for {draftGroup}
          </span>
          <span className="text-fg-muted break-words whitespace-pre-wrap">
            {draft}
          </span>
        </p>
      ) : null}
    </div>
  );
}
