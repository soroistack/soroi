import type { KeyLocationRow } from "~/features/translations/translation-types";
import { useState } from "react";
import { ExternalLink, X } from "lucide-react";
import { placeLink } from "~/features/locations/locations";
import { Button } from "~/ui/Button";
import { formatTime } from "~/ui/format-time";
import { Textarea } from "~/ui/Textarea";

export function LocationItem({
  place,
  keyName,
  saving,
  onSaveSteps,
  onDelete,
}: {
  place: KeyLocationRow;
  keyName: string;
  saving: boolean;
  onSaveSteps: (steps: string) => Promise<unknown>;
  onDelete: () => void;
}) {
  const [editing, setEditing] = useState(false);
  const url = new URL(place.url);
  const path = `${url.pathname}${url.search}`;

  return (
    <li className="group rounded-control border-line flex flex-col gap-1.5 border px-3 py-2">
      <div className="flex items-center gap-2">
        <a
          href={placeLink(place.url, keyName)}
          target="_blank"
          rel="noreferrer"
          className="hover:text-accent flex min-w-0 flex-1 items-center gap-2 text-sm"
          title="Opens the page with the in-page editor on this text"
        >
          <span className="min-w-0 truncate">{place.title || path}</span>
          <ExternalLink className="text-fg-subtle size-3.5 shrink-0" />
        </a>
        <Button
          variant="ghost"
          size="icon"
          aria-label="Remove place"
          className="size-6 opacity-0 group-hover:opacity-100 focus-visible:opacity-100"
          onClick={onDelete}
        >
          <X />
        </Button>
      </div>
      <p className="text-caption text-fg-subtle truncate font-mono">
        {url.host}
        {path}
      </p>
      <p className="text-caption text-fg-subtle">
        {place.seenAt
          ? `Seen ${formatTime(place.seenAt)}${place.seenBy ? ` by ${place.seenBy}` : ""}`
          : "Added by hand"}
      </p>
      {editing ? (
        <form
          className="flex flex-col items-end gap-2"
          onSubmit={(event) => {
            event.preventDefault();
            const form = new FormData(event.currentTarget);
            void onSaveSteps(String(form.get("steps") ?? "")).then(() =>
              setEditing(false),
            );
          }}
        >
          <Textarea
            name="steps"
            aria-label="How to get there"
            defaultValue={place.steps}
            placeholder={
              "1. Sign in as a test customer\n2. Add any product to the cart\n3. Open the cart. The text is under the total."
            }
            className="min-h-24"
            autoFocus
          />
          <div className="flex gap-2">
            <Button size="sm" variant="ghost" onClick={() => setEditing(false)}>
              Cancel
            </Button>
            <Button type="submit" size="sm" loading={saving}>
              Save steps
            </Button>
          </div>
        </form>
      ) : place.steps ? (
        <button
          type="button"
          className="text-fg-muted hover:text-fg cursor-pointer text-left text-sm whitespace-pre-wrap"
          title="Edit steps"
          onClick={() => setEditing(true)}
        >
          {place.steps}
        </button>
      ) : (
        <button
          type="button"
          className="text-caption text-accent cursor-pointer self-start hover:underline"
          onClick={() => setEditing(true)}
        >
          Add steps to get there
        </button>
      )}
    </li>
  );
}
