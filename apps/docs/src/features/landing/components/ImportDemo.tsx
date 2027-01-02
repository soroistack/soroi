import type { DocNode } from "~/features/documents/doc";
import { lazy, Suspense, useRef, useState } from "react";
import { Button } from "@soroi/ui";
import { FileUp } from "lucide-react";
import { FileTile } from "~/features/landing/components/FileTile";
import { LEASE_NAME } from "~/features/landing/demo-lease";
import { keepImage } from "~/features/landing/keep-image";

const DemoDocument = lazy(() =>
  import("~/features/landing/components/DemoDocument").then((module) => ({
    default: module.DemoDocument,
  })),
);

type Opened = { id: string; title: string; body: DocNode };

export function ImportDemo() {
  const input = useRef<HTMLInputElement>(null);
  const [opened, setOpened] = useState<Opened | null>(null);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState<string | null>(null);

  async function open(getFile: () => File | Promise<File>) {
    setBusy(true);
    setFailed(null);
    try {
      const file = await getFile();
      const { importDocx } = await import("~/features/documents/docx-import");
      const imported = await importDocx(file, keepImage);
      setOpened({ id: `${file.name}-${Date.now()}`, ...imported });
    } catch {
      setFailed("This file could not be read as a Word document.");
    } finally {
      setBusy(false);
    }
  }

  const openLease = () =>
    open(() =>
      import("~/features/landing/lease-file").then((module) =>
        module.leaseFile(),
      ),
    );

  return (
    <div
      className="flex flex-col gap-3"
      onDragOver={(event) => event.preventDefault()}
      onDrop={(event) => {
        event.preventDefault();
        const file = event.dataTransfer.files[0];
        if (file) void open(() => file);
      }}
    >
      <input
        ref={input}
        type="file"
        accept=".docx"
        hidden
        onChange={(event) => {
          const file = event.target.files?.[0];
          event.target.value = "";
          if (file) void open(() => file);
        }}
      />
      {opened ? (
        <Suspense fallback={<div className="docs-window docs-read" />}>
          <DemoDocument
            key={opened.id}
            document={opened}
            className="docs-read"
            bar={(_, pages) => (
              <div className="flex min-h-10 items-center justify-between gap-4">
                <p className="min-w-0 truncate font-medium">
                  {opened.title}
                  {pages > 0 ? (
                    <span className="text-fg-muted ml-3 text-sm font-normal tabular-nums">
                      {pages} {pages === 1 ? "page" : "pages"}
                    </span>
                  ) : null}
                </p>
                <button
                  type="button"
                  onClick={() => setOpened(null)}
                  className="text-fg-muted hover:text-fg min-h-10 shrink-0 cursor-pointer text-sm font-medium transition-colors duration-150"
                >
                  Close it
                </button>
              </div>
            )}
          />
        </Suspense>
      ) : (
        <div className="docs-drop paper-canvas rounded-panel flex flex-col items-center justify-center gap-8 p-5">
          <div className="w-full max-w-sm">
            <FileTile type="W" name={LEASE_NAME}>
              Rasmus sent it this morning.
            </FileTile>
          </div>
          <div className="flex flex-wrap justify-center gap-3">
            <Button variant="primary" loading={busy} onClick={openLease}>
              Open it
            </Button>
            <Button
              variant="ghost"
              disabled={busy}
              onClick={() => input.current?.click()}
            >
              <FileUp />
              Choose your own
            </Button>
          </div>
          <p role="status" className="text-danger min-h-5 text-sm">
            {failed}
          </p>
        </div>
      )}
    </div>
  );
}
