import { useRef } from "react";
import { Button, cn, inputClasses } from "@soroi/ui";
import { useMutation } from "@tanstack/react-query";
import { ImageUp } from "lucide-react";
import { toast } from "sonner";
import { MAX_IMAGE_BYTES } from "~/features/decks/deck";
import { useTRPC } from "~/platform/trpc-client";

const TYPES = ["image/png", "image/jpeg", "image/gif", "image/webp"];

/** A picture: an https link, or a file uploaded to the deck. */
export function FieldImage({
  deckId,
  name,
  label,
  value,
  onChange,
}: {
  deckId: string;
  name: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
}) {
  const trpc = useTRPC();
  const input = useRef<HTMLInputElement>(null);
  const upload = useMutation(
    trpc.decks.uploadImage.mutationOptions({
      onSuccess: (result) => onChange(result.src),
      onError: (error) => toast.error(`Not uploaded: ${error.message}`),
    }),
  );

  function pick(file: File | undefined) {
    if (!file) return;
    if (!TYPES.includes(file.type))
      return void toast.error("Use a PNG, JPEG, GIF or WebP picture.");
    if (file.size > (MAX_IMAGE_BYTES * 3) / 4)
      return void toast.error("The picture is bigger than 4.5 MB.");
    const reader = new FileReader();
    reader.onload = () =>
      upload.mutate({ deckId, dataUrl: String(reader.result) });
    reader.readAsDataURL(file);
  }

  return (
    <div className="flex flex-col gap-1.5">
      <label
        htmlFor={`field-${name}`}
        className="text-fg-muted text-caption font-medium"
      >
        {label}
      </label>
      <div className="flex gap-1.5">
        <input
          id={`field-${name}`}
          value={value}
          placeholder="https://"
          onChange={(event) => onChange(event.target.value.trim())}
          className={cn(inputClasses, "h-9")}
        />
        <Button
          variant="secondary"
          size="icon"
          className="size-9"
          title="Upload a picture"
          loading={upload.isPending}
          onClick={() => input.current?.click()}
        >
          {upload.isPending ? null : <ImageUp />}
        </Button>
        <input
          ref={input}
          type="file"
          accept={TYPES.join(",")}
          className="hidden"
          onChange={(event) => pick(event.target.files?.[0])}
        />
      </div>
    </div>
  );
}
