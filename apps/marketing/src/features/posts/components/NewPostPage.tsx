import { useState } from "react";
import { Button, PageHeader, TextField, inputClasses } from "@soroi/ui";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { Sparkles } from "lucide-react";
import { toast } from "sonner";
import { postFieldsSchema } from "~/features/posts/post-fields";
import { useTRPC } from "~/platform/trpc-client";

export function NewPostPage() {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const [error, setError] = useState<string | null>(null);
  const create = useMutation(
    trpc.posts.create.mutationOptions({
      onSuccess: async ({ id }) => {
        await queryClient.invalidateQueries({
          queryKey: trpc.posts.list.queryKey(),
        });
        void navigate({ to: "/p/$postId", params: { postId: id } });
      },
      onError: (failure) => toast.error(failure.message),
    }),
  );

  function submit(form: FormData) {
    const parsed = postFieldsSchema.safeParse({
      title: form.get("title"),
      brand: form.get("brand"),
      brief: form.get("brief"),
      link: form.get("link"),
    });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? "Check the fields.");
      return;
    }
    setError(null);
    create.mutate(parsed.data);
  }

  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col gap-8 px-4 py-6 sm:px-8 sm:py-10">
      <PageHeader
        title="New post"
        description="Tell your AI what you promote. It makes four designs and four copies to pick from."
      />
      <form
        action={submit}
        className="rounded-panel border-line bg-surface flex flex-col gap-5 border p-6"
      >
        <TextField
          label="What is the post about?"
          name="title"
          placeholder="Spring sale: 20% off all plans"
          required
        />
        <TextField label="Brand on the post" name="brand" placeholder="Acme" />
        <label className="flex flex-col gap-1.5">
          <span className="text-sm font-medium">Brief</span>
          <textarea
            name="brief"
            rows={6}
            placeholder="What is it, who is it for, what should they do? Add the offer, the tone and words to use or avoid."
            className={`${inputClasses} resize-y py-2.5 leading-relaxed`}
          />
        </label>
        <TextField
          label="Link"
          name="link"
          type="url"
          placeholder="https://acme.com/spring"
        />
        {error ? <p className="text-danger text-sm">{error}</p> : null}
        <div className="flex items-center justify-end gap-3">
          <p className="text-fg-subtle text-caption">
            Your AI agent picks this up over Connect AI.
          </p>
          <Button type="submit" variant="primary" loading={create.isPending}>
            <Sparkles />
            Create post
          </Button>
        </div>
      </form>
    </div>
  );
}
