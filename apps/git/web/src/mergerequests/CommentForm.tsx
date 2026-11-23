import { Button } from "../ui/Button";
import { FormError } from "../ui/FormError";
import { noAutofill } from "../ui/noAutofill";
import { TextArea } from "../ui/TextArea";
import { useAction } from "../ui/useAction";

type Props = { onSubmit: (body: string) => Promise<void>; onCancel?: () => void; placeholder?: string; autoFocus?: boolean };

// CommentForm submits with the button or with ⌘Enter.
export function CommentForm({ onSubmit, onCancel, placeholder = "Leave a comment. Markdown works.", autoFocus }: Props) {
  const send = useAction(async (form: HTMLFormElement) => {
    const body = String(new FormData(form).get("body") ?? "").trim();
    if (!body) return;
    await onSubmit(body);
    form.reset();
  });
  return (
    <form
      className="space-y-2"
      onSubmit={(e) => {
        e.preventDefault();
        send.run(e.currentTarget);
      }}
    >
      <TextArea
        name="body"
        rows={3}
        placeholder={placeholder}
        autoFocus={autoFocus}
        {...noAutofill}
        onKeyDown={(e) => {
          if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) {
            e.preventDefault();
            e.currentTarget.form?.requestSubmit();
          }
          if (e.key === "Escape" && onCancel) onCancel();
        }}
      />
      <FormError message={send.error} />
      <div className="flex items-center justify-end gap-2">
        <span className="mr-auto hidden text-xs text-fg-subtle sm:inline">⌘ Enter to send</span>
        {onCancel && (
          <Button type="button" variant="ghost" size="sm" onClick={onCancel}>
            Cancel
          </Button>
        )}
        <Button variant="primary" size="sm" disabled={send.busy}>
          Comment
        </Button>
      </div>
    </form>
  );
}
