import { useState } from "react";
import { Button, PageHeader, TextField, inputClasses } from "@soroi/ui";
import {
  useMutation,
  useQueryClient,
  useSuspenseQuery,
} from "@tanstack/react-query";
import { Link, useNavigate } from "@tanstack/react-router";
import { Sparkles } from "lucide-react";
import { toast } from "sonner";
import { LanguagePicker } from "~/features/languages/components/LanguagePicker";
import { BRIEF_EXAMPLES } from "~/features/posts/brief-examples";
import { HowItWorks } from "~/features/posts/components/HowItWorks";
import { postFieldsSchema } from "~/features/posts/post-fields";
import { useTRPC } from "~/platform/trpc-client";

const EMPTY = { title: "", brand: "", brief: "", link: "" };

export function NewPostPage() {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const { data: languages } = useSuspenseQuery(
    trpc.languages.list.queryOptions(),
  );
  const [fields, setFields] = useState(EMPTY);
  const [languageId, setLanguageId] = useState<string | null>(
    languages[0]?.id ?? null,
  );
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

  function submit() {
    const parsed = postFieldsSchema.safeParse({ ...fields, languageId });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? "Check the fields.");
      return;
    }
    setError(null);
    create.mutate(parsed.data);
  }

  const set = (key: keyof typeof EMPTY) => (value: string) =>
    setFields({ ...fields, [key]: value });

  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col gap-8 px-4 py-6 sm:px-8 sm:py-10">
      <PageHeader
        title="New post"
        description="Describe what you promote. Your AI agent reads the brief over Connect AI and makes four designs and four copies when you ask it."
      />
      <HowItWorks />
      <form
        action={submit}
        className="rounded-panel border-line bg-surface flex flex-col gap-5 border p-6"
      >
        <div className="flex flex-col gap-2">
          <span className="text-fg-subtle text-caption">
            No idea where to start? Fill in an example:
          </span>
          <div className="flex flex-wrap gap-1.5">
            {BRIEF_EXAMPLES.map((example) => (
              <Button
                key={example.label}
                size="sm"
                variant="secondary"
                onClick={() => setFields(example.fields)}
              >
                {example.label}
              </Button>
            ))}
          </div>
        </div>
        <TextField
          label="What is the post about?"
          value={fields.title}
          onChange={(event) => set("title")(event.target.value)}
          placeholder="Spring sale: 20% off all plans"
          required
        />
        <label className="flex flex-col gap-1.5">
          <span className="text-sm font-medium">Brief</span>
          <textarea
            rows={6}
            value={fields.brief}
            onChange={(event) => set("brief")(event.target.value)}
            placeholder="Acme sends invoices for freelancers. 20% off every plan until April 30. For people who hate chasing payments."
            className={`${inputClasses} resize-y py-2.5 leading-relaxed`}
          />
          <span className="text-fg-subtle text-caption">
            Good briefs answer four things: what it is, who it is for, the offer
            or the news, and the deadline. Add words to use or avoid.
          </span>
        </label>
        <div className="grid gap-5 sm:grid-cols-2">
          <TextField
            label="Brand on the post"
            value={fields.brand}
            onChange={(event) => set("brand")(event.target.value)}
            placeholder="Acme"
          />
          <TextField
            label="Link"
            type="url"
            value={fields.link}
            onChange={(event) => set("link")(event.target.value)}
            placeholder="https://acme.example/spring"
          />
        </div>
        <label className="flex flex-col gap-1.5">
          <span className="text-sm font-medium">Design language</span>
          <LanguagePicker
            languages={languages}
            value={languageId}
            onChange={setLanguageId}
          />
          <span className="text-fg-subtle text-caption">
            {languages.length === 0 ? (
              <>
                Posts of one brand should look alike.{" "}
                <Link
                  to="/languages"
                  className="text-fg underline underline-offset-2"
                >
                  Make a design language
                </Link>{" "}
                for your colors, fonts and voice.
              </>
            ) : (
              "Every design of this post takes its colors, fonts and voice."
            )}
          </span>
        </label>
        {error ? <p className="text-danger text-sm">{error}</p> : null}
        <div className="flex items-center justify-end gap-3">
          <p className="text-fg-subtle text-caption">
            Then tell your AI agent: “Do the open requests in Soroi Marketing.”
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
