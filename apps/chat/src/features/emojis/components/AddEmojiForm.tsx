import { useRef, useState } from "react";
import { Button, inputClasses } from "@soroi/ui";
import { useQueryClient } from "@tanstack/react-query";
import { ImagePlus } from "lucide-react";
import { toast } from "sonner";
import { uploadEmoji } from "~/features/emojis/components/upload-emoji";
import {
  cleanName,
  EMOJI_NAME,
  MAX_EMOJI_SIZE,
  nameFromFile,
} from "~/features/emojis/emoji-name";
import { useTRPC } from "~/platform/trpc-client";

export function AddEmojiForm() {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const picker = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [saving, setSaving] = useState(false);
  const clean = cleanName(name);
  const nameOk = EMOJI_NAME.test(clean);

  function choose(next: File | undefined) {
    if (!next) return;
    if (next.size > MAX_EMOJI_SIZE) {
      toast.error(`${next.name} is bigger than 256 KB.`);
      return;
    }
    if (preview) URL.revokeObjectURL(preview);
    setFile(next);
    setPreview(URL.createObjectURL(next));
    if (!name) setName(nameFromFile(next.name));
  }

  async function save() {
    if (!file || !nameOk) return;
    setSaving(true);
    try {
      const saved = await uploadEmoji(clean, file);
      toast.success(`Added :${saved.name}:.`);
      if (preview) URL.revokeObjectURL(preview);
      setFile(null);
      setPreview(null);
      setName("");
      await queryClient.invalidateQueries(trpc.emojis.list.pathFilter());
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "It did not upload.",
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <form
      className="bg-surface/70 rounded-panel flex flex-wrap items-end gap-3 p-4"
      onSubmit={(event) => {
        event.preventDefault();
        void save();
      }}
    >
      <button
        type="button"
        onClick={() => picker.current?.click()}
        aria-label={file ? `Image ${file.name}. Pick another` : "Pick an image"}
        className="rounded-control bg-raised/70 hover:bg-raised grid size-16 shrink-0 cursor-pointer place-items-center"
      >
        {preview ? (
          <img src={preview} alt="" className="size-10 object-contain" />
        ) : (
          <ImagePlus className="text-fg-subtle size-5" />
        )}
      </button>
      <input
        ref={picker}
        type="file"
        accept="image/png,image/gif,image/webp"
        hidden
        onChange={(event) => {
          choose(event.target.files?.[0]);
          event.target.value = "";
        }}
      />
      <label className="flex min-w-48 flex-1 flex-col gap-1.5">
        <span className="text-sm font-medium">Name</span>
        <span className="flex items-center gap-1">
          <span className="text-fg-subtle">:</span>
          <input
            value={name}
            onChange={(event) => setName(event.target.value)}
            placeholder="party-parrot"
            maxLength={34}
            className={`${inputClasses} h-10 flex-1`}
          />
          <span className="text-fg-subtle">:</span>
        </span>
      </label>
      <Button
        type="submit"
        variant="primary"
        disabled={!file || !nameOk || saving}
      >
        {saving ? "Adding" : "Add emoji"}
      </Button>
      <p className="text-fg-subtle text-caption w-full">
        PNG, GIF or WebP up to 256 KB. A name has 2 to 32 characters: lowercase
        letters, digits, _, + and -. To add more at once, choose Add many and
        pick several images or one zip.
      </p>
    </form>
  );
}
