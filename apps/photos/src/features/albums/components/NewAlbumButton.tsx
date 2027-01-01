import { useState } from "react";
import { Button, Modal, TextField } from "@soroi/ui";
import { useMutation } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { Plus } from "lucide-react";
import { toast } from "sonner";
import { useTRPC } from "~/platform/trpc-client";

export function NewAlbumButton() {
  const trpc = useTRPC();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [id, setId] = useState("");
  const [title, setTitle] = useState("");
  const create = useMutation(
    trpc.albums.create.mutationOptions({
      onSuccess: ({ id }) =>
        void navigate({ to: "/albums/$albumId", params: { albumId: id } }),
      onError: (error) => toast.error(error.message),
    }),
  );
  return (
    <>
      <Button
        variant="primary"
        size="sm"
        onClick={() => {
          setId(crypto.randomUUID());
          setOpen(true);
        }}
      >
        <Plus />
        New album
      </Button>
      {open ? (
        <Modal title="New album" onClose={() => setOpen(false)}>
          <form
            className="flex flex-col gap-4"
            onSubmit={(event) => {
              event.preventDefault();
              create.mutate({ id, title });
            }}
          >
            <TextField
              label="Name"
              autoFocus
              value={title}
              onChange={(event) => setTitle(event.target.value)}
              placeholder="Summer in Saaremaa"
            />
            <div className="flex justify-end">
              <Button
                type="submit"
                variant="primary"
                loading={create.isPending}
                disabled={!title.trim()}
              >
                Make album
              </Button>
            </div>
          </form>
        </Modal>
      ) : null}
    </>
  );
}
