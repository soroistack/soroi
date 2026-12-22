import type { ExpenseForm } from "~/features/entries/components/use-expense-form";
import { useState } from "react";
import { cn } from "@soroi/ui";
import { skipToken, useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import { MAX_PHOTO_MB, PHOTO_TYPES } from "~/features/entries/photo-limits";
import { useTRPC } from "~/platform/trpc-client";

// The photo of the receipt. It is saved together with the expense.
export function PhotoField({
  form,
  receiptId,
}: {
  form: ExpenseForm;
  receiptId: string | null;
}) {
  const trpc = useTRPC();
  const [big, setBig] = useState(false);
  const kept = form.photo === undefined ? receiptId : null;
  const saved = useQuery(
    trpc.entries.receipt.queryOptions(kept ? { receiptId: kept } : skipToken, {
      staleTime: Infinity,
    }),
  );
  const photo = form.photo ?? (kept ? saved.data : null);

  function read(file: File) {
    if (!PHOTO_TYPES.includes(file.type))
      return toast.error("Choose a JPEG, PNG or WebP photo.");
    if (file.size > MAX_PHOTO_MB * 1024 * 1024)
      return toast.error(`The photo is bigger than ${MAX_PHOTO_MB} MB.`);
    const reader = new FileReader();
    reader.onload = () => form.setPhoto(String(reader.result));
    reader.readAsDataURL(file);
  }

  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex items-center justify-between gap-3">
        <span className="text-sm font-medium">Receipt photo</span>
        {form.photo || kept ? (
          <button
            type="button"
            onClick={() => form.setPhoto(null)}
            className="text-accent text-caption cursor-pointer hover:underline"
          >
            Remove photo
          </button>
        ) : (
          <label className="text-accent text-caption focus-within:outline-accent rounded-chip cursor-pointer focus-within:outline-2 hover:underline">
            Add a photo
            <input
              type="file"
              accept={PHOTO_TYPES.join(",")}
              className="sr-only"
              onChange={(event) => {
                const file = event.target.files?.[0];
                if (file) read(file);
              }}
            />
          </label>
        )}
      </div>
      {form.photo || kept ? (
        photo ? (
          <button
            type="button"
            onClick={() => setBig(!big)}
            aria-label={big ? "Make the photo smaller" : "Show the whole photo"}
            className="rounded-chip bg-raised cursor-pointer overflow-hidden"
          >
            <img
              src={photo}
              alt="Receipt"
              className={cn("w-full", big ? "h-auto" : "h-40 object-cover")}
            />
          </button>
        ) : (
          <div className="rounded-chip bg-raised text-fg-subtle text-caption grid h-40 place-items-center">
            {saved.error ? saved.error.message : "Loading the photo…"}
          </div>
        )
      ) : null}
    </div>
  );
}
