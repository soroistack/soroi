import type { DemoFile } from "~/features/landing/demo-files";
import { useState } from "react";
import { cn, inputClasses } from "@soroi/ui";
import { Folder } from "lucide-react";
import { FolderToolbar } from "~/features/browser/components/FolderToolbar";
import { NameDialog } from "~/features/browser/components/NameDialog";
import { FileRow } from "~/features/landing/components/FileRow";
import { LinkHeader } from "~/features/landing/components/LinkHeader";
import {
  DEMO_TOKEN,
  kitchenFiles,
  linkUrl,
} from "~/features/landing/demo-files";
import { mimeFor } from "~/features/nodes/file-types";
import { DropZone } from "~/features/uploads/components/DropZone";

const ROOM = 3;

function newToken() {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  return btoa(String.fromCharCode(...bytes))
    .replaceAll("+", "-")
    .replaceAll("/", "_")
    .replaceAll("=", "");
}

// The link setting of a folder, and under it the page this link opens. The visitor changes both.
export function LinkDemo() {
  const [link, setLink] = useState<{
    role: "view" | "edit";
    token: string;
  } | null>({ role: "view", token: DEMO_TOKEN });
  const [added, setAdded] = useState<DemoFile[]>([]);
  const [folders, setFolders] = useState<string[]>([]);
  const [naming, setNaming] = useState(false);
  const addFiles = (files: { file: File }[]) =>
    setAdded((old) =>
      [
        ...files.map(({ file }) => ({
          name: file.name,
          mime: mimeFor(file.name, file.type),
          size: file.size,
        })),
        ...old,
      ].slice(0, ROOM),
    );
  return (
    <div className="flex flex-col gap-3">
      <div className="bg-surface rounded-panel flex flex-col gap-3 p-4">
        <label className="flex flex-col gap-2 text-sm font-medium">
          Link to Kitchen
          <select
            value={link?.role ?? "off"}
            onChange={(event) => {
              const role = event.target.value;
              setLink(
                role === "off"
                  ? null
                  : {
                      role: role as "view" | "edit",
                      token: link?.token ?? newToken(),
                    },
              );
            }}
            className={cn(
              inputClasses,
              "bg-surface [&_option]:bg-surface [&_option]:text-fg h-11",
            )}
          >
            <option value="off">Off: only you</option>
            <option value="view">Anyone with the link can view</option>
            <option value="edit">
              Anyone with the link can view and add files
            </option>
          </select>
        </label>
        <p
          className={cn(
            inputClasses,
            "flex h-10 items-center font-mono",
            !link && "opacity-50",
          )}
        >
          <span className="truncate">
            {link ? linkUrl(link.token) : "No link"}
          </span>
        </p>
      </div>
      <DropZone
        enabled={link?.role === "edit"}
        label="Drop to upload into Kitchen"
        onFiles={addFiles}
      >
        <div
          aria-live="polite"
          className="files-page bg-surface rounded-panel flex flex-col gap-4 p-4"
        >
          <LinkHeader />
          {link ? (
            <>
              <div className="flex flex-wrap items-end justify-between gap-3 px-3">
                <p className="font-display text-title font-medium tracking-tight">
                  Kitchen
                </p>
                {link.role === "edit" ? (
                  <FolderToolbar
                    onNewFolder={() => setNaming(true)}
                    onFiles={addFiles}
                  />
                ) : (
                  <p className="text-fg-muted flex h-10 items-center text-sm">
                    You can view this folder.
                  </p>
                )}
              </div>
              <ul className="flex flex-col">
                {folders.map((name) => (
                  <li
                    key={name}
                    className="files-row flex items-center gap-3 px-3 text-sm font-medium"
                  >
                    <Folder className="fill-accent/25 text-accent size-4.5 shrink-0" />
                    <span className="truncate">{name}</span>
                  </li>
                ))}
                {[...added, ...kitchenFiles].map((file, i) => (
                  <li key={`${file.name}-${i}`}>
                    <FileRow file={file} />
                  </li>
                ))}
              </ul>
              {added.length > 0 ? (
                <p className="text-fg-muted px-3 text-sm">
                  This is a try-out. Your files did not leave this tab.
                </p>
              ) : null}
            </>
          ) : (
            <p className="px-3 py-6 font-medium">
              This link was turned off, or it never worked.
            </p>
          )}
        </div>
      </DropZone>
      {naming ? (
        <NameDialog
          title="New folder"
          label="Folder name"
          initial="New folder"
          submitLabel="Create"
          onSubmit={(name) => {
            setFolders([name]);
            return Promise.resolve();
          }}
          onClose={() => setNaming(false)}
        />
      ) : null}
    </div>
  );
}
