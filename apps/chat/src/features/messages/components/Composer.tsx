import type { Ref } from "react";
import type { MessageFieldHandle } from "~/features/messages/components/MessageField";
import type {
  AttachmentView,
  ReplyView,
} from "~/features/messages/server/service";
import { useImperativeHandle, useRef, useState } from "react";
import { appRuns, isLocal } from "@soroi/suite/urls";
import { AttachDialog, cn } from "@soroi/ui";
import {
  FileText,
  FolderOpen,
  Paperclip,
  SendHorizontal,
  Smile,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { meetCommand } from "~/features/calls/call-text";
import { useStartCall } from "~/features/calls/components/use-start-call";
import { meetRuns } from "~/features/calls/meet-runs";
import { EmojiPopover } from "~/features/emojis/components/EmojiPopover";
import {
  attachFile,
  filesPreview,
} from "~/features/files/components/attach-file";
import { uploadFile } from "~/features/files/components/upload-file";
import { fileSizeLabel, MAX_FILE_SIZE } from "~/features/files/file-kind";
import { GifPopover } from "~/features/gifs/components/GifPopover";
import { gifBody } from "~/features/gifs/gif-message";
import { MessageField } from "~/features/messages/components/MessageField";
import { useSendMessage } from "~/features/messages/components/use-send-message";
import { ReplyQuote } from "~/features/personal/components/ReplyQuote";
import { useSpace } from "~/features/personal/components/space-context";
import { useSession } from "~/features/session/components/use-session";
import { SOROI_DOMAIN } from "~/platform/suite-domain";

type Upload = {
  key: string;
  name: string;
  size: number;
  preview: string | null;
  file: AttachmentView | null;
};

export type ComposerHandle = {
  addFiles: (files: File[]) => void;
  focus: () => void;
};

const MAX_FILES = 10;
// On a phone the focus would open the keyboard over the chat.
const hasKeyboard = () =>
  typeof window !== "undefined" && window.matchMedia("(pointer: fine)").matches;

export function Composer({
  channelId,
  parentId = null,
  placeholder,
  autoFocus = false,
  replyTo = null,
  onReplyChange,
  ref,
}: {
  channelId: string;
  parentId?: string | null;
  placeholder: string;
  autoFocus?: boolean;
  /** The message to answer, in a personal chat. */
  replyTo?: ReplyView | null;
  onReplyChange?: (reply: ReplyView | null) => void;
  ref?: Ref<ComposerHandle>;
}) {
  const send = useSendMessage(channelId, parentId);
  const slim = useSpace() === "personal";
  const { hasGifs } = useSession();
  const { startCall } = useStartCall(channelId);
  const [body, setBody] = useState("");
  const [uploads, setUploads] = useState<Upload[]>([]);
  const [picking, setPicking] = useState(false);
  const field = useRef<MessageFieldHandle>(null);
  const filePicker = useRef<HTMLInputElement>(null);

  const uploading = uploads.some((item) => !item.file);
  const ready = uploads.flatMap((item) => (item.file ? [item.file] : []));
  const canSend = !uploading && (body.length > 0 || ready.length > 0);

  // Shows each file at once, while `save` puts it on the server.
  function add<T extends { name: string; size: number }>(
    files: T[],
    previewOf: (file: T) => string | null,
    save: (file: T) => Promise<AttachmentView>,
  ) {
    const room = MAX_FILES - uploads.length;
    if (files.length > room)
      toast.error(`A message can have up to ${MAX_FILES} files.`);
    for (const file of files.slice(0, Math.max(room, 0))) {
      if (file.size > MAX_FILE_SIZE) {
        toast.error(`${file.name} is bigger than 50 MB.`);
        continue;
      }
      const key = crypto.randomUUID();
      const preview = previewOf(file);
      setUploads((list) => [
        ...list,
        { key, name: file.name, size: file.size, preview, file: null },
      ]);
      save(file).then(
        (saved) =>
          setUploads((list) =>
            list.map((item) =>
              item.key === key ? { ...item, file: saved } : item,
            ),
          ),
        (error: Error) => {
          toast.error(error.message);
          setUploads((list) => list.filter((item) => item.key !== key));
        },
      );
    }
  }

  function addFiles(files: File[]) {
    add(
      files,
      (file) =>
        file.type.startsWith("image/") ? URL.createObjectURL(file) : null,
      (file) => uploadFile(channelId, file),
    );
  }

  useImperativeHandle(ref, () => ({
    addFiles,
    focus: () => field.current?.focus(),
  }));

  function submit(text: string) {
    if (uploading || (!text && !ready.length)) return;
    const callTitle = meetRuns && !uploads.length ? meetCommand(text) : null;
    if (callTitle !== null) {
      field.current?.setBody("");
      void startCall(callTitle, () => field.current?.setBody(text));
      return;
    }
    const kept = uploads;
    field.current?.setBody("");
    setUploads([]);
    onReplyChange?.(null);
    send(
      { body: text, attachments: ready, replyTo },
      {
        onError: (message) => {
          toast.error(message);
          field.current?.setBody(text);
          setUploads(kept);
          onReplyChange?.(replyTo);
        },
      },
    );
  }

  const pickers = (
    <>
      <EmojiPopover
        label="Add emoji"
        onPick={(choice) => field.current?.insert(`${choice.emoji} `)}
        onClose={() => requestAnimationFrame(() => field.current?.focus())}
        className="rounded-chip text-fg-subtle hover:bg-surface hover:text-fg grid size-8 shrink-0 cursor-pointer place-items-center transition-colors"
      >
        <Smile className="size-4" />
      </EmojiPopover>
      {hasGifs ? (
        <GifPopover
          onPick={(gif) => {
            onReplyChange?.(null);
            send(
              { body: gifBody(gif), attachments: [], replyTo },
              {
                onError: (message) => {
                  toast.error(message);
                  onReplyChange?.(replyTo);
                },
              },
            );
          }}
          onClose={() => requestAnimationFrame(() => field.current?.focus())}
          className="rounded-chip text-fg-subtle hover:bg-surface hover:text-fg grid size-8 shrink-0 cursor-pointer place-items-center transition-colors"
        />
      ) : null}
    </>
  );

  return (
    <div className="px-4 pb-4">
      <MessageField
        ref={field}
        label={placeholder}
        placeholder={placeholder}
        onChange={setBody}
        onSubmit={submit}
        onFiles={addFiles}
        onEscape={replyTo ? () => onReplyChange?.(null) : undefined}
        slim={slim}
        autoFocus={autoFocus && hasKeyboard()}
        className="rounded-panel bg-raised/70 focus-within:bg-raised transition-colors"
        start={
          <>
            <button
              type="button"
              aria-label="Add files"
              title="Add files"
              onClick={() => filePicker.current?.click()}
              className="rounded-chip text-fg-subtle hover:bg-surface hover:text-fg grid size-8 shrink-0 cursor-pointer place-items-center transition-colors"
            >
              <Paperclip className="size-4" />
            </button>
            {!slim && appRuns("files", isLocal(SOROI_DOMAIN)) ? (
              <button
                type="button"
                aria-label="Attach from Files"
                title="Attach from Files"
                onClick={() => setPicking(true)}
                className="rounded-chip text-fg-subtle hover:bg-surface hover:text-fg grid size-8 shrink-0 cursor-pointer place-items-center transition-colors"
              >
                <FolderOpen className="size-4" />
              </button>
            ) : null}
            {slim ? null : pickers}
            <input
              ref={filePicker}
              type="file"
              multiple
              hidden
              onChange={(event) => {
                addFiles([...(event.target.files ?? [])]);
                event.target.value = "";
              }}
            />
            {slim ? null : <span className="bg-line mx-1 h-5 w-px shrink-0" />}
          </>
        }
        end={
          <>
            {slim ? pickers : null}
            <button
              type="button"
              aria-label="Send"
              title="Send"
              disabled={!canSend}
              onClick={() => submit(body)}
              className="rounded-control bg-accent text-accent-ink grid size-9 shrink-0 cursor-pointer place-items-center transition-opacity disabled:cursor-default disabled:opacity-30"
            >
              <SendHorizontal className="size-4" />
            </button>
          </>
        }
      >
        {replyTo ? (
          <div className="flex items-center gap-2 px-1.5 pt-1.5">
            <ReplyQuote reply={replyTo} className="flex-1" />
            <button
              type="button"
              aria-label="Do not reply"
              onClick={() => onReplyChange?.(null)}
              className="rounded-chip text-fg-subtle hover:bg-surface hover:text-fg grid size-8 shrink-0 cursor-pointer place-items-center transition-colors"
            >
              <X className="size-4" />
            </button>
          </div>
        ) : null}
        {uploads.length ? (
          <ul className="flex flex-wrap gap-2 px-3 pt-3">
            {uploads.map((item) => (
              <li
                key={item.key}
                className={cn(
                  "rounded-control bg-surface flex h-14 items-center gap-2.5 pr-1.5 pl-2 text-sm transition-opacity",
                  !item.file && "opacity-60",
                )}
              >
                {item.preview ? (
                  <img
                    src={item.preview}
                    alt=""
                    className="size-10 rounded-md object-cover"
                  />
                ) : (
                  <span className="bg-raised grid size-10 place-items-center rounded-md">
                    <FileText className="text-fg-subtle size-4" />
                  </span>
                )}
                <span className="flex max-w-40 min-w-0 flex-col">
                  <span className="truncate font-medium">{item.name}</span>
                  <span className="text-fg-subtle text-caption">
                    {item.file ? fileSizeLabel(item.size) : "Uploading"}
                  </span>
                </span>
                <button
                  type="button"
                  aria-label={`Remove ${item.name}`}
                  onClick={() =>
                    setUploads((list) =>
                      list.filter((other) => other.key !== item.key),
                    )
                  }
                  className="rounded-chip text-fg-subtle hover:bg-raised hover:text-fg grid size-7 cursor-pointer place-items-center"
                >
                  <X className="size-3.5" />
                </button>
              </li>
            ))}
          </ul>
        ) : null}
      </MessageField>
      {picking ? (
        <AttachDialog
          limits={{ maxBytes: MAX_FILE_SIZE }}
          onClose={() => setPicking(false)}
          onAttach={(files) =>
            add(files, filesPreview, (file) => attachFile(channelId, file))
          }
        />
      ) : null}
      {slim ? null : (
        <p className="text-fg-subtle text-2xs mt-1.5 hidden px-1 sm:block">
          Enter sends, Shift+Enter adds a line. Type @ to mention someone and :
          for emojis.{meetRuns ? " /meet starts a call." : null}
        </p>
      )}
    </div>
  );
}
