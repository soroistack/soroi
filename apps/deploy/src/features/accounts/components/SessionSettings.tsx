import { useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { toast } from "sonner";
import { authClient } from "~/features/accounts/auth-client";
import { authErrorMessage } from "~/features/accounts/auth-error-message";
import { Button } from "~/ui/Button";
import { Card } from "~/ui/Card";

export function SessionSettings() {
  const navigate = useNavigate();
  const [pending, setPending] = useState<"this" | "others" | null>(null);

  async function signOut() {
    setPending("this");
    const { error } = await authClient.signOut();
    if (error) {
      toast.error(authErrorMessage(error));
      setPending(null);
      return;
    }
    await navigate({ to: "/sign-in", replace: true });
  }

  async function signOutOthers() {
    setPending("others");
    const { error } = await authClient.revokeOtherSessions();
    setPending(null);
    if (error) toast.error(authErrorMessage(error));
    else toast.success("Signed out on every other device.");
  }

  return (
    <Card title="Sessions" description="Where you are signed in.">
      <div className="flex flex-wrap gap-2">
        <Button
          loading={pending === "others"}
          disabled={pending !== null}
          onClick={() => void signOutOthers()}
        >
          Sign out other devices
        </Button>
        <Button
          variant="ghost"
          loading={pending === "this"}
          disabled={pending !== null}
          onClick={() => void signOut()}
        >
          Sign out
        </Button>
      </div>
    </Card>
  );
}
