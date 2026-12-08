import type { FormEvent } from "react";
import { useState } from "react";
import { Button, Modal, TextField } from "@soroi/ui";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { publicPageUrl } from "~/features/pages/public-url";
import { slugFrom, slugProblem } from "~/features/pages/slug";
import { useTRPC } from "~/platform/trpc-client";

export function NewPageDialog({ onClose }: { onClose: () => void }) {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const [title, setTitle] = useState("");
  const [slug, setSlug] = useState<string | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const shownSlug = slug ?? slugFrom(title);
  const create = useMutation(
    trpc.pages.create.mutationOptions({
      onError: (error) => setProblem(error.message),
      onSuccess: async ({ id }) => {
        await queryClient.invalidateQueries({ queryKey: trpc.pages.pathKey() });
        onClose();
        void navigate({ to: "/pages/$pageId", params: { pageId: id } });
      },
    }),
  );

  function submit(event: FormEvent) {
    event.preventDefault();
    const slugIssue = slugProblem(shownSlug);
    if (slugIssue) return setProblem(slugIssue);
    create.mutate({ title, slug: shownSlug, published: false });
  }

  return (
    <Modal title="New status page" onClose={onClose}>
      <form onSubmit={submit} className="flex flex-col gap-4">
        <TextField
          label="Title"
          value={title}
          onChange={(event) => setTitle(event.target.value)}
          placeholder="Acme"
          required
          autoFocus
          maxLength={80}
        />
        <TextField
          label="Address"
          value={shownSlug}
          onChange={(event) => setSlug(event.target.value.toLowerCase())}
          placeholder="acme"
          required
          spellCheck={false}
          maxLength={40}
        />
        <p className="text-fg-subtle text-caption font-mono break-all">
          {publicPageUrl(shownSlug || "…")}
        </p>
        {problem ? <p className="text-danger text-sm">{problem}</p> : null}
        <div className="flex justify-end gap-2">
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" variant="primary" loading={create.isPending}>
            Create page
          </Button>
        </div>
      </form>
    </Modal>
  );
}
