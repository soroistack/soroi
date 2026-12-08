import type { GroupSummary, LinkCardData } from "~/platform/router-types";
import { useRef, useState } from "react";
import { Button, cn } from "@soroi/ui";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { ImagePlus } from "lucide-react";
import { toast } from "sonner";
import { firstUrl, normalizeUrl } from "~/features/links/providers";
import { ComposerFile } from "~/features/posts/components/ComposerFile";
import { ComposerLink } from "~/features/posts/components/ComposerLink";
import { GroupPicker } from "~/features/posts/components/GroupPicker";
import { useUpload } from "~/features/posts/components/use-upload";
import { useTRPC } from "~/platform/trpc-client";

function startingGroups(groups: GroupSummary[], filter: string | null) {
  if (filter) return new Set([filter]);
  if (groups.length === 1) return new Set([groups[0]!.id]);
  return new Set(
    groups.filter((group) => group.lastUsed).map((group) => group.id),
  );
}

// The caption loses the link when the card shows it anyway.
function captionWithout(text: string, url: string | null) {
  if (!url) return text.trim();
  return text
    .replace(url, "")
    .replace(/[ \t]+\n/g, "\n")
    .trim();
}

export function Composer({
  groups,
  filter,
}: {
  groups: GroupSummary[];
  filter: string | null;
}) {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const [text, setText] = useState("");
  const [picked, setPicked] = useState(() => startingGroups(groups, filter));
  const [link, setLink] = useState<{
    raw: string;
    url: string;
    card: LinkCardData | null;
  } | null>(null);
  const [dismissed, setDismissed] = useState<string | null>(null);
  const [dragging, setDragging] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);
  const { upload, start, clear } = useUpload();

  const preview = useMutation(
    trpc.links.preview.mutationOptions({
      onSuccess: (card, input) =>
        setLink((current) =>
          current?.raw === input.url ? { ...current, card } : current,
        ),
      onError: (error, input) => {
        setLink((current) => (current?.raw === input.url ? null : current));
        setDismissed(input.url);
        toast.error(error.message);
      },
    }),
  );

  const share = useMutation(
    trpc.posts.create.mutationOptions({
      onSuccess: async () => {
        setText("");
        setLink(null);
        setDismissed(null);
        clear();
        await Promise.all([
          queryClient.invalidateQueries(trpc.posts.feed.pathFilter()),
          queryClient.invalidateQueries(trpc.groups.list.queryFilter()),
        ]);
      },
      onError: (error) => toast.error(error.message),
    }),
  );

  // A link in the text gets its card, unless the person removed it or a file takes its place.
  function readLink(value: string) {
    const raw = firstUrl(value);
    const url = raw ? normalizeUrl(raw) : null;
    if (!raw || !url || raw === dismissed || upload) {
      if (link && link.raw !== raw) setLink(null);
      return;
    }
    if (link?.raw === raw) return;
    setLink({ raw, url, card: null });
    preview.mutate({ url: raw });
  }

  function attach(file: File | undefined) {
    if (!file) return;
    if (!file.type.startsWith("image/") && !file.type.startsWith("video/")) {
      toast.error(`${file.name} is not an image or a video.`);
      return;
    }
    if (link) setDismissed(link.raw);
    setLink(null);
    void start(file);
  }

  if (!groups.length)
    return (
      <div className="rounded-panel bg-surface flex flex-col items-start gap-3 p-5">
        <p className="font-display text-lg font-medium tracking-tight">
          Make a group first
        </p>
        <p className="text-fg-muted text-sm">
          A group is a few friends who see what you share. Make one and send
          them the invite link.
        </p>
        <Link
          to="/groups"
          search={{ new: true }}
          className="bg-accent text-accent-ink shadow-button rounded-control inline-flex h-10 items-center px-4 text-sm font-medium"
        >
          New group
        </Link>
      </div>
    );

  const uploading = upload !== null && !upload.mediaId && !upload.error;
  const caption = captionWithout(text, link ? link.raw : null);
  const ready =
    picked.size > 0 &&
    !uploading &&
    !upload?.error &&
    Boolean(caption || link || upload?.mediaId);
  const hint = !picked.size
    ? "Pick a group"
    : uploading
      ? `Uploading ${Math.round((upload?.progress ?? 0) * 100)}%`
      : null;

  return (
    <form
      className={cn(
        "rounded-panel bg-surface flex flex-col gap-3 p-4 transition-colors sm:p-5",
        dragging && "bg-raised",
      )}
      onDragOver={(event) => {
        if (!event.dataTransfer.types.includes("Files")) return;
        event.preventDefault();
        setDragging(true);
      }}
      onDragLeave={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node))
          setDragging(false);
      }}
      onDrop={(event) => {
        event.preventDefault();
        setDragging(false);
        attach(event.dataTransfer.files[0]);
      }}
      onSubmit={(event) => {
        event.preventDefault();
        if (!ready || share.isPending) return;
        share.mutate({
          groupIds: [...picked],
          text: caption,
          url: link?.url ?? null,
          mediaId: upload?.mediaId ?? null,
        });
      }}
    >
      <textarea
        value={text}
        onChange={(event) => {
          setText(event.target.value);
          readLink(event.target.value);
        }}
        onPaste={(event) => {
          const file = event.clipboardData.files[0];
          if (file) {
            event.preventDefault();
            attach(file);
          }
        }}
        onKeyDown={(event) => {
          if (event.key === "Enter" && (event.metaKey || event.ctrlKey))
            event.currentTarget.form?.requestSubmit();
        }}
        rows={2}
        maxLength={2000}
        placeholder="Paste a link, drop a meme, or write something"
        aria-label="What to share"
        className="placeholder:text-fg-subtle field-sizing-content max-h-60 min-h-14 w-full resize-none bg-transparent text-base outline-none"
      />
      {link ? (
        <ComposerLink
          url={link.url}
          card={link.card}
          onRemove={() => {
            setDismissed(link.raw);
            setLink(null);
          }}
        />
      ) : null}
      {upload ? <ComposerFile upload={upload} onRemove={clear} /> : null}
      <GroupPicker groups={groups} picked={picked} onChange={setPicked} />
      <div className="flex items-center gap-2">
        <input
          ref={fileInput}
          type="file"
          accept="image/*,video/*"
          hidden
          onChange={(event) => {
            attach(event.target.files?.[0]);
            event.target.value = "";
          }}
        />
        <Button
          type="button"
          variant="ghost"
          size="sm"
          onClick={() => fileInput.current?.click()}
        >
          <ImagePlus />
          Image or video
        </Button>
        <span className="text-fg-subtle text-caption ml-auto">{hint}</span>
        <Button
          type="submit"
          variant="primary"
          size="sm"
          disabled={!ready || share.isPending}
        >
          {share.isPending ? "Sharing" : "Share"}
        </Button>
      </div>
    </form>
  );
}
