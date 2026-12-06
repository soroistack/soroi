import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { Plus } from "lucide-react";
import { toast } from "sonner";
import { useTRPC } from "~/platform/trpc-client";
import { Button } from "~/ui/Button";
import { Dialog } from "~/ui/Dialog";
import { Field } from "~/ui/Field";
import { Input } from "~/ui/Input";
import { Textarea } from "~/ui/Textarea";

export function NewPrototypeDialog() {
  const trpc = useTRPC();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const create = useMutation(
    trpc.prototypes.create.mutationOptions({
      onSuccess: (created) =>
        navigate({
          to: "/p/$prototypeId",
          params: { prototypeId: created.id },
        }),
      onError: (error) => toast.error(error.message),
    }),
  );

  return (
    <Dialog
      open={open}
      onOpenChange={setOpen}
      trigger={
        <Button variant="primary">
          <Plus />
          New prototype
        </Button>
      }
      title="New prototype"
      description="Say what you want. The next page gives you a prompt for your agent."
    >
      <form
        className="flex flex-col gap-4"
        onSubmit={(event) => {
          event.preventDefault();
          const data = new FormData(event.currentTarget);
          create.mutate({
            title: String(data.get("title") ?? ""),
            brief: String(data.get("brief") ?? ""),
          });
        }}
      >
        <Field label="Title" htmlFor="new-title">
          <Input
            id="new-title"
            name="title"
            required
            maxLength={120}
            placeholder="Hero for the spring menu"
            autoFocus
          />
        </Field>
        <Field
          label="Brief"
          htmlFor="new-brief"
          hint="What it is for, what must be in it, the mood. Your agent reads this."
        >
          <Textarea
            id="new-brief"
            name="brief"
            maxLength={4000}
            placeholder="A hero for a small sourdough bakery in Kalamaja. Opening hours, the Saturday market stall, one photo. Warm, not rustic kitsch."
            className="min-h-28"
          />
        </Field>
        <div className="flex justify-end">
          <Button type="submit" variant="primary" loading={create.isPending}>
            Create
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
