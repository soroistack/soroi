import type { KeyLocationRow } from "~/features/translations/translation-types";
import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { Plus } from "lucide-react";
import { toast } from "sonner";
import { LocationItem } from "~/features/locations/components/LocationItem";
import { useTRPC } from "~/platform/trpc-client";
import { Button } from "~/ui/Button";
import { Input } from "~/ui/Input";
import { Textarea } from "~/ui/Textarea";

export function KeyLocations({
  slug,
  keyName,
  locations,
}: {
  slug: string;
  keyName: string;
  locations: KeyLocationRow[];
}) {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const [adding, setAdding] = useState(false);
  const refresh = () =>
    queryClient.invalidateQueries({
      queryKey: trpc.translations.key.queryKey({ project: slug, key: keyName }),
    });
  const options = {
    onSuccess: refresh,
    onError: (error: { message: string }) => toast.error(error.message),
  };
  const add = useMutation(trpc.locations.add.mutationOptions(options));
  const updateSteps = useMutation(
    trpc.locations.updateSteps.mutationOptions(options),
  );
  const remove = useMutation(trpc.locations.remove.mutationOptions(options));

  return (
    <section className="border-line flex flex-col gap-3 border-t px-5 py-4">
      <div className="flex items-center justify-between">
        <h3 className="text-caption text-fg-muted font-medium">
          Where it shows
        </h3>
        {adding ? null : (
          <Button size="sm" variant="ghost" onClick={() => setAdding(true)}>
            <Plus />
            Add a page
          </Button>
        )}
      </div>
      {locations.length > 0 ? (
        <ul className="flex flex-col gap-2">
          {locations.map((place) => (
            <LocationItem
              key={place.id}
              place={place}
              keyName={keyName}
              saving={updateSteps.isPending}
              onSaveSteps={(steps) =>
                updateSteps.mutateAsync({ project: slug, id: place.id, steps })
              }
              onDelete={() => remove.mutate({ project: slug, id: place.id })}
            />
          ))}
        </ul>
      ) : adding ? null : (
        <p className="text-caption text-fg-subtle">
          No pages yet. Press Edit texts in the{" "}
          <Link
            to="/p/$project/settings"
            params={{ project: slug }}
            className="text-accent hover:underline"
          >
            in-page editor
          </Link>{" "}
          on a dev or staging site, and it lists every page where it finds this
          text.
        </p>
      )}
      {adding ? (
        <form
          className="flex flex-col gap-2"
          onSubmit={(event) => {
            event.preventDefault();
            const form = new FormData(event.currentTarget);
            void add
              .mutateAsync({
                project: slug,
                key: keyName,
                url: String(form.get("url") ?? ""),
                steps: String(form.get("steps") ?? ""),
              })
              .then(() => setAdding(false));
          }}
        >
          <Input
            name="url"
            type="url"
            aria-label="Page address"
            placeholder="https://staging.shop.ee/checkout"
            required
            autoFocus
          />
          <Textarea
            name="steps"
            aria-label="How to get there"
            placeholder="How to get there, if the page needs a login or a flow"
            className="min-h-16"
          />
          <div className="flex justify-end gap-2">
            <Button size="sm" variant="ghost" onClick={() => setAdding(false)}>
              Cancel
            </Button>
            <Button type="submit" size="sm" loading={add.isPending}>
              Add page
            </Button>
          </div>
        </form>
      ) : null}
    </section>
  );
}
