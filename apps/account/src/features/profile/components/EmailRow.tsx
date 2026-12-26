import type { AuthError } from "@soroi/auth/errors";
import { useState } from "react";
import { useRouter } from "@tanstack/react-router";
import { toast } from "sonner";
import { ReauthError } from "~/features/profile/components/ReauthError";
import { makeMainEmail, removeEmail } from "~/features/profile/functions";
import { Badge } from "~/ui/Badge";
import { Button } from "~/ui/Button";
import { SettingRow } from "~/ui/SettingRow";
import { TextField } from "~/ui/TextField";

const CHANGES = {
  main: {
    text: "It then resets your password and gets the security notices. Workspaces that follow your main e-mail show it too. We send a notice to the old one.",
    submit: "Make main",
    done: "Main e-mail changed",
    run: makeMainEmail,
  },
  remove: {
    text: "You can no longer sign in with it, and a Google account with this address is disconnected. Workspaces that show it show your main e-mail instead. We send a notice to it.",
    submit: "Remove e-mail",
    done: "E-mail removed",
    run: removeEmail,
  },
};

export function EmailRow({
  email,
  isMain,
  workspaces,
  hasPassword,
}: {
  email: string;
  isMain: boolean;
  workspaces: string[];
  hasPassword: boolean;
}) {
  const router = useRouter();
  const [asking, setAsking] = useState<keyof typeof CHANGES | null>(null);
  const [error, setError] = useState<AuthError | null>(null);
  const [pending, setPending] = useState(false);
  const change = asking && CHANGES[asking];
  const ask = (next: typeof asking) => {
    setError(null);
    setAsking(next);
  };
  const shownIn = workspaces.length
    ? `People in ${workspaces.join(", ")} see it.`
    : null;
  return (
    <SettingRow
      label={
        <span className="flex flex-wrap items-center gap-2">
          <span className="min-w-0 break-all">{email}</span>
          {isMain ? <Badge tone="accent">Main</Badge> : null}
        </span>
      }
      value={
        shownIn ??
        (isMain
          ? "Resets your password and gets security notices."
          : "Signs in with your password. No workspace shows it.")
      }
      action={
        isMain || asking ? null : (
          <>
            <Button size="sm" onClick={() => ask("main")}>
              Make main
            </Button>
            <Button size="sm" variant="ghost" onClick={() => ask("remove")}>
              Remove
            </Button>
          </>
        )
      }
    >
      {change ? (
        <form
          className="flex flex-col gap-3"
          onSubmit={async (event) => {
            event.preventDefault();
            const form = new FormData(event.currentTarget);
            setPending(true);
            const result = await change.run({
              data: {
                email,
                password: hasPassword
                  ? String(form.get("password"))
                  : undefined,
              },
            });
            setPending(false);
            if (!result.ok) return setError(result.error);
            setAsking(null);
            toast.success(change.done);
            await router.invalidate();
          }}
        >
          <p className="text-fg-muted max-w-xl text-sm">{change.text}</p>
          {hasPassword ? (
            <TextField
              label="Your password"
              name="password"
              type="password"
              autoComplete="current-password"
              required
              autoFocus
              className="max-w-sm"
            />
          ) : null}
          <ReauthError error={error} />
          <div className="flex gap-2">
            <Button
              type="submit"
              variant={asking === "remove" ? "danger" : "primary"}
              size="sm"
              loading={pending}
            >
              {change.submit}
            </Button>
            <Button variant="ghost" size="sm" onClick={() => ask(null)}>
              Cancel
            </Button>
          </div>
        </form>
      ) : null}
    </SettingRow>
  );
}
