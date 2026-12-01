import type {
  Language,
  LanguageColors,
  LanguageInput,
} from "~/features/languages/language";
import { useState } from "react";
import { Button, ConfirmButton, TextField, inputClasses } from "@soroi/ui";
import {
  useMutation,
  useQueryClient,
  useSuspenseQuery,
} from "@tanstack/react-query";
import { Link, useNavigate, useParams } from "@tanstack/react-router";
import { ArrowLeft } from "lucide-react";
import { toast } from "sonner";
import { PostCanvas } from "~/features/designs/components/PostCanvas";
import { FONTS } from "~/features/designs/spec";
import { ColorField } from "~/features/languages/components/ColorField";
import { languageInputSchema } from "~/features/languages/language";
import { SAMPLE_COPY, SAMPLE_SPECS } from "~/features/languages/sample-copy";
import { LanguagePostTypes } from "~/features/post-types/components/LanguagePostTypes";
import { useTRPC } from "~/platform/trpc-client";

const COLORS: { key: keyof LanguageColors; label: string; hint: string }[] = [
  { key: "background", label: "Background", hint: "The ground of every post." },
  { key: "surface", label: "Card", hint: "The big card of the card layout." },
  { key: "ink", label: "Text", hint: "Headlines and body text." },
  { key: "muted", label: "Quiet text", hint: "Kicker, footer, small print." },
  {
    key: "accent",
    label: "Accent",
    hint: "Second headline line, numbers, buttons.",
  },
  { key: "accentInk", label: "Text on accent", hint: "Button text." },
];

const HEX = /^#[0-9a-f]{6}$/i;

const textareaClasses = `${inputClasses} resize-y py-2 leading-relaxed`;

// A half-typed hex keeps the saved color in the preview.
function previewOf(draft: LanguageInput, saved: Language): Language {
  const colors = { ...saved.colors };
  for (const key of Object.keys(colors) as (keyof LanguageColors)[]) {
    if (HEX.test(draft.colors[key])) colors[key] = draft.colors[key];
  }
  return { ...draft, id: saved.id, colors };
}

