import { useState } from "react";
import { useRouter } from "@tanstack/react-router";
import { toast } from "sonner";
import { renameSelf } from "~/features/profile/functions";
import { authMessage } from "~/ui/auth-message";
import { Button } from "~/ui/Button";
import { FormError } from "~/ui/FormError";
import { SettingRow } from "~/ui/SettingRow";
import { TextField } from "~/ui/TextField";

export function NameRow({ name }: { name: string | null }) {
  const router = useRouter();
  const [editing, setEditing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  return (
    <SettingRow
      label="Name"
      value={name ?? "No name yet"}
      action={
        editing ? null : (
          <Button size="sm" onClick={() => setEditing(true)}>
            Edit
          </Button>
        )
      }
    >
      {editing ? (
        <form
          className="flex flex-col gap-3"
          onSubmit={async (event) => {
            event.preventDefault();
            const form = new FormData(event.currentTarget);
            setPending(true);
            const result = await renameSelf({
              data: { name: String(form.get("name")) },
            });
            setPending(false);
            if (!result.ok) return setError(authMessage(result.error));
            setError(null);
            setEditing(false);
            toast.success("Name saved");
            await router.invalidate();
          }}
        >
          <TextField
            label="Your name"
            name="name"
            defaultValue={name ?? ""}
            autoComplete="name"
            maxLength={200}
            required
            autoFocus
            className="max-w-sm"
          />
          <FormError message={error} />
          <div className="flex gap-2">
            <Button type="submit" variant="primary" size="sm" loading={pending}>
              Save name
            </Button>
            <Button variant="ghost" size="sm" onClick={() => setEditing(false)}>
              Cancel
            </Button>
          </div>
        </form>
      ) : null}
    </SettingRow>
  );
}
