import type { CopyInput } from "~/features/copies/copy";
import { useState } from "react";
import { Button, ConfirmButton, inputClasses } from "@soroi/ui";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Plus, X } from "lucide-react";
import { toast } from "sonner";
import { COPY_LIMITS, copyInputSchema } from "~/features/copies/copy";
import { useTRPC } from "~/platform/trpc-client";

type TextField = "kicker" | "headline" | "body" | "cta";

const FIELDS: { name: TextField; label: string; hint: string; rows: number }[] =
  [
    {
      name: "kicker",
      label: "Kicker",
      hint: "Small line above the headline. Optional.",
      rows: 1,
    },
    {
      name: "headline",
      label: "Headline",
      hint: "Enter starts a second line. The card layout colors it.",
      rows: 2,
    },
    {
      name: "body",
      label: "Body",
      hint: "One sentence. Hidden on small ads.",
      rows: 3,
    },
    {
      name: "cta",
      label: "Button",
      hint: "1 to 3 words, or the closing sentence of the card layout.",
      rows: 1,
    },
  ];

export function CopyEditor({
  postId,
  copy,
  onDone,
}: {
  postId: string;
  copy: CopyInput & { id: string };
  onDone: () => void;
}) {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const [draft, setDraft] = useState<CopyInput>({
    headline: copy.headline,
    body: copy.body,
    cta: copy.cta,
    kicker: copy.kicker,
    points: copy.points,
  });
  const refresh = () =>
    queryClient.invalidateQueries({
      queryKey: trpc.posts.get.queryKey({ postId }),
    });
  const save = useMutation(
    trpc.posts.updateCopy.mutationOptions({
      onSuccess: async () => {
        await refresh();
        onDone();
      },
      onError: (error) => toast.error(error.message),
    }),
  );
  const remove = useMutation(
    trpc.posts.deleteCopy.mutationOptions({
      onSuccess: refresh,
      onError: (error) => toast.error(error.message),
    }),
  );

  function submit() {
    const parsed = copyInputSchema.safeParse({
      ...draft,
      points: draft.points.filter((point) => point.title.trim()),
    });
    if (!parsed.success) {
      toast.error(parsed.error.issues[0]?.message ?? "Check the copy.");
      return;
    }
    save.mutate({ postId, copyId: copy.id, copy: parsed.data });
  }

  function setPoint(index: number, key: "title" | "text", value: string) {
    setDraft({
      ...draft,
      points: draft.points.map((point, i) =>
        i === index ? { ...point, [key]: value } : point,
      ),
    });
  }

  return (
    <form
      action={submit}
      className="rounded-control border-accent bg-surface flex flex-col gap-3 border p-3"
    >
      {FIELDS.map((field) => (
        <label key={field.name} className="flex flex-col gap-1">
          <span className="text-fg-subtle text-caption flex justify-between">
            {field.label}
            <span className="tabular-nums">
              {draft[field.name].length}/{COPY_LIMITS[field.name]}
            </span>
          </span>
          <textarea
            rows={field.rows}
            value={draft[field.name]}
            maxLength={COPY_LIMITS[field.name]}
            onChange={(event) =>
              setDraft({ ...draft, [field.name]: event.target.value })
            }
            className={`${inputClasses} resize-none py-1.5`}
          />
          <span className="text-fg-subtle text-2xs">{field.hint}</span>
        </label>
      ))}
      <div className="flex flex-col gap-2">
        <span className="text-fg-subtle text-caption">
          Points for the card layout · up to {COPY_LIMITS.points}
        </span>
        {draft.points.map((point, i) => (
          <div key={i} className="flex items-start gap-1.5">
            <div className="flex flex-1 flex-col gap-1">
              <input
                value={point.title}
                maxLength={COPY_LIMITS.pointTitle}
                onChange={(event) => setPoint(i, "title", event.target.value)}
                placeholder="Saves time"
                aria-label={`Point ${i + 1} title`}
                className={`${inputClasses} h-8`}
              />
              <input
                value={point.text}
                maxLength={COPY_LIMITS.pointText}
                onChange={(event) => setPoint(i, "text", event.target.value)}
                placeholder="No queue, we come to you."
                aria-label={`Point ${i + 1} text`}
                className={`${inputClasses} h-8`}
              />
            </div>
            <Button
              size="icon"
              variant="ghost"
              aria-label={`Remove point ${i + 1}`}
              onClick={() =>
                setDraft({
                  ...draft,
                  points: draft.points.filter((_, j) => j !== i),
                })
              }
            >
              <X className="size-3.5" />
            </Button>
          </div>
        ))}
        {draft.points.length < COPY_LIMITS.points ? (
          <Button
            size="sm"
            variant="ghost"
            className="self-start"
            onClick={() =>
              setDraft({
                ...draft,
                points: [...draft.points, { title: "", text: "" }],
              })
            }
          >
            <Plus />
            Add a point
          </Button>
        ) : null}
      </div>
      <div className="flex items-center gap-2 pt-1">
        <Button
          type="submit"
          size="sm"
          variant="primary"
          loading={save.isPending}
        >
          Save
        </Button>
        <Button size="sm" variant="ghost" onClick={onDone}>
          Cancel
        </Button>
        <ConfirmButton
          size="sm"
          variant="ghost"
          className="ml-auto"
          confirmLabel="Delete copy"
          onConfirm={() => remove.mutate({ postId, copyId: copy.id })}
        >
          Delete
        </ConfirmButton>
      </div>
    </form>
  );
}
