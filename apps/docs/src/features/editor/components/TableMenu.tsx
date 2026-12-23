import type { Editor } from "@tiptap/react";
import {
  ArrowDownToLine,
  ArrowRightToLine,
  ArrowUpToLine,
  ChevronDown,
  Columns3,
  Heading,
  Rows3,
  Sheet,
  Table,
  Trash2,
} from "lucide-react";
import { MenuRow } from "~/features/editor/components/MenuRow";
import { Popover } from "~/ui/Popover";

export function TableMenu({
  editor,
  inTable,
}: {
  editor: Editor;
  inTable: boolean;
}) {
  const run = (
    close: () => void,
    command: (
      chain: ReturnType<Editor["chain"]>,
    ) => ReturnType<Editor["chain"]>,
  ) => {
    command(editor.chain().focus()).run();
    close();
  };
  return (
    <Popover
      label="Table"
      trigger={
        <>
          <Table />
          <ChevronDown className="size-3!" />
        </>
      }
    >
      {(close) =>
        inTable ? (
          <div className="flex flex-col">
            <MenuRow onSelect={() => run(close, (c) => c.addRowBefore())}>
              <ArrowUpToLine />
              Row above
            </MenuRow>
            <MenuRow onSelect={() => run(close, (c) => c.addRowAfter())}>
              <ArrowDownToLine />
              Row below
            </MenuRow>
            <MenuRow onSelect={() => run(close, (c) => c.addColumnAfter())}>
              <ArrowRightToLine />
              Column to the right
            </MenuRow>
            <MenuRow onSelect={() => run(close, (c) => c.toggleHeaderRow())}>
              <Heading />
              Header row on or off
            </MenuRow>
            <MenuRow
              disabled={!editor.can().mergeOrSplit()}
              onSelect={() => run(close, (c) => c.mergeOrSplit())}
            >
              <Sheet />
              Merge or split cells
            </MenuRow>
            <hr className="border-line my-1" />
            <MenuRow danger onSelect={() => run(close, (c) => c.deleteRow())}>
              <Rows3 />
              Delete row
            </MenuRow>
            <MenuRow
              danger
              onSelect={() => run(close, (c) => c.deleteColumn())}
            >
              <Columns3 />
              Delete column
            </MenuRow>
            <MenuRow danger onSelect={() => run(close, (c) => c.deleteTable())}>
              <Trash2 />
              Delete table
            </MenuRow>
          </div>
        ) : (
          <div className="flex flex-col">
            {[
              [2, 2],
              [3, 3],
              [4, 3],
              [5, 4],
            ].map(([cols, rows]) => (
              <MenuRow
                key={`${cols}x${rows}`}
                onSelect={() =>
                  run(close, (c) =>
                    c.insertTable({ cols, rows, withHeaderRow: true }),
                  )
                }
              >
                <Table />
                {cols} × {rows} table
              </MenuRow>
            ))}
          </div>
        )
      }
    </Popover>
  );
}
