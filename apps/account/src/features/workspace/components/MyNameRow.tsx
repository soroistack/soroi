import { useState } from "react";
import { useRouter } from "@tanstack/react-router";
import { toast } from "sonner";
import { setMyName } from "~/features/workspace/functions";
import { authMessage } from "~/ui/auth-message";
import { Button } from "~/ui/Button";
import { FormError } from "~/ui/FormError";
import { SettingRow } from "~/ui/SettingRow";
import { TextField } from "~/ui/TextField";

export function MyNameRow({
  workspaceName,
  own,
  account,
}: {
  workspaceName: string;
  own: string | null;
  account: string | null;
}) {
  const router = useRouter();
  const [editing, setEditing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  const save = async (name: string) => {
    setPending(true);
    const result = await setMyName({ data: { name } });
    setPending(false);
    if (!result.ok) return setError(authMessage(result.error));
    setError(null);
    setEditing(false);
    toast.success(name.trim() ? "Name saved" : "Back to your account name");
    await router.invalidate();
  };

  return (
    <SettingRow
      label="Your name here"
      value={
        own
          ? `People in ${workspaceName} see you as ${own}. Your account name is ${account ?? "not set"}.`
          : `People in ${workspaceName} see your account name${account ? `, ${account}` : ""}. Set another name for this workspace only.`
      }
      action={
        editing ? null : (
          <Button size="sm" onClick={() => setEditing(true)}>
            {own ? "Edit" : "Set name"}
          </Button>
        )
      }
    >
      {editing ? (
        <form
          className="flex flex-col gap-3"
          onSubmit={(event) => {
            event.preventDefault();
            const form = new FormData(event.currentTarget);
            void save(String(form.get("name")));
          }}
        >
          <TextField
            label={`Your name in ${workspaceName}`}
            name="name"
            defaultValue={own ?? ""}
            placeholder={account ?? undefined}
            autoComplete="name"
            maxLength={200}
            autoFocus
            className="max-w-sm"
          />
          <FormError message={error} />
          <div className="flex gap-2">
            <Button type="submit" variant="primary" size="sm" loading={pending}>
              Save name
            </Button>
            {own ? (
              <Button
                variant="ghost"
                size="sm"
                disabled={pending}
                onClick={() => void save("")}
              >
                Use account name
              </Button>
            ) : null}
            <Button variant="ghost" size="sm" onClick={() => setEditing(false)}>
              Cancel
            </Button>
          </div>
        </form>
      ) : null}
    </SettingRow>
  );
}