export function LanguageEditor() {
  const { languageId } = useParams({ from: "/_app/languages/$languageId" });
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const { data: saved } = useSuspenseQuery(
    trpc.languages.get.queryOptions({ languageId }),
  );
  const [draft, setDraft] = useState<LanguageInput>(() => {
    const { id: _id, ...rest } = saved;
    return rest;
  });
  const refresh = () =>
    Promise.all([
      queryClient.invalidateQueries({
        queryKey: trpc.languages.list.queryKey(),
      }),
      queryClient.invalidateQueries({
        queryKey: trpc.languages.get.queryKey({ languageId }),
      }),
      queryClient.invalidateQueries({ queryKey: trpc.posts.list.queryKey() }),
    ]);
  const save = useMutation(
    trpc.languages.update.mutationOptions({
      onSuccess: async () => {
        await refresh();
        toast.success("Saved. Its posts use it now.");
      },
      onError: (error) => toast.error(error.message),
    }),
  );
  const remove = useMutation(
    trpc.languages.delete.mutationOptions({
      onSuccess: async () => {
        await refresh();
        void navigate({ to: "/languages" });
      },
      onError: (error) => toast.error(error.message),
    }),
  );
  const preview = previewOf(draft, saved);
  const set = <K extends keyof LanguageInput>(
    key: K,
    value: LanguageInput[K],
  ) => setDraft({ ...draft, [key]: value });

  function submit() {
    const parsed = languageInputSchema.safeParse(draft);
    if (!parsed.success) {
      toast.error(parsed.error.issues[0]?.message ?? "Check the fields.");
      return;
    }
    save.mutate({ languageId, language: parsed.data });
  }

  return (
    <div className="mx-auto flex w-full max-w-7xl flex-col gap-6 px-4 py-6 sm:px-8 sm:py-8">
      <Link
        to="/languages"
        className="text-fg-subtle hover:text-fg text-caption flex w-fit items-center gap-1"
      >
        <ArrowLeft className="size-3.5" />
        Design languages
      </Link>
      <div className="flex flex-col gap-8 lg:flex-row lg:items-start">
        <form
          action={submit}
          className="flex w-full shrink-0 flex-col gap-6 lg:w-md"
        >
          <TextField
            label="Name"
            value={draft.name}
            onChange={(event) => set("name", event.target.value)}
            required
          />
          <fieldset className="flex flex-col gap-3">
            <legend className="mb-2 text-sm font-semibold">Colors</legend>
            {COLORS.map((color) => (
              <ColorField
                key={color.key}
                label={color.label}
                hint={color.hint}
                value={draft.colors[color.key]}
                onChange={(value) =>
                  set("colors", { ...draft.colors, [color.key]: value })
                }
              />
            ))}
          </fieldset>
          <fieldset className="flex flex-col gap-3">
            <legend className="mb-2 text-sm font-semibold">
              Type and shape
            </legend>
            <label className="flex flex-col gap-1.5">
              <span className="text-sm font-medium">Headline font</span>
              <select
                value={draft.headlineFont}
                onChange={(event) =>
                  set(
                    "headlineFont",
                    event.target.value as LanguageInput["headlineFont"],
                  )
                }
                className={`${inputClasses} h-10`}
              >
                {Object.entries(FONTS).map(([id, font]) => (
                  <option key={id} value={id}>
                    {font.label}
                  </option>
                ))}
              </select>
            </label>
            <label className="flex flex-col gap-1.5">
              <span className="text-sm font-medium">Body font</span>
              <select
                value={draft.bodyFont}
                onChange={(event) =>
                  set(
                    "bodyFont",
                    event.target.value as LanguageInput["bodyFont"],
                  )
                }
                className={`${inputClasses} h-10`}
              >
                {Object.entries(FONTS).map(([id, font]) => (
                  <option key={id} value={id}>
                    {font.label}
                  </option>
                ))}
              </select>
            </label>
            <label className="flex flex-col gap-1.5">
              <span className="flex justify-between text-sm font-medium">
                Corners
                <span className="text-fg-subtle tabular-nums">
                  {draft.radius} px
                </span>
              </span>
              <input
                type="range"
                min={0}
                max={60}
                value={draft.radius}
                onChange={(event) => set("radius", Number(event.target.value))}
                className="accent-accent"
              />
            </label>
          </fieldset>
          <fieldset className="flex flex-col gap-3">
            <legend className="mb-2 text-sm font-semibold">Words</legend>
            <TextField
              label="Footer"
              value={draft.footer}
              onChange={(event) => set("footer", event.target.value)}
              placeholder="Book online 24/7 · acme.example"
            />
            <label className="flex flex-col gap-1.5">
              <span className="text-sm font-medium">Voice</span>
              <textarea
                rows={3}
                value={draft.voice}
                onChange={(event) => set("voice", event.target.value)}
                placeholder="Estonian. Short, dry humour about the day's news. Speak to one person. One emoji in the caption."
                className={textareaClasses}
              />
              <span className="text-fg-subtle text-2xs">
                For the AI: how your posts sound.
              </span>
            </label>
            <label className="flex flex-col gap-1.5">
              <span className="text-sm font-medium">Rules</span>
              <textarea
                rows={4}
                value={draft.rules}
                onChange={(event) => set("rules", event.target.value)}
                placeholder="Always the card layout. Prices with VAT. Never say cheap. End with the website."
                className={textareaClasses}
              />
              <span className="text-fg-subtle text-2xs">
                For the AI: what every post must or must not do.
              </span>
            </label>
          </fieldset>
          <div className="flex items-center gap-2">
            <Button type="submit" variant="primary" loading={save.isPending}>
              Save
            </Button>
            <ConfirmButton
              variant="ghost"
              className="ml-auto"
              confirmLabel="Delete for good"
              onConfirm={() => remove.mutate({ languageId })}
            >
              Delete
            </ConfirmButton>
          </div>
        </form>
        <section
          aria-label="Preview"
          className="flex min-w-0 flex-1 flex-col gap-3 lg:sticky lg:top-20"
        >
          <p className="text-fg-subtle text-caption">
            Preview with sample copy: two designs that use only this language's
            colors and fonts.
          </p>
          <div className="grid grid-cols-2 items-start gap-4">
            <div className="design-card rounded-control overflow-hidden">
              <PostCanvas
                spec={SAMPLE_SPECS[0]!}
                copy={SAMPLE_COPY}
                brand=""
                language={preview}
                width={1080}
                height={1350}
              />
            </div>
            <div className="flex flex-col gap-4">
              <div className="design-card rounded-control overflow-hidden">
                <PostCanvas
                  spec={SAMPLE_SPECS[1]!}
                  copy={SAMPLE_COPY}
                  brand=""
                  language={preview}
                  width={1080}
                  height={1080}
                />
              </div>
              <div className="design-card rounded-control overflow-hidden">
                <PostCanvas
                  spec={SAMPLE_SPECS[0]!}
                  copy={SAMPLE_COPY}
                  brand=""
                  language={preview}
                  width={1200}
                  height={628}
                />
              </div>
            </div>
          </div>
          <LanguagePostTypes language={saved} />
        </section>
      </div>
    </div>
  );
}
