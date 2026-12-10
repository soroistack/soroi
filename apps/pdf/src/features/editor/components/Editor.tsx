import type { EditPlan, PageRef } from "~/features/editing/edit-plan";
import type {
  EditorValue,
  Signature,
  Source,
  Tool,
} from "~/features/editor/editor-context";
import type { PDFDocumentProxy } from "~/features/viewer/pdfjs";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { useQueries, useQueryClient } from "@tanstack/react-query";
import { useBlocker, useNavigate } from "@tanstack/react-router";
import { toast } from "sonner";
import {
  BASE,
  HIGHLIGHT_COLORS,
  INK_COLORS,
  hasChanges,
  normalAngle,
} from "~/features/editing/edit-plan";
import { AddPagesDialog } from "~/features/editor/components/AddPagesDialog";
import { EditorToolbar } from "~/features/editor/components/EditorToolbar";
import { PageView } from "~/features/editor/components/PageView";
import { SearchPanel } from "~/features/editor/components/SearchPanel";
import { SignatureDialog } from "~/features/editor/components/SignatureDialog";
import { ThumbnailRail } from "~/features/editor/components/ThumbnailRail";
import { EditorContext, updateMarkup } from "~/features/editor/editor-context";
import {
  buildPdf,
  downloadBytes,
  printBytes,
  uploadPdf,
} from "~/features/editor/save-pdf";
import { useEditHistory } from "~/features/editor/use-edit-history";
import { useSearch } from "~/features/editor/use-search";
import { pdfName, pdfTitle, splitName } from "~/features/pdfs/pdf-names";
import { useTRPC } from "~/platform/trpc-client";
import { NameDialog } from "~/ui/NameDialog";

const ZOOMS = [0.5, 0.67, 0.75, 0.9, 1, 1.1, 1.25, 1.5, 1.75, 2, 2.5, 3, 4];
type PageSize = { width: number; height: number };

const KEYS: Record<string, Tool> = {
  v: "select",
  h: "highlight",
  d: "ink",
  t: "text",
  n: "note",
};

function typing(target: EventTarget | null) {
  const element = target as HTMLElement | null;
  return (
    !!element &&
    (element.isContentEditable ||
      ["INPUT", "TEXTAREA", "SELECT"].includes(element.tagName))
  );
}

