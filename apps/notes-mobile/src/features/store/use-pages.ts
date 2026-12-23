import { useEffect, useState } from "react";
import {
  getPage,
  listPages,
  onPagesChange,
  pageTitles,
} from "~/features/store/db";

// SQLite reads are synchronous and fast, so the hooks read on render and again after each change.

export function usePages(query: string) {
  const [, setTick] = useState(0);
  useEffect(() => onPagesChange(() => setTick((n) => n + 1)), []);
  return listPages(query);
}

/** The page as it is in the store. Edits made in the editor come back here after the save. */
export function usePage(id: string) {
  const [, setTick] = useState(0);
  useEffect(() => onPagesChange(() => setTick((n) => n + 1)), []);
  return getPage(id);
}

export function usePageTitles() {
  const [, setTick] = useState(0);
  useEffect(() => onPagesChange(() => setTick((n) => n + 1)), []);
  return pageTitles();
}
