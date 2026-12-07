import type { inferRouterOutputs } from "@trpc/server";
import type { Edit } from "~/features/formulas/refs";
import type { CellChange, GridCell } from "~/features/grid/selection";
import type { AppRouter } from "~/platform/root-router";
import { useMemo, useRef } from "react";
import {
  useIsMutating,
  useMutation,
  useQueryClient,
  useSuspenseQuery,
} from "@tanstack/react-query";
import { toast } from "sonner";
import { cellKey } from "~/features/formulas/address";
import { createEvaluator } from "~/features/formulas/evaluate";
import { bookOf } from "~/features/workbooks/book";
import { formatOf, isPlain } from "~/features/workbooks/format";
import { useTRPC } from "~/platform/trpc-client";

type WorkbookData = inferRouterOutputs<AppRouter>["workbooks"]["get"];
type UndoStep = { tabId: string; before: CellChange[]; after: CellChange[] };

// Other people's changes show within a few seconds. No polling while own writes are on the way.
const POLL_MS = 4000;

function applyCells(
  book: WorkbookData,
  tabId: string,
  changes: CellChange[],
): WorkbookData {
  return {
    ...book,
    tabs: book.tabs.map((tab) => {
      if (tab.id !== tabId) return tab;
      const byKey = new Map(
        tab.cells.map((item) => [cellKey(item.row, item.col), item]),
      );
      for (const change of changes) {
        const key = cellKey(change.row, change.col);
        if (change.input === "" && isPlain(change)) byKey.delete(key);
        else byKey.set(key, change);
      }
      return { ...tab, cells: [...byKey.values()] };
    }),
  };
}

export function useWorkbook(workbookId: string, tabId: string | undefined) {
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const getOptions = trpc.workbooks.get.queryOptions({ workbookId });
  const writing =
    useIsMutating({ mutationKey: trpc.workbooks.setCells.mutationKey() }) > 0;
  const { data: book } = useSuspenseQuery({
    ...getOptions,
    refetchInterval: writing ? false : POLL_MS,
  });
  const undoStack = useRef<UndoStep[]>([]);
  const redoStack = useRef<UndoStep[]>([]);

  const tabIndex = Math.max(
    0,
    book.tabs.findIndex((tab) => tab.id === tabId),
  );
  const tab = book.tabs[tabIndex]!;

  const cells = useMemo(
    () =>
      new Map<number, GridCell>(
        tab.cells.map((item) => [cellKey(item.row, item.col), item]),
      ),
    [tab],
  );
  const values = useMemo(
    () => createEvaluator(bookOf(book.tabs)).tabValues(tabIndex),
    [book.tabs, tabIndex],
  );

  const refresh = () =>
    queryClient.invalidateQueries({ queryKey: getOptions.queryKey });
  const onError = (error: { message: string }) => {
    toast.error(error.message);
    void refresh();
  };

  const setCells = useMutation(
    trpc.workbooks.setCells.mutationOptions({ onError }),
  );

  function writeCells(changes: CellChange[], record = true, target = tab.id) {
    if (!changes.length) return;
    const current = queryClient.getQueryData(getOptions.queryKey);
    if (record && current) {
      const own = current.tabs.find((item) => item.id === target);
      const byKey = new Map(
        own?.cells.map((item) => [cellKey(item.row, item.col), item]),
      );
      const before = changes.map((change) => {
        const old = byKey.get(cellKey(change.row, change.col));
        return {
          row: change.row,
          col: change.col,
          input: old?.input ?? "",
          ...formatOf(old),
        };
      });
      undoStack.current.push({ tabId: target, before, after: changes });
      if (undoStack.current.length > 200) undoStack.current.shift();
      redoStack.current = [];
    }
    // A poll that started before this write would bring the old cells back.
    void queryClient.cancelQueries({ queryKey: getOptions.queryKey });
    queryClient.setQueryData(getOptions.queryKey, (old) =>
      old ? applyCells(old, target, changes) : old,
    );
    setCells.mutate({ tabId: target, cells: changes });
  }

  function undo() {
    const step = undoStack.current.pop();
    if (!step) return null;
    redoStack.current.push(step);
    writeCells(step.before, false, step.tabId);
    return step;
  }

  function redo() {
    const step = redoStack.current.pop();
    if (!step) return null;
    undoStack.current.push(step);
    writeCells(step.after, false, step.tabId);
    return step;
  }

  // Row, column and tab changes move cells on the server, so the undo steps no longer fit.
  const structural = {
    onSuccess: () => {
      undoStack.current = [];
      redoStack.current = [];
      return refresh();
    },
    onError,
  };

  const editLines = useMutation(
    trpc.workbooks.editLines.mutationOptions(structural),
  );
  const addTab = useMutation(trpc.workbooks.addTab.mutationOptions(structural));
  const renameTab = useMutation(
    trpc.workbooks.renameTab.mutationOptions(structural),
  );
  const deleteTab = useMutation(
    trpc.workbooks.deleteTab.mutationOptions(structural),
  );
  const moveTab = useMutation(
    trpc.workbooks.moveTab.mutationOptions(structural),
  );
  const rename = useMutation(
    trpc.workbooks.rename.mutationOptions({ onSuccess: refresh, onError }),
  );
  const colWidth = useMutation(
    trpc.workbooks.setColWidth.mutationOptions({ onError }),
  );

  function setColWidth(col: number, width: number) {
    queryClient.setQueryData(getOptions.queryKey, (old) =>
      old
        ? {
            ...old,
            tabs: old.tabs.map((item) =>
              item.id === tab.id
                ? {
                    ...item,
                    colWidths: { ...item.colWidths, [String(col)]: width },
                  }
                : item,
            ),
          }
        : old,
    );
    colWidth.mutate({ tabId: tab.id, col, width });
  }

  return {
    book,
    tab,
    tabIndex,
    cells,
    values,
    writeCells,
    undo,
    redo,
    setColWidth,
    editLines: (edit: Edit) => editLines.mutate({ tabId: tab.id, ...edit }),
    addTab: (input: {
      name?: string;
      cells?: {
        row: number;
        col: number;
        input: string;
        bold?: boolean;
        italic?: boolean;
      }[];
    }) => addTab.mutateAsync({ workbookId, ...input }),
    renameTab: (id: string, name: string) =>
      renameTab.mutate({ tabId: id, name }),
    deleteTab: (id: string) => deleteTab.mutateAsync({ tabId: id }),
    moveTab: (id: string, position: number) =>
      moveTab.mutate({ tabId: id, position }),
    renameBook: (title: string) => rename.mutate({ workbookId, title }),
  };
}

export type WorkbookState = ReturnType<typeof useWorkbook>;
