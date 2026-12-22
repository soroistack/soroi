import { useState } from "react";
import { messages } from "@soroi/auth/errors";
import { useQueryClient } from "@tanstack/react-query";
import {
  useNavigate,
  useRouteContext,
  useRouter,
} from "@tanstack/react-router";
import { AuthLayout } from "~/features/session/components/AuthLayout";
import { createWorkspace } from "~/features/session/functions";
import { Button } from "~/ui/Button";
import { TextField } from "~/ui/TextField";

export function WelcomePage() {
  const router = useRouter();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { firstWorkspace } = useRouteContext({ from: "/welcome" });
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  return (
    <AuthLayout
      title="New workspace"
      description="A workspace is you, your family or your team. Every Soroi app shows the same workspaces and the same people."
    >
      <form
        method="post"
        className="flex flex-col gap-4"
        onSubmit={async (event) => {
          event.preventDefault();
          const name = String(new FormData(event.currentTarget).get("name"));
          setPending(true);
          const result = await createWorkspace({ data: { name } });
          setPending(false);
          if (!result.ok) return setError(messages.en[result.error]);
          queryClient.clear();
          await router.invalidate();
          await navigate({ to: firstWorkspace ? "/welcome/apps" : "/" });
        }}
      >
        <TextField
          label="Workspace name"
          name="name"
          placeholder="Acme"
          maxLength={60}
          required
          autoFocus
        />
        {error ? <p className="text-danger text-sm">{error}</p> : null}
        <Button type="submit" variant="primary" loading={pending}>
          Create workspace
        </Button>
      </form>
    </AuthLayout>
  );
}