/** The editor of one PDF. Changes stay in the browser until Save writes a new file. */
export function Editor({
  pdf,
  doc,
}: {
  pdf: { id: string; name: string };
  doc: PDFDocumentProxy;
}) {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const history = useEditHistory(doc.numPages);
  const { plan, change } = history;
  const [sources, setSources] = useState<Record<string, Source>>(() => ({
    [BASE]: {
      id: BASE,
      key: crypto.randomUUID(),
      name: pdfTitle(pdf.name),
      doc,
      load: async () => (await doc.getData()).slice().buffer,
    },
  }));
  const [tool, setToolState] = useState<Tool>("select");
  const [highlightColor, setHighlightColor] = useState(HIGHLIGHT_COLORS[0]!);
  const [inkColor, setInkColor] = useState(INK_COLORS[0]!);
  const [zoom, setZoom] = useState(1);
  const [fit, setFit] = useState(true);
  const [fitScale, setFitScale] = useState(1);
  const [selectedMarkup, setSelectedMarkup] = useState<string | null>(null);
  const [editingMarkup, setEditingMarkup] = useState<string | null>(null);
  const [signature, setSignature] = useState<Signature | null>(null);
  const [dialog, setDialog] = useState<"sign" | "add" | "save-as" | null>(null);
  const [selectedPages, setSelectedPages] = useState<number[]>([]);
  const [current, setCurrent] = useState(0);
  const [searchOpen, setSearchOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [activeHit, setActiveHit] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const scroller = useRef<HTMLDivElement>(null);
  const saved = useRef(false);
  const scale = fit ? fitScale : zoom;
  const dirty = hasChanges(plan);

  // The size of every page at zoom 1, so pages take their place before they render and fit to
  // width knows the widest one.
  const sizes = useQueries({
    queries: Object.values(sources).map((source) => ({
      queryKey: ["pdf-sizes", source.key],
      staleTime: Infinity,
      queryFn: async () => {
        const out: PageSize[] = [];
        for (let number = 1; number <= source.doc.numPages; number += 1) {
          const viewport = (await source.doc.getPage(number)).getViewport({
            scale: 1,
          });
          out.push({ width: viewport.width, height: viewport.height });
        }
        return { id: source.id, sizes: out };
      },
    })),
  });
  const sizeTable = new Map(
    sizes.flatMap((query) =>
      query.data ? [[query.data.id, query.data.sizes]] : [],
    ),
  );
  function sizeOf(ref: PageRef): PageSize {
    const size = sizeTable.get(ref.source)?.[ref.index] ??
      sizeTable.get(BASE)?.[0] ?? { width: 612, height: 792 };
    return normalAngle(ref.rotate) % 180 === 0
      ? size
      : { width: size.height, height: size.width };
  }
  const widest = Math.max(...plan.pages.map((ref) => sizeOf(ref).width), 100);

  const search = useSearch(sources, plan.pages, searchOpen ? query : "");
  const results = search.data ?? [];

  useBlocker({
    shouldBlockFn: () =>
      hasChanges(plan) &&
      !saved.current &&
      !window.confirm("Leave without saving? Your changes will be lost."),
    enableBeforeUnload: () => hasChanges(plan) && !saved.current,
  });

  // Fit to width follows the size of the window, so it needs a ResizeObserver.
  useEffect(() => {
    const element = scroller.current;
    if (!element) return;
    const observer = new ResizeObserver(() =>
      setFitScale(
        Math.min(Math.max((element.clientWidth - 64) / widest, 0.25), 4),
      ),
    );
    observer.observe(element);
    return () => observer.disconnect();
  }, [widest]);

  // A zoom keeps the same part of the PDF in view.
  const ratio = useRef<number | null>(null);
  function rescale(next: () => void) {
    const element = scroller.current;
    if (element)
      ratio.current = element.scrollTop / Math.max(element.scrollHeight, 1);
    next();
  }
  useLayoutEffect(() => {
    const element = scroller.current;
    if (element && ratio.current !== null) {
      element.scrollTop = ratio.current * element.scrollHeight;
      ratio.current = null;
    }
  }, [scale]);

  function zoomBy(direction: number) {
    rescale(() => {
      const at = ZOOMS.findIndex((value) => value >= scale - 0.001);
      const index =
        direction > 0 ? (ZOOMS[at] === scale ? at + 1 : at) : at - 1;
      setZoom(ZOOMS[Math.min(Math.max(index, 0), ZOOMS.length - 1)]!);
      setFit(false);
    });
  }

  function jump(position: number) {
    scroller.current
      ?.querySelector(`[data-position="${position}"]`)
      ?.scrollIntoView({ block: "start" });
    setCurrent(position);
  }

  function onScroll() {
    const element = scroller.current;
    if (!element) return;
    const line = element.getBoundingClientRect().top + element.clientHeight / 3;
    const pages = element.querySelectorAll<HTMLElement>(".pdf-page");
    for (const page of pages) {
      if (page.getBoundingClientRect().bottom > line) {
        setCurrent(Number(page.dataset.position));
        return;
      }
    }
  }

  function setTool(next: Tool) {
    setToolState(next);
    setEditingMarkup(null);
    if (next !== "select") setSelectedMarkup(null);
    if (next !== "signature") setSignature(null);
  }

  // The selected pages, or the page in view when none is selected.
  const targets = selectedPages.length > 0 ? selectedPages : [current];
  const pagesLabel =
    targets.length === 1
      ? `page ${targets[0]! + 1}`
      : `${targets.length} pages`;

  function rotate(by: number) {
    const set = new Set(targets);
    change((value) => ({
      ...value,
      pages: value.pages.map((ref, at) =>
        set.has(at) ? { ...ref, rotate: normalAngle(ref.rotate + by) } : ref,
      ),
    }));
  }

  function deletePages() {
    const set = new Set(targets);
    if (set.size >= plan.pages.length) return;
    change((value) => ({
      ...value,
      pages: value.pages.filter((_, at) => !set.has(at)),
    }));
    setSelectedPages([]);
    setCurrent((at) => Math.min(at, plan.pages.length - set.size - 1));
  }

  function addSource(source: Source) {
    setSources((value) => ({ ...value, [source.id]: source }));
    const after = selectedPages.length
      ? Math.max(...selectedPages) + 1
      : plan.pages.length;
    const added: PageRef[] = Array.from(
      { length: source.doc.numPages },
      (_, index) => ({
        source: source.id,
        index,
        rotate: 0,
      }),
    );
    change((value) => ({
      ...value,
      pages: [
        ...value.pages.slice(0, after),
        ...added,
        ...value.pages.slice(after),
      ],
    }));
    setSelectedPages(added.map((_, at) => after + at));
    setDialog(null);
    toast.success(
      `Added ${added.length} pages from ${source.name}. Save to keep them.`,
    );
  }

  async function bytesNow(target: EditPlan = plan) {
    if (target === plan && !dirty)
      return new Uint8Array(await sources[BASE]!.load());
    const built = await buildPdf(sources, target);
    for (const problem of built.problems) toast.warning(problem);
    return built.bytes;
  }

  async function run(work: () => Promise<void>) {
    if (busy) return;
    setBusy(true);
    try {
      await work();
    } catch (error) {
      toast.error(
        error instanceof Error
          ? error.message
          : "Something went wrong. Try again.",
      );
    } finally {
      setBusy(false);
    }
  }

  function save(asName?: string) {
    void run(async () => {
      const bytes = await bytesNow();
      const result = await uploadPdf(
        bytes,
        asName ? { name: asName } : { replace: pdf.id },
      );
      saved.current = true;
      await queryClient.invalidateQueries(trpc.pdfs.pathFilter());
      if (asName) {
        toast.success(`Saved as ${result.name}.`);
        await navigate({ to: "/p/$pdfId", params: { pdfId: result.id } });
      } else toast.success("Saved.");
    });
  }

  function split() {
    void run(async () => {
      const refs = targets.map((at) => plan.pages[at]!);
      const bytes = await bytesNow({ ...plan, pages: refs });
      const result = await uploadPdf(bytes, {
        name: splitName(pdf.name, targets),
      });
      await queryClient.invalidateQueries(trpc.pdfs.list.pathFilter());
      toast.success(`Saved ${result.name}.`, {
        action: {
          label: "Open",
          onClick: () =>
            void navigate({ to: "/p/$pdfId", params: { pdfId: result.id } }),
        },
      });
    });
  }

  function pickHit(position: number) {
    setActiveHit(position);
    const hit = results[position];
    if (!hit) return;
    const at = plan.pages.findIndex(
      (ref) => `${ref.source}:${ref.index}` === hit.page,
    );
    const page = scroller.current?.querySelector<HTMLElement>(
      `[data-position="${at}"]`,
    );
    if (!page) return;
    page.scrollIntoView({ block: "start" });
    // The match is drawn in the page's SVG once the page has rendered.
    requestAnimationFrame(() =>
      page
        .querySelector(`[data-hit="${position}"]`)
        ?.scrollIntoView({ block: "center" }),
    );
  }

  // Keyboard shortcuts work anywhere on the page except in text inputs.
  const keys = useRef<(event: KeyboardEvent) => void>(() => {});
  keys.current = (event) => {
    const mod = event.metaKey || event.ctrlKey;
    const key = event.key.toLowerCase();
    if (mod && key === "f") {
      event.preventDefault();
      setSearchOpen(true);
      return;
    }
    if (mod && key === "s") {
      event.preventDefault();
      if (dirty) save();
      return;
    }
    if (mod && key === "p") {
      event.preventDefault();
      void run(async () => printBytes(await bytesNow()));
      return;
    }
    if (typing(event.target)) return;
    if (mod && key === "z") {
      event.preventDefault();
      if (event.shiftKey) history.redo();
      else history.undo();
    } else if (mod && key === "y") {
      event.preventDefault();
      history.redo();
    } else if (mod && (key === "=" || key === "+")) {
      event.preventDefault();
      zoomBy(1);
    } else if (mod && key === "-") {
      event.preventDefault();
      zoomBy(-1);
    } else if ((key === "delete" || key === "backspace") && selectedMarkup) {
      event.preventDefault();
      change(updateMarkup(selectedMarkup, () => null));
      setSelectedMarkup(null);
    } else if (key === "escape") {
      setTool("select");
      setSelectedMarkup(null);
    } else if (!mod && !event.altKey && KEYS[key]) setTool(KEYS[key]);
    else if (!mod && !event.altKey && key === "s") setDialog("sign");
  };
  useEffect(() => {
    const listener = (event: KeyboardEvent) => keys.current(event);
    window.addEventListener("keydown", listener);
    return () => window.removeEventListener("keydown", listener);
  }, []);

  const value: EditorValue = {
    sources,
    plan,
    change,
    tool,
    setTool,
    highlightColor,
    inkColor,
    scale,
    selectedMarkup,
    setSelectedMarkup,
    editingMarkup,
    setEditingMarkup,
    signature,
    placed: () => {
      setToolState("select");
      setSignature(null);
    },
    searchHits: searchOpen ? results : [],
    activeHit,
  };

  return (
    <EditorContext value={value}>
      <div className="flex min-h-0 flex-1 flex-col">
        <EditorToolbar
          name={pdf.name}
          actions={{
            onTool: setTool,
            onSign: () => setDialog("sign"),
            onHighlightColor: setHighlightColor,
            onInkColor: setInkColor,
            onUndo: history.undo,
            onRedo: history.redo,
            canUndo: history.canUndo,
            canRedo: history.canRedo,
            onZoom: zoomBy,
            onFit: () => rescale(() => setFit(true)),
            fit,
            page: current,
            pageCount: plan.pages.length,
            onJump: jump,
            pagesLabel,
            onRotate: rotate,
            onDeletePages: deletePages,
            canDeletePages: targets.length < plan.pages.length,
            onSplit: split,
            onAddPages: () => setDialog("add"),
            onSearch: () => setSearchOpen((open) => !open),
            searchOpen,
            onPrint: () => void run(async () => printBytes(await bytesNow())),
            onDownload: () =>
              void run(async () => downloadBytes(await bytesNow(), pdf.name)),
            onSave: () => save(),
            onSaveAs: () => setDialog("save-as"),
            dirty,
            busy,
          }}
        />
        <div className="flex min-h-0 flex-1">
          <div className="hidden md:flex">
            <ThumbnailRail
              current={current}
              selected={selectedPages}
              onSelect={setSelectedPages}
              onOpen={jump}
            />
          </div>
          <div
            ref={scroller}
            onScroll={onScroll}
            data-tool={tool}
            className="pdf-scroller bg-canvas min-w-0 flex-1 overflow-auto"
          >
            <div className="flex w-max min-w-full flex-col items-center gap-10 px-8 pt-8 pb-16">
              {plan.pages.map((pageRef, position) => (
                <PageView
                  key={`${pageRef.source}:${pageRef.index}`}
                  pageRef={pageRef}
                  position={position}
                  fallbackSize={sizeOf(pageRef)}
                />
              ))}
            </div>
          </div>
          {searchOpen ? (
            <SearchPanel
              query={query}
              onQuery={(text) => {
                setQuery(text);
                setActiveHit(null);
              }}
              results={results}
              searching={search.isFetching}
              active={activeHit}
              onPick={pickHit}
              onClose={() => setSearchOpen(false)}
            />
          ) : null}
        </div>
      </div>
      {dialog === "sign" ? (
        <SignatureDialog
          onClose={() => setDialog(null)}
          onDone={(value) => {
            setDialog(null);
            setTool("signature");
            setSignature(value);
            toast("Click where the signature goes.");
          }}
        />
      ) : null}
      {dialog === "add" ? (
        <AddPagesDialog
          currentId={pdf.id}
          onClose={() => setDialog(null)}
          onAdd={addSource}
        />
      ) : null}
      {dialog === "save-as" ? (
        <NameDialog
          title="Save as a new PDF"
          initial={pdfName(`${pdfTitle(pdf.name)} (edited)`)}
          action="Save"
          onClose={() => setDialog(null)}
          onDone={(name) => {
            setDialog(null);
            save(name);
          }}
        />
      ) : null}
    </EditorContext>
  );
}
