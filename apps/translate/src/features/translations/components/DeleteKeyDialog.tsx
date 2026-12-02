import { useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { Trash2 } from "lucide-react";
import { useApplyEdits } from "~/features/translations/components/use-apply-edits";
import { Button } from "~/ui/Button";
import { Dialog } from "~/ui/Dialog";
import { Field } from "~/ui/Field";
import { Input } from "~/ui/Input";

export function DeleteKeyDialog({
  slug,
  keyName,
  branch,
}: {
  slug: string;
  keyName: string;
  // Null for main. A branch deletes only keys it added.
  branch: string | null;
}) {
  const [open, setOpen] = useState(false);
  const navigate = useNavigate({ from: "/p/$project/" });
  const apply = useApplyEdits(() => {
    setOpen(false);
    void navigate({
      search: (prev) => ({ ...prev, key: undefined }),
      resetScroll: false,
    });
  });
  return (
    <Dialog
      open={open}
      onOpenChange={setOpen}
      trigger={
        <Button variant="ghost" size="sm" className="text-danger self-start">
          <Trash2 />
          Delete key
        </Button>
      }
      title={`Delete ${keyName}?`}
      description={
        branch
          ? `The key and its texts go away from ${branch}. Main never had it.`
          : "Its texts go away in every language. The history keeps them, and the next translate pull removes the key from the files."
      }
      size="sm"
    >
      <form
        className="flex flex-col gap-4"
        action={(form) =>
          apply.mutate({
            project: slug,
            branch: branch ?? undefined,
            message: String(form.get("message") ?? ""),
            edits: [{ type: "deleteKey", key: keyName }],
          })
        }
      >
        <Field label="Why" htmlFor="delete-message">
          <Input
            id="delete-message"
            name="message"
            required
            minLength={3}
            placeholder="Old checkout removed, task ABC-42"
          />
        </Field>
        <Button type="submit" variant="danger" loading={apply.isPending}>
          Delete key
        </Button>
      </form>
    </Dialog>
  );
}
