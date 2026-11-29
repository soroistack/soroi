import { useState } from "react";
import { deleteWorkspace } from "~/features/workspace/functions";
import { authMessage } from "~/ui/auth-message";
import { Button } from "~/ui/Button";
import { FormError } from "~/ui/FormError";
import { Modal } from "~/ui/Modal";
import { TextField } from "~/ui/TextField";

export function DeleteWorkspaceModal({
  name,
  memberCount,
  onClose,
}: {
  name: string;
  memberCount: number;
  onClose: () => void;
}) {
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  return (
    <Modal title={`Delete ${name}`} onClose={onClose}>
      <form
        className="flex flex-col gap-5"
        onSubmit={async (event) => {
          event.preventDefault();
          const form = new FormData(event.currentTarget);
          if (String(form.get("confirm")).trim() !== name) {
            return setError(`Type ${name} to confirm.`);
          }
          setPending(true);
          const result = await deleteWorkspace();
          setPending(false);
          if (!result.ok) return setError(authMessage(result.error));
          window.location.assign(result.next);
        }}
      >
        <p className="text-fg-muted text-sm">
          This deletes the workspace and its data in every Soroi app: secrets,
          servers, repositories and the rest.{" "}
          {memberCount > 1
            ? `The other ${memberCount - 1} ${memberCount === 2 ? "person loses" : "people lose"} access at once. `
            : null}
          It cannot be undone.
        </p>
        <TextField
          label={`Type ${name} to confirm`}
          name="confirm"
          autoComplete="off"
          spellCheck={false}
          required
          autoFocus
        />
        <FormError message={error} />
        <div className="flex flex-wrap justify-end gap-2">
          <Button variant="ghost" onClick={onClose}>
            Keep workspace
          </Button>
          <Button type="submit" variant="danger" loading={pending}>
            Delete workspace
          </Button>
        </div>
      </form>
    </Modal>
  );
}
