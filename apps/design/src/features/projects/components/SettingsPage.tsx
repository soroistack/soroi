import { useState } from "react";
import {
  useMutation,
  useQueryClient,
  useSuspenseQuery,
} from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { ShieldCheck } from "lucide-react";
import { toast } from "sonner";
import { useTRPC } from "~/platform/trpc-client";
import { Button } from "~/ui/Button";
import { buttonVariants } from "~/ui/button-variants";
import { Field } from "~/ui/Field";
import { Input } from "~/ui/Input";
import { Textarea } from "~/ui/Textarea";

const RULES_EXAMPLE = `Kalda's apps share one look: warm paper background ($paper), ink text ($ink), rye brown for actions ($rye).
Headlines in Fraunces, body in IBM Plex Sans.
Buttons are 44px tall with 8px corners. Prices always show two decimals and "€" after the number.`;

export function SettingsPage({ slug }: { slug: string }) {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const { data: project } = useSuspenseQuery(
    trpc.projects.get.queryOptions({ project: slug }),
  );
  const [name, setName] = useState(project.name);
  const [designRules, setDesignRules] = useState(project.designRules);
  const save = useMutation(
    trpc.projects.updateSettings.mutationOptions({
      onSuccess: async () => {
        await queryClient.invalidateQueries({
          queryKey: trpc.projects.get.queryKey({ project: slug }),
        });
        toast.success("Saved.");
      },
      onError: (error) => toast.error(error.message),
    }),
  );

  return (
    <main className="mx-auto flex w-full max-w-2xl flex-col gap-8 px-4 py-10 sm:px-8">
      <div className="flex items-center justify-between gap-4">
        <h1 className="text-title font-semibold tracking-tight">Settings</h1>
        <Link
          to="/p/$project"
          params={{ project: slug }}
          search={{}}
          className={buttonVariants({ variant: "secondary" })}
        >
          Open editor
        </Link>
      </div>
      <form
        className="rounded-panel border-line bg-surface flex flex-col gap-6 border p-6"
        action={() => save.mutate({ project: slug, name, designRules })}
      >
        <Field label="Name" htmlFor="name">
          <Input
            id="name"
            value={name}
            onChange={(event) => setName(event.target.value)}
            required
          />
        </Field>
        <div className="flex flex-col gap-3">
          <h2 className="text-fg text-sm font-semibold">Team design rules</h2>
          <p className="text-fg-muted text-caption max-w-prose">
            Every AI that edits this project reads these rules before it
            designs. Write them like a brief for a new designer on the team.
          </p>
          <Textarea
            id="rules"
            aria-label="Team design rules"
            value={designRules}
            placeholder={RULES_EXAMPLE}
            onChange={(event) => setDesignRules(event.target.value)}
            className="min-h-48 font-mono text-xs"
          />
          <p className="border-line bg-raised/40 rounded-control text-fg-muted text-caption flex gap-2.5 border px-3 py-2.5">
            <ShieldCheck className="text-accent mt-0.5 size-4 shrink-0" />
            Kata checks every AI change on top of your rules: no placeholder
            names or prices, no emojis, no stock AI fonts, readable contrast,
            and colors from your tokens.
          </p>
        </div>
        <Button
          type="submit"
          variant="primary"
          loading={save.isPending}
          className="self-start"
        >
          Save
        </Button>
      </form>
    </main>
  );
}
