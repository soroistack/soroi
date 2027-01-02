import type { Shown } from "~/features/grid/geometry";
import type { HeroLayout, HeroScene } from "~/features/landing/hero-script";
import { cellKey } from "~/features/formulas/address";
import { createEvaluator } from "~/features/formulas/evaluate";
import { CellEditor } from "~/features/grid/components/CellEditor";
import { ColumnHeader } from "~/features/grid/components/ColumnHeader";
import { FormulaBar } from "~/features/grid/components/FormulaBar";
import { GridRow } from "~/features/grid/components/GridRow";
import { RefBoxes } from "~/features/grid/components/RefBoxes";
import { SelectionBox } from "~/features/grid/components/SelectionBox";
import {
  colEdges,
  HEAD_H,
  HEAD_W,
  ROW_H,
  shownOf,
} from "~/features/grid/geometry";
import { HeroPointer } from "~/features/landing/components/HeroPointer";
import { HeroThreads } from "~/features/landing/components/HeroThreads";
import { BUDGET_TITLE } from "~/features/landing/demo-budget";
import { bookOf } from "~/features/workbooks/book";

const nothing = () => undefined;

// The app's grid, played by the scene. The formulas are really computed.
export function HeroGrid({
  layout,
  scene,
}: {
  layout: HeroLayout;
  scene: HeroScene;
}) {
  const { active, edit } = scene;
  const edges = colEdges(layout.widths, layout.cols);
  const values = createEvaluator(
    bookOf([{ name: "Costs", cells: scene.cells }]),
  ).tabValues(0);
  const lines = new Map<number, Map<number, Shown>>();
  for (const cell of scene.cells) {
    const line = lines.get(cell.row) ?? new Map<number, Shown>();
    lines.set(cell.row, line);
    line.set(
      cell.col,
      shownOf(values.get(cellKey(cell.row, cell.col)) ?? null, cell),
    );
  }
  const area = {
    top: active.row,
    bottom: active.row,
    left: active.col,
    right: active.col,
  };
  return (
    <div className="sheets-hero-grid bg-surface">
      <p className="flex h-11 items-center px-4 font-medium">{BUDGET_TITLE}</p>
      <FormulaBar
        sheet={{
          active,
          area,
          edit: edit && { ...edit, mode: "type", source: "cell" },
          activeCell: scene.cells.find(
            (cell) => cell.row === active.row && cell.col === active.col,
          ),
          setEdit: nothing,
          startEdit: nothing,
          onEditorKey: nothing,
        }}
      />
      <div
        className="relative"
        style={{
          width: HEAD_W + edges[layout.cols]!,
          height: HEAD_H + layout.rows * ROW_H,
        }}
      >
        <div className="flex h-7">
          <div className="border-line bg-cell-head h-7 w-12 shrink-0 border-r border-b" />
          {Array.from({ length: layout.cols }, (_, col) => (
            <ColumnHeader
              key={col}
              col={col}
              width={edges[col + 1]! - edges[col]!}
              picked={col === active.col}
              onResizeStart={nothing}
            />
          ))}
        </div>
        {Array.from({ length: layout.rows }, (_, row) => (
          <GridRow
            key={row}
            row={row}
            edges={edges}
            line={lines.get(row)}
            picked={row === active.row}
          />
        ))}
        {scene.pulse
          ? [layout.total, layout.left].map((pos, i) => (
              <div
                key={i}
                className="sheets-count bg-accent/30"
                style={{
                  top: HEAD_H + pos.row * ROW_H,
                  left: HEAD_W + edges[pos.col]!,
                  width: edges[pos.col + 1]! - edges[pos.col]! - 1,
                  height: ROW_H - 1,
                }}
              />
            ))
          : null}
        <SelectionBox area={area} active={active} edges={edges} />
        <HeroThreads
          layout={layout}
          edges={edges}
          drawn={scene.threads}
          pulse={scene.pulse}
        />
        {edit ? (
          <>
            <RefBoxes
              text={edit.text}
              picked={edit.picked}
              tabName="Costs"
              edges={edges}
              rowCount={layout.rows}
              colCount={layout.cols}
            />
            <CellEditor
              text={edit.text}
              row={active.row}
              left={edges[active.col]!}
              width={edges[active.col + 1]! - edges[active.col]!}
              focus={false}
              onChange={nothing}
              onKeyDown={nothing}
            />
          </>
        ) : null}
        <HeroPointer at={scene.pointer} edges={edges} />
      </div>
    </div>
  );
}
