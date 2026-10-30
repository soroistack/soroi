import type { KeyboardEvent, RefObject } from "react";
import { useEffect, useState } from "react";
import { ArrowUp, Square } from "lucide-react";
import { MAX_PROMPT_LENGTH } from "~/features/assistant/assistant";
import {
  clearDraftPrompt,
  readDraftPrompt,
} from "~/features/assistant/assistant-store";
import { IconButton } from "~/ui/IconButton";

interface AssistantComposerProps {
  disabled: boolean;
  streaming: boolean;
  inputRef: RefObject<HTMLTextAreaElement | null>;
  onSend: (message: string) => void;
  onStop: () => void;
}

export function AssistantComposer({
  disabled,
  streaming,
  inputRef,
  onSend,
  onStop,
}: AssistantComposerProps) {
  // The panel mounts the composer when it opens, so a pre-filled prompt is read once here.
  const [draft, setDraft] = useState(() => readDraftPrompt() ?? "");
  const canSend = !disabled && !streaming && draft.trim() !== "";

  useEffect(() => clearDraftPrompt(), []);

  function submit() {
    if (!canSend) return;
    onSend(draft);
    setDraft("");
  }

  function onKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (
      event.key === "Enter" &&
      !event.shiftKey &&
      !event.nativeEvent.isComposing
    ) {
      event.preventDefault();
      submit();
    }
  }

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        submit();
      }}
      className="border-line flex flex-col gap-1.5 border-t p-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))]"
    >
      <div className="rounded-control border-line-strong bg-raised/60 focus-within:border-plasma/60 flex items-end gap-2 border p-1.5 pl-3 transition-[border-color] duration-150">
        <label htmlFor="assistant-input" className="sr-only">
          Message the assistant
        </label>
        <textarea
          id="assistant-input"
          ref={inputRef}
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          onKeyDown={onKeyDown}
          disabled={disabled}
          maxLength={MAX_PROMPT_LENGTH}
          rows={1}
          placeholder={
            disabled
              ? "The assistant is off."
              : "Ask about your infrastructure…"
          }
          className="text-fg placeholder:text-fg-subtle [field-sizing:content] max-h-40 min-h-9 flex-1 resize-none bg-transparent py-1.5 text-sm leading-relaxed outline-none focus-visible:shadow-none focus-visible:outline-none disabled:cursor-not-allowed"
        />
        {streaming ? (
          <IconButton
            size="sm"
            label="Stop the answer"
            icon={<Square className="fill-current" />}
            onClick={onStop}
            className="text-plasma"
          />
        ) : (
          <IconButton
            size="sm"
            type="submit"
            label="Send"
            icon={<ArrowUp />}
            disabled={!canSend}
            className="bg-plasma/15 text-plasma hover:bg-plasma/25 hover:text-plasma"
          />
        )}
      </div>
      <p className="text-fg-subtle px-1 text-xs">
        Enter sends. Shift+Enter adds a line. Paid and destructive changes wait
        for your approval.
      </p>
    </form>
  );
}
