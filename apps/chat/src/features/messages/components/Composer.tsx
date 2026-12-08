import type { Ref } from "react";
import type { AttachmentView } from "~/features/messages/server/service";
import { useImperativeHandle, useRef, useState } from "react";
import { Avatar, cn } from "@soroi/ui";
import { FileText, Paperclip, SendHorizontal, X } from "lucide-react";
import { toast } from "sonner";
import { uploadFile } from "~/features/files/components/upload-file";
import { fileSizeLabel, MAX_FILE_SIZE } from "~/features/files/file-kind";
import { useMembers } from "~/features/members/components/use-members";
import { useSendMessage } from "~/features/messages/components/use-send-message";
import { mentionLabel } from "~/features/messages/mentions";

type Upload = {
  key: string;
  name: string;
  size: number;
  preview: string | null;
  file: AttachmentView | null;
};

export type ComposerHandle = { addFiles: (files: File[]) => void };

const MAX_FILES = 10;
const MENTION = /(?:^|\s)@([^\s@]{0,30})$/;

export function Composer({
  channelId,
  parentId = null,
  placeholder,
  ref,
}: {
  channelId: string;
  parentId?: string | null;
  placeholder: string;
  ref?: Ref<ComposerHandle>;
}) {
  const send = useSendMessage(channelId, parentId);
  const { members } = useMembers();
  const [text, setText] = useState("");
  const [uploads, setUploads] = useState<Upload[]>([]);
  const [query, setQuery] = useState<string | null>(null);
  const [pick, setPick] = useState(0);
  const field = useRef<HTMLTextAreaElement>(null);
  const filePicker = useRef<HTMLInputElement>(null);

  const candidates =
    query === null
      ? []
      : members
          .filter((member) =>
            `${member.name} ${member.email}`
              .toLowerCase()
              .includes(query.toLowerCase()),
          )
          .slice(0, 6);
  const picked = Math.min(pick, candidates.length - 1);
  const uploading = uploads.some((item) => !item.file);
  const ready = uploads.flatMap((item) => (item.file ? [item.file] : []));
  const canSend = !uploading && (text.trim().length > 0 || ready.length > 0);

  function addFiles(files: File[]) {
    const room = MAX_FILES - uploads.length;
    if (files.length > room)
      toast.error(`A message can have up to ${MAX_FILES} files.`);
    for (const file of files.slice(0, Math.max(room, 0))) {
      if (file.size > MAX_FILE_SIZE) {
        toast.error(`${file.name} is bigger than 50 MB.`);
        continue;
      }
      const key = crypto.randomUUID();
      const preview = file.type.startsWith("image/")
        ? URL.createObjectURL(file)
        : null;
      setUploads((list) => [
        ...list,
        { key, name: file.name, size: file.size, preview, file: null },
      ]);
      uploadFile(channelId, file).then(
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

  useImperativeHandle(ref, () => ({ addFiles }));

  function readMention(value: string, caret: number) {
    const match = MENTION.exec(value.slice(0, caret));
    setQuery(match ? match[1]! : null);
    setPick(0);
  }

  function choose(member: (typeof members)[number]) {
    const element = field.current;
    if (!element) return;
    const caret = element.selectionStart;
    const before = text
      .slice(0, caret)
      .replace(/@([^\s@]*)$/, `@${mentionLabel(member)} `);
    const next = before + text.slice(caret);
    setText(next);
    setQuery(null);
    requestAnimationFrame(() => {
      element.focus();
      element.setSelectionRange(before.length, before.length);
    });
  }

  function submit() {
    if (!canSend) return;
    const body = text;
    const kept = uploads;
    setText("");
    setUploads([]);
    setQuery(null);
    send(
      { body, attachments: ready },
      {
        onError: (message) => {
          toast.error(message);
          setText(body);
          setUploads(kept);
        },
      },
    );
  }

  return (
    <div className="relative px-4 pb-4">
      {candidates.length ? (
        <ul
          role="listbox"
          aria-label="People"
          className="rounded-panel bg-surface shadow-menu absolute inset-x-4 bottom-full mb-2 flex flex-col p-1.5"
        >
          {candidates.map((member, i) => (
            <li key={member.userId} role="option" aria-selected={i === picked}>
              <button
                type="button"
                onMouseDown={(event) => {
                  event.preventDefault();
                  choose(member);
                }}
                onMouseEnter={() => setPick(i)}
                className={cn(
                  "rounded-control flex w-full cursor-pointer items-center gap-2.5 px-2.5 py-1.5 text-left text-sm",
                  i === picked && "bg-raised",
                )}
              >
                <Avatar
                  name={member.name}
                  email={member.email}
                  color={member.color}
                  className="size-6"
                />
                <span className="font-medium">
                  {member.name.trim() || member.email}
                </span>
                <span className="text-fg-subtle truncate">{member.email}</span>
              </button>
            </li>
          ))}
        </ul>
      ) : null}
      <div className="rounded-panel bg-raised/70 focus-within:bg-raised flex flex-col transition-colors">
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
        <div className="flex items-end gap-1 p-1.5">
          <button
            type="button"
            aria-label="Add files"
            title="Add files"
            onClick={() => filePicker.current?.click()}
            className="rounded-control text-fg-subtle hover:bg-surface hover:text-fg grid size-9 shrink-0 cursor-pointer place-items-center"
          >
            <Paperclip className="size-4" />
          </button>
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
          <textarea
            ref={field}
            value={text}
            rows={1}
            placeholder={placeholder}
            aria-label={placeholder}
            onChange={(event) => {
              setText(event.target.value);
              readMention(event.target.value, event.target.selectionStart);
            }}
            onSelect={(event) =>
              readMention(
                event.currentTarget.value,
                event.currentTarget.selectionStart,
              )
            }
            onBlur={() => setQuery(null)}
            onPaste={(event) => {
              const files = [...event.clipboardData.files];
              if (files.length) {
                event.preventDefault();
                addFiles(files);
              }
            }}
            onKeyDown={(event) => {
              if (candidates.length) {
                if (event.key === "ArrowDown" || event.key === "ArrowUp") {
                  event.preventDefault();
                  const step = event.key === "ArrowDown" ? 1 : -1;
                  setPick(
                    (picked + step + candidates.length) % candidates.length,
                  );
                  return;
                }
                if (event.key === "Enter" || event.key === "Tab") {
                  event.preventDefault();
                  choose(candidates[picked]!);
                  return;
                }
                if (event.key === "Escape") {
                  event.preventDefault();
                  setQuery(null);
                  return;
                }
              }
              if (
                event.key === "Enter" &&
                !event.shiftKey &&
                !event.nativeEvent.isComposing
              ) {
                event.preventDefault();
                submit();
              }
            }}
            className="placeholder:text-fg-subtle field-sizing-content max-h-60 min-h-9 min-w-0 flex-1 resize-none bg-transparent px-1.5 py-1.5 text-sm leading-6 outline-none"
          />
          <button
            type="button"
            aria-label="Send"
            title="Send"
            disabled={!canSend}
            onClick={submit}
            className="rounded-control bg-accent text-accent-ink grid size-9 shrink-0 cursor-pointer place-items-center transition-opacity disabled:cursor-default disabled:opacity-30"
          >
            <SendHorizontal className="size-4" />
          </button>
        </div>
      </div>
      <p className="text-fg-subtle text-2xs mt-1.5 hidden px-1 sm:block">
        Enter sends, Shift+Enter adds a line. Type @ to mention someone.
      </p>
    </div>
  );
}
