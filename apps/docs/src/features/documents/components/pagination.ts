import type { EditorView } from "@tiptap/pm/view";
import type { LayoutBlock } from "~/features/documents/page-layout";
import type { PageSize } from "~/features/documents/page-setup";
import { Plugin, PluginKey } from "@tiptap/pm/state";
import { Decoration, DecorationSet } from "@tiptap/pm/view";
import { Extension } from "@tiptap/react";
import { layoutPages } from "~/features/documents/page-layout";
import { PAGE_GAP_PX, pagePx } from "~/features/documents/page-setup";

type Options = {
  pageSize: () => PageSize;
  onPages: (pages: number) => void;
  // Shows pages on a narrow screen too.
  alwaysPaged: boolean;
};

const key = new PluginKey<DecorationSet>("pagination");

// Narrow screens show the text without pages. Print still breaks pages there, by the browser's own rules.
const PAGED_MEDIA = "(min-width: 52.5rem)";

function gapWidget(pos: number, height: number) {
  return Decoration.widget(
    pos,
    () => {
      const gap = document.createElement("div");
      gap.className = "page-gap";
      gap.contentEditable = "false";
      gap.style.height = `${height}px`;
      return gap;
    },
    { side: -1, key: `gap-${height}`, height },
  );
}

function sameGaps(a: Decoration[], b: { pos: number; height: number }[]) {
  return (
    a.length === b.length &&
    a.every(
      (deco, i) =>
        deco.from === b[i]!.pos &&
        (deco.spec as { height: number }).height === b[i]!.height,
    )
  );
}

// Measures the top-level blocks without the gaps that are in place now, then lays them out again.
// A gap moves only the blocks after it, so a second pass gives the same result and the loop stops.
function paginate(view: EditorView, options: Options) {
  const current = key.getState(view.state)?.find() ?? [];
  const paged = options.alwaysPaged || window.matchMedia(PAGED_MEDIA).matches;
  const blocks: LayoutBlock[] = [];
  const positions: number[] = [];
  if (paged) {
    view.state.doc.forEach((node, offset) => {
      const element = view.nodeDOM(offset);
      if (!(element instanceof HTMLElement)) return;
      const shift = current
        .filter((deco) => deco.from <= offset)
        .reduce(
          (sum, deco) => sum + (deco.spec as { height: number }).height,
          0,
        );
      const top = element.offsetTop - shift;
      blocks.push({
        top,
        bottom: top + element.offsetHeight,
        pageBreak: node.type.name === "pageBreak",
        keepWithNext: node.type.name === "heading",
      });
      positions.push(offset);
    });
  }
  const page = pagePx(options.pageSize());
  const layout = layoutPages(blocks, {
    contentHeight: page.height - 2 * page.margin,
    stride: page.height + PAGE_GAP_PX,
  });
  const gaps = paged
    ? layout.gaps.map((gap) => ({
        pos: positions[gap.index]!,
        height: gap.height,
      }))
    : [];
  view.dom.style.setProperty("--pages", String(layout.pages));
  options.onPages(paged ? layout.pages : 0);
  if (sameGaps(current, gaps)) return;
  const decorations = DecorationSet.create(
    view.state.doc,
    gaps.map((gap) => gapWidget(gap.pos, gap.height)),
  );
  view.dispatch(
    view.state.tr.setMeta(key, decorations).setMeta("addToHistory", false),
  );
}

// Word's print layout: the text flows over sheets of paper, and a block that does not fit
// starts on the next sheet. The sheets themselves are drawn by CSS behind the text.
export const Pagination = Extension.create<Options>({
  name: "pagination",

  addOptions() {
    return { pageSize: () => "a4", onPages: () => {}, alwaysPaged: false };
  },

  addProseMirrorPlugins() {
    const options = this.options;
    return [
      new Plugin<DecorationSet>({
        key,
        state: {
          init: () => DecorationSet.empty,
          apply: (tr, value) =>
            (tr.getMeta(key) as DecorationSet | undefined) ??
            value.map(tr.mapping, tr.doc),
        },
        props: { decorations: (state) => key.getState(state) },
        view: (view) => {
          let frame = 0;
          const schedule = () => {
            cancelAnimationFrame(frame);
            frame = requestAnimationFrame(() => paginate(view, options));
          };
          // Images, fonts and window size change block heights without a transaction.
          const observer = new ResizeObserver(schedule);
          observer.observe(view.dom);
          const media = window.matchMedia(PAGED_MEDIA);
          media.addEventListener("change", schedule);
          void document.fonts.ready.then(schedule);
          schedule();
          return {
            update: schedule,
            destroy: () => {
              cancelAnimationFrame(frame);
              observer.disconnect();
              media.removeEventListener("change", schedule);
            },
          };
        },
      }),
    ];
  },
});
