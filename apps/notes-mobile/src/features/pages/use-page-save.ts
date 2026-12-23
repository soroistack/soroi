import type { DocNode } from "~/features/doc/doc";
import { useEffect, useRef } from "react";
import { normalize } from "~/features/doc/doc";
import { deletePage, editPage, getPage } from "~/features/store/db";

type Edit = { title?: string; doc?: DocNode };

const SAVE_MS = 400;

/** Saves edits shortly after the last keystroke, and on leaving the page. */
export function usePageSave(pageId: string, isNew: boolean) {
  const pending = useRef<Edit>({});
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  function flush() {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
    if (Object.keys(pending.current).length === 0) return;
    editPage(pageId, pending.current);
    pending.current = {};
  }

  // A new page left empty, without a date or task, is removed on leaving, so the list stays clean.
  useEffect(
    () => () => {
      flush();
      const saved = getPage(pageId);
      const empty =
        saved &&
        !saved.title.trim() &&
        !saved.plan &&
        !normalize(saved.doc).content;
      if (isNew && empty) deletePage(pageId);
    },
    [pageId],
  );

  return function save(edit: Edit) {
    pending.current = { ...pending.current, ...edit };
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(flush, SAVE_MS);
  };
}
