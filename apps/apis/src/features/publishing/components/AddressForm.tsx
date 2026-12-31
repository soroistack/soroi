import { useState } from "react";
import { Button, inputClasses } from "@soroi/ui";
import { addressSchema } from "~/features/publishing/address";
import { publicUrl } from "~/features/publishing/public-url";

export function AddressForm({
  slug,
  published,
  pending,
  onSave,
}: {
  slug: string;
  published: boolean;
  pending: boolean;
  onSave: (slug: string) => void;
}) {
  const [text, setText] = useState(slug);
  const parsed = addressSchema.safeParse(text);
  const changed = text !== slug;
  const problem = parsed.success ? null : parsed.error.issues[0]?.message;
  return (
    <form
      className="flex flex-col gap-2"
      onSubmit={(event) => {
        event.preventDefault();
        if (parsed.success) onSave(parsed.data);
      }}
    >
      <div className="flex flex-wrap items-center gap-2">
        <label
          htmlFor="address"
          className="text-fg-muted font-mono text-sm max-sm:w-full"
        >
          {publicUrl("").replace(/^https?:\/\//, "")}
        </label>
        <input
          id="address"
          value={text}
          onChange={(event) => setText(event.target.value)}
          aria-invalid={changed && Boolean(problem)}
          spellCheck={false}
          autoComplete="off"
          className={`${inputClasses} h-10 max-w-64 flex-1 font-mono`}
        />
        <Button
          type="submit"
          loading={pending}
          disabled={!changed || !parsed.success}
        >
          Save
        </Button>
      </div>
      <p className="text-fg-muted text-caption min-h-5">
        {changed && problem
          ? `${problem}.`
          : changed && published
            ? "Links to the old address stop working."
            : ""}
      </p>
    </form>
  );
}
