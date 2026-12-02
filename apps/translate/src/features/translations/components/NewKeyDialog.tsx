import type { ProjectView } from "~/features/translations/translation-types";
import type { Edit } from "~/features/translations/translations";
import { useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { Plus } from "lucide-react";
import { useApplyEdits } from "~/features/translations/components/use-apply-edits";
import { Button } from "~/ui/Button";
import { Dialog } from "~/ui/Dialog";
import { Field } from "~/ui/Field";
import { Input } from "~/ui/Input";
import { Textarea } from "~/ui/Textarea";

export function NewKeyDialog({
  project,
  branch,
}: {
  project: ProjectView;
  // Null for main. On a branch, the key stays off main until the merge.
  branch: string | null;
}) {
  const [open, setOpen] = useState(false);
  const [key, setKey] = useState("");
  // Null until the person writes their own message. Until then it follows the key.
  const [message, setMessage] = useState<string | null>(null);
  const navigate = useNavigate({ from: "/p/$project/" });
  const apply = useApplyEdits(() => {
    setOpen(false);
    void navigate({
      search: (prev) => ({ ...prev, key: key.trim() }),
      resetScroll: false,
    });
    setKey("");
    setMessage(null);
  });

  function submit(form: FormData) {
    const name = key.trim();
    const edits: Edit[] = [
      {
        type: "createKey",
        key: name,
        description: String(form.get("description") ?? ""),
      },
    ];
    for (const locale of project.locales) {
      const value = String(form.get(`value-${locale.code}`) ?? "");
      if (value)
        edits.push({ type: "set", key: name, locale: locale.code, value });
    }
    apply.mutate({
      project: project.slug,
      branch: branch ?? undefined,
      message: String(form.get("message") ?? ""),
      edits,
    });
  }

  return (
    <Dialog
      open={open}
      onOpenChange={setOpen}
      trigger={
        <Button variant="primary" size="sm">
          <Plus />
          New key
        </Button>
      }
      title={branch ? `New key on ${branch}` : "New key"}
      description={
        branch
          ? "Main gets the key when the branch is merged. Dots group keys in the JSON files."
          : "Dots group keys in the JSON files: checkout.pay becomes checkout → pay."
      }
      size="lg"
    >
      <form action={submit} className="flex flex-col gap-4">
        <Field label="Key" htmlFor="new-key">
          <Input
            id="new-key"
            mono
            required
            value={key}
            onChange={(event) => setKey(event.target.value)}
            placeholder="checkout.pay_button"
          />
        </Field>
        <Field
          label="Note for translators"
          htmlFor="new-description"
          hint="Where the text shows, and how long it may be."
        >
          <Input id="new-description" name="description" />
        </Field>
        {project.locales.map((locale) => (
          <Field
            key={locale.code}
            label={`${locale.name} (${locale.code})`}
            htmlFor={`value-${locale.code}`}
          >
            <Textarea
              id={`value-${locale.code}`}
              name={`value-${locale.code}`}
              className="min-h-10"
            />
          </Field>
        ))}
        <Field label="Why" htmlFor="new-message">
          <Input
            id="new-message"
            name="message"
            required
            minLength={3}
            value={message ?? (key.trim() ? `Added ${key.trim()}` : "")}
            onChange={(event) => setMessage(event.target.value)}
            placeholder="Added checkout button, task ABC-42"
          />
        </Field>
        <div className="flex justify-end gap-2">
          <Button type="button" variant="ghost" onClick={() => setOpen(false)}>
            Cancel
          </Button>
          <Button type="submit" variant="primary" loading={apply.isPending}>
            Add key
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
