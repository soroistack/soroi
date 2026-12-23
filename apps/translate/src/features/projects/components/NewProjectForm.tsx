import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { parseLocaleList } from "~/features/projects/projects";
import { useTRPC } from "~/platform/trpc-client";
import { Button } from "~/ui/Button";
import { Field } from "~/ui/Field";
import { Input } from "~/ui/Input";

function slugify(name: string) {
  return name
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 40);
}

export function NewProjectForm() {
  const trpc = useTRPC();
  const navigate = useNavigate();
  const [name, setName] = useState("");
  const [slug, setSlug] = useState<string | null>(null);
  const [locales, setLocales] = useState("et, en, ru");
  const create = useMutation(
    trpc.projects.create.mutationOptions({
      onSuccess: (result) =>
        navigate({
          to: "/p/$project/connect",
          params: { project: result.slug },
        }),
    }),
  );
  const parsed = parseLocaleList(locales);
  const effectiveSlug = slug ?? slugify(name);
  const fieldErrors = create.error?.data?.zodError?.fieldErrors;

  return (
    <main className="mx-auto flex w-full max-w-xl flex-col gap-6 px-4 py-8 sm:px-8">
      <h1 className="font-display text-title font-medium tracking-tight">
        New project
      </h1>
      <form
        className="rounded-panel border-line bg-surface shadow-highlight flex flex-col gap-5 border p-6"
        action={() =>
          create.mutate({
            name,
            slug: effectiveSlug,
            locales: parsed,
            sourceLocale: parsed[0]?.code ?? "",
          })
        }
      >
        <Field
          label="Name"
          htmlFor="name"
          hint="Usually the app's name."
          error={fieldErrors?.name?.[0]}
        >
          <Input
            id="name"
            value={name}
            onChange={(event) => setName(event.target.value)}
            required
          />
        </Field>
        <Field
          label="Address"
          htmlFor="slug"
          hint="Used in links and in translate.config.json."
          error={fieldErrors?.slug?.[0]}
        >
          <Input
            id="slug"
            mono
            value={effectiveSlug}
            onChange={(event) => setSlug(event.target.value)}
            required
          />
        </Field>
        <Field
          label="Languages"
          htmlFor="locales"
          hint="Codes, separated by commas. The first one is the source language."
          error={fieldErrors?.locales?.[0] ?? fieldErrors?.sourceLocale?.[0]}
        >
          <Input
            id="locales"
            mono
            value={locales}
            onChange={(event) => setLocales(event.target.value)}
            required
          />
        </Field>
        {create.error && !fieldErrors ? (
          <p className="text-danger text-sm">{create.error.message}</p>
        ) : null}
        <Button
          type="submit"
          variant="primary"
          loading={create.isPending}
          className="self-start"
        >
          Create project
        </Button>
      </form>
    </main>
  );
}
