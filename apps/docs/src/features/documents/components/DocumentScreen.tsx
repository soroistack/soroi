import type { DocNode } from "~/features/documents/doc";
import type { PageSize } from "~/features/documents/page-setup";
import { useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { EditorContent } from "@tiptap/react";
import { ChevronLeft } from "lucide-react";
import { DeleteDocumentButton } from "~/features/documents/components/DeleteDocumentButton";
import { DocView } from "~/features/documents/components/DocView";
import { DownloadMenu } from "~/features/documents/components/DownloadMenu";
import { Paper } from "~/features/documents/components/Paper";
import { SaveStatus } from "~/features/documents/components/SaveStatus";
import { useAutosave } from "~/features/documents/components/use-autosave";
import { useDocumentEditor } from "~/features/documents/components/use-document-editor";
import { documentTitle, putInList } from "~/features/documents/document-cache";
import { PAGE_SIZES, pageSizes } from "~/features/documents/page-setup";
import { Toolbar } from "~/features/editor/components/Toolbar";
import { ToolbarSelect } from "~/features/editor/components/ToolbarSelect";
import { ShareButton } from "~/features/shares/components/ShareButton";
import { useTRPC } from "~/platform/trpc-client";

type DocumentData = {
  document: {
    id: string;
    title: string;
    body: DocNode;
    pageSize: PageSize;
    shareId: string | null;
    updatedAt: Date;
  };
  now: Date;
};

const PRINT_SIZE: Record<PageSize, string> = { a4: "A4", letter: "letter" };

export function DocumentScreen({ data }: { data: DocumentData }) {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const { document } = data;
  const [title, setTitle] = useState(document.title);
  const [pageSize, setPageSize] = useState(document.pageSize);
  const [pages, setPages] = useState(1);
  const titleRef = useRef(title);
  titleRef.current = title;
  const autosave = useAutosave(document.id);
  const editor = useDocumentEditor(document, {
    pageSize,
    onChange: (body) => autosave.save({ body }),
    onPages: setPages,
  });

  return (
    <div className="flex min-h-0 flex-1 flex-col print:block">
      <div className="border-line bg-surface sticky top-0 z-20 flex flex-col border-b print:hidden">
        <div className="flex min-h-12 items-center gap-2 px-2 pt-1.5 sm:px-3">
          <Link
            to="/"
            aria-label="All documents"
            title="All documents"
            className="rounded-chip text-fg-subtle hover:bg-raised hover:text-fg flex size-8 shrink-0 items-center justify-center"
          >
            <ChevronLeft className="size-4" />
          </Link>
          <input
            value={title}
            placeholder="Untitled document"
            aria-label="Document title"
            autoFocus={document.title === ""}
            maxLength={200}
            onChange={(event) => {
              setTitle(event.target.value);
              autosave.save({ title: event.target.value });
              putInList(queryClient, trpc, {
                id: document.id,
                title: event.target.value,
                updatedAt: new Date(),
              });
            }}
            onKeyDown={(event) => {
              if (event.key === "Enter") {
                event.preventDefault();
                editor?.commands.focus("start");
              }
            }}
            className="rounded-chip hover:border-line-strong focus-visible:border-accent/60 placeholder:text-fg-subtle min-w-0 flex-1 truncate border border-transparent bg-transparent px-2 py-1 text-base font-medium outline-none sm:max-w-md"
          />
          <SaveStatus
            state={autosave.state}
            updatedAt={document.updatedAt}
            now={data.now}
          />
          <div className="ml-auto flex shrink-0 items-center gap-0.5">
            <ToolbarSelect
              label="Paper size"
              value={pageSize}
              options={PAGE_SIZES.map((size) => ({
                value: size,
                label: pageSizes[size].label,
              }))}
              onChange={(value) => {
                const next = value as PageSize;
                setPageSize(next);
                autosave.save({ pageSize: next });
                // The pagination reads the size on its next pass.
                editor?.view.dispatch(editor.state.tr);
              }}
              className="text-caption hidden sm:block"
            />
            <DownloadMenu
              getDocument={() => ({
                title: titleRef.current,
                body:
                  (editor?.getJSON() as DocNode | undefined) ?? document.body,
                pageSize,
              })}
            />
            <ShareButton documentId={document.id} shareId={document.shareId} />
            <DeleteDocumentButton documentId={document.id} />
          </div>
        </div>
        <Toolbar editor={editor} />
      </div>
      <div className="paper-canvas flex-1 overflow-x-auto print:overflow-visible">
        <style>{`@page { size: ${PRINT_SIZE[pageSize]}; margin: 25.4mm; }`}</style>
        <h1 className="sr-only">{documentTitle(title)}</h1>
        <Paper pageSize={pageSize} pages={pages}>
          {editor ? (
            <EditorContent editor={editor} />
          ) : (
            <DocView doc={document.body} />
          )}
        </Paper>
        {pages > 0 ? (
          <p className="text-fg-subtle text-caption pb-6 text-center tabular-nums print:hidden">
            {pages} {pages === 1 ? "page" : "pages"}
          </p>
        ) : null}
      </div>
    </div>
  );
}
