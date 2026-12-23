import { useState } from "react";
import { useRouter } from "@tanstack/react-router";
import { Plus } from "lucide-react";
import { AddEmailForm } from "~/features/profile/components/AddEmailForm";
import { Button } from "~/ui/Button";

// Sits below the list of e-mails, so it does not look like one of them.
export function AddEmail({
  own,
  hasPassword,
  canAdd,
}: {
  own: string[];
  hasPassword: boolean;
  canAdd: boolean;
}) {
  const router = useRouter();
  const [adding, setAdding] = useState(false);
  if (!canAdd)
    return (
      <p className="text-fg-muted text-sm">
        You cannot add an e-mail yet, because e-mail is not set up here.
      </p>
    );
  if (!adding)
    return (
      <Button className="self-start" onClick={() => setAdding(true)}>
        <Plus />
        Add another e-mail
      </Button>
    );
  return (
    <div className="rounded-panel bg-raised flex flex-col gap-4 p-4 sm:p-5">
      <div className="flex flex-col gap-0.5">
        <h3 className="text-sm font-medium">Add another e-mail</h3>
        <p className="text-fg-muted text-sm">
          For example the one from your company. We send a link to confirm it.
        </p>
      </div>
      <AddEmailForm
        own={own}
        next="/profile"
        hasPassword={hasPassword}
        onCancel={() => setAdding(false)}
        onSent={() => {
          setAdding(false);
          void router.invalidate();
        }}
      />
    </div>
  );
}
