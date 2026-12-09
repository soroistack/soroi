import type { Tab } from "~/features/book/model";
import type { Evaluator } from "~/features/formulas/evaluate";
import type { Picked, Pos, Selection } from "~/features/grid/selection";
import type { Window } from "~/features/grid/viewport";
import { useEffect, useMemo, useRef, useState } from "react";
import { StyleSheet, View } from "react-native";
import {
  GestureDetector,
  usePanGesture,
  usePinchGesture,
  useSimultaneousGestures,
  useTapGesture,
} from "react-native-gesture-handler";
import Animated, {
  cancelAnimation,
  useAnimatedReaction,
  useAnimatedStyle,
  useSharedValue,
  withDecay,
  withTiming,
} from "react-native-reanimated";
import { scheduleOnRN } from "react-native-worklets";
import { cellKey, keyCol, keyRow } from "~/features/formulas/address";
import { AreaBox } from "~/features/grid/components/AreaBox";
import { CellText } from "~/features/grid/components/CellText";
import { ColumnHeads } from "~/features/grid/components/ColumnHeads";
import { GridLines } from "~/features/grid/components/GridLines";
import { RowHeads } from "~/features/grid/components/RowHeads";
import {
  colEdges,
  HEAD_H,
  HEAD_W,
  ROW_H,
  shownOf,
} from "~/features/grid/geometry";
import { refAreas } from "~/features/grid/ref-areas";
import { areaOf } from "~/features/grid/selection";
import {
  colAt,
  contentPoint,
  covers,
  layerShift,
  maxScroll,
  rowAt,
  windowOf,
} from "~/features/grid/viewport";
import { useColors } from "~/features/theme/theme";
import { formatOf } from "~/features/workbooks/format";

const MIN_ZOOM = 0.5;
const MAX_ZOOM = 2.5;
// Extra screens drawn around the view, so a short scroll needs no new cells.
const PAD = 0.75;

type Props = {
  tab: Tab;
  tabIndex: number;
  evaluator: Evaluator;
  selection: Selection;
  // The formula being typed, for the reference boxes.
  formula: { text: string; picked: Picked | null } | null;
  // Where a drag may start to pick a range: the active cell, or the reference just put in a formula.
  dragFrom: Selection | null;
  // Changes when the active cell must scroll into view, like after Next.
  reveal: number;
  onTap: (pos: Pos) => void;
  onDrag: (pos: Pos) => void;
};

/** How far the grid reaches: past the last filled cell, so there is room to type. */
function extentOf(tab: Tab) {
  let rows = 0;
  let cols = 0;
  for (const key of tab.cells.keys()) {
    rows = Math.max(rows, keyRow(key) + 1);
    cols = Math.max(cols, keyCol(key) + 1);
  }
  return { rows: Math.max(rows + 100, 200), cols: Math.max(cols + 10, 26) };
}

/**
 * The sheet grid. One finger scrolls (or picks a range when it starts on the active cell), two
 * fingers zoom. Only the rows and columns in view are drawn.
 */
export function Grid(props: Props) {
  const { tab, tabIndex, evaluator, selection, formula, dragFrom, reveal } =
    props;
  const colors = useColors();
  const extent = useMemo(() => extentOf(tab), [tab]);
  const edges = useMemo(
    () => colEdges(tab.colWidths, extent.cols),
    [tab.colWidths, extent.cols],
  );
  const width = edges[extent.cols]!;
  const height = extent.rows * ROW_H;

  const sx = useSharedValue(0);
  const sy = useSharedValue(0);
  const zoom = useSharedValue(1);
  const viewW = useSharedValue(0);
  const viewH = useSharedValue(0);
  const edgesSV = useSharedValue(edges);
  const rowsSV = useSharedValue(extent.rows);
  const dragArea = useSharedValue<number[] | null>(null);
  const dragging = useSharedValue(false);
  const focal = useSharedValue({ x: 0, y: 0 });
  const drawn = useSharedValue<Window>({ r0: 0, r1: 60, c0: 0, c1: 12 });
  const [win, setWin] = useState<Window>({ r0: 0, r1: 60, c0: 0, c1: 12 });

  // Gestures run on the UI thread. They call the latest props through this ref.
  const latest = useRef(props);
  latest.current = props;
  const tapJS = (row: number, col: number) =>
    latest.current.onTap({ row, col });
  const dragJS = (row: number, col: number) =>
    latest.current.onDrag({ row, col });

  useEffect(() => {
    edgesSV.value = edges;
    rowsSV.value = extent.rows;
  }, [edges, extent.rows, edgesSV, rowsSV]);

  useEffect(() => {
    dragArea.value = dragFrom
      ? (() => {
          const area = areaOf(dragFrom);
          return [
            edges[area.left] ?? 0,
            area.top * ROW_H,
            edges[area.right + 1] ?? 0,
            (area.bottom + 1) * ROW_H,
          ];
        })()
      : null;
  }, [dragFrom, edges, dragArea]);

  // Scrolls the active cell into view.
  useEffect(() => {
    if (!reveal) return;
    const { row, col } = selection.anchor;
    const z = zoom.value;
    const w = viewW.value / z - HEAD_W;
    const h = viewH.value / z - HEAD_H;
    const left = edges[col] ?? 0;
    const right = edges[col + 1] ?? left;
    const top = row * ROW_H;
    let x = sx.value;
    let y = sy.value;
    if (left < x) x = left;
    else if (right > x + w) x = Math.min(left, right - w);
    if (top < y) y = top;
    else if (top + ROW_H > y + h) y = top + ROW_H - h;
    const timing = { duration: 180 };
    if (x !== sx.value) sx.value = withTiming(Math.max(0, x), timing);
    if (y !== sy.value) sy.value = withTiming(Math.max(0, y), timing);
    // Only `reveal` asks for a scroll; a cell picked by a tap is in view already.
  }, [reveal]);

  useAnimatedReaction(
    () =>
      windowOf(
        sx.value,
        sy.value,
        zoom.value,
        viewW.value,
        viewH.value,
        edgesSV.value,
        rowsSV.value,
        0,
      ),
    (visible) => {
      if (covers(drawn.value, visible)) return;
      const next = windowOf(
        sx.value,
        sy.value,
        zoom.value,
        viewW.value,
        viewH.value,
        edgesSV.value,
        rowsSV.value,
        PAD,
      );
      drawn.value = next;
      scheduleOnRN(setWin, next);
    },
  );

  const tap = useTapGesture({
    // A finger that moves is scrolling, not picking a cell.
    maxDistance: 10,
    onActivate: (e) => {
      "worklet";
      const p = contentPoint(e.x, e.y, sx.value, sy.value, zoom.value);
      if (p.x < 0 || p.y < 0) return;
      scheduleOnRN(tapJS, rowAt(p.y, rowsSV.value), colAt(edgesSV.value, p.x));
    },
  });

  const pan = usePanGesture({
    maxPointers: 1,
    minDistance: 4,
    onBegin: (e) => {
      "worklet";
      cancelAnimation(sx);
      cancelAnimation(sy);
      const p = contentPoint(e.x, e.y, sx.value, sy.value, zoom.value);
      const area = dragArea.value;
      // A finger is wider than a small cell, so the drag spot reaches a little past it.
      const slack = 10 / zoom.value;
      dragging.value =
        area !== null &&
        p.x >= area[0]! - slack &&
        p.x <= area[2]! + slack &&
        p.y >= area[1]! - slack &&
        p.y <= area[3]! + slack;
    },
    onUpdate: (e) => {
      "worklet";
      const z = zoom.value;
      if (dragging.value) {
        const p = contentPoint(e.x, e.y, sx.value, sy.value, z);
        scheduleOnRN(
          dragJS,
          rowAt(Math.max(0, p.y), rowsSV.value),
          colAt(edgesSV.value, Math.max(0, p.x)),
        );
        return;
      }
      const maxX = maxScroll(width, viewW.value, HEAD_W, z);
      const maxY = maxScroll(height, viewH.value, HEAD_H, z);
      sx.value = Math.max(0, Math.min(maxX, sx.value - e.changeX / z));
      sy.value = Math.max(0, Math.min(maxY, sy.value - e.changeY / z));
    },
    onDeactivate: (e) => {
      "worklet";
      if (dragging.value) return;
      const z = zoom.value;
      sx.value = withDecay({
        velocity: -e.velocityX / z,
        clamp: [0, maxScroll(width, viewW.value, HEAD_W, z)],
      });
      sy.value = withDecay({
        velocity: -e.velocityY / z,
        clamp: [0, maxScroll(height, viewH.value, HEAD_H, z)],
      });
    },
  });

  const pinch = usePinchGesture({
    onActivate: (e) => {
      "worklet";
      cancelAnimation(sx);
      cancelAnimation(sy);
      focal.value = { x: e.focalX, y: e.focalY };
    },
    onUpdate: (e) => {
      "worklet";
      const old = zoom.value;
      const z = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, old * e.scaleChange));
      // The content under the fingers stays under them, and moves with them.
      const before = contentPoint(
        focal.value.x,
        focal.value.y,
        sx.value,
        sy.value,
        old,
      );
      const x = before.x + HEAD_W - e.focalX / z;
      const y = before.y + HEAD_H - e.focalY / z;
      zoom.value = z;
      sx.value = Math.max(
        0,
        Math.min(maxScroll(width, viewW.value, HEAD_W, z), x),
      );
      sy.value = Math.max(
        0,
        Math.min(maxScroll(height, viewH.value, HEAD_H, z), y),
      );
      focal.value = { x: e.focalX, y: e.focalY };
    },
  });

  const gesture = useSimultaneousGestures(pan, pinch, tap);

  const bodyStyle = useAnimatedStyle(() => ({
    transform: [
      { translateX: layerShift(HEAD_W - sx.value, width, zoom.value) },
      { translateY: layerShift(HEAD_H - sy.value, height, zoom.value) },
      { scale: zoom.value },
    ],
  }));
  const colHeadStyle = useAnimatedStyle(() => ({
    transform: [
      { translateX: layerShift(HEAD_W - sx.value, width, zoom.value) },
      { translateY: layerShift(0, HEAD_H, zoom.value) },
      { scale: zoom.value },
    ],
  }));
  const rowHeadStyle = useAnimatedStyle(() => ({
    transform: [
      { translateX: layerShift(0, HEAD_W, zoom.value) },
      { translateY: layerShift(HEAD_H - sy.value, height, zoom.value) },
      { scale: zoom.value },
    ],
  }));
  const cornerStyle = useAnimatedStyle(() => ({
    width: HEAD_W * zoom.value,
    height: HEAD_H * zoom.value,
  }));

  const cells = [];
  for (let row = win.r0; row <= win.r1; row++) {
    for (let col = win.c0; col <= win.c1; col++) {
      const cell = tab.cells.get(cellKey(row, col));
      if (!cell) continue;
      const value =
        cell.input === "" ? null : evaluator.value(tabIndex, row, col);
      const left = edges[col]!;
      cells.push(
        <CellText
          key={`${row}:${col}`}
          left={left}
          top={row * ROW_H}
          width={edges[col + 1]! - left}
          shown={shownOf(value, formatOf(cell))}
          number={typeof value === "number"}
        />,
      );
    }
  }

  const area = areaOf(selection);
  const many = area.top !== area.bottom || area.left !== area.right;
  const refs = formula
    ? refAreas(formula.text, formula.picked, tab.name, extent.rows, extent.cols)
    : [];

  return (
    <GestureDetector gesture={gesture}>
      <View
        style={[styles.grid, { backgroundColor: colors.canvas }]}
        onLayout={(e) => {
          viewW.value = e.nativeEvent.layout.width;
          viewH.value = e.nativeEvent.layout.height;
        }}
      >
        <Animated.View style={[{ width, height }, styles.layer, bodyStyle]}>
          <GridLines win={win} edges={edges} color={colors.grid} />
          {cells}
          {many ? (
            <AreaBox
              area={area}
              edges={edges}
              color={colors.accent}
              fill={colors.cellPick}
              width={1}
            />
          ) : null}
          <AreaBox
            area={{
              top: selection.anchor.row,
              bottom: selection.anchor.row,
              left: selection.anchor.col,
              right: selection.anchor.col,
            }}
            edges={edges}
            color={colors.accent}
            width={2}
          />
          {refs.map((ref) => (
            <AreaBox
              key={ref.key}
              area={ref}
              edges={edges}
              color={colors.refs[ref.color % colors.refs.length]!}
              fill={`${colors.refs[ref.color % colors.refs.length]!}1a`}
              width={2}
              dashed={ref.live}
            />
          ))}
        </Animated.View>
        <Animated.View
          style={[
            { width, height: HEAD_H, backgroundColor: colors.head },
            styles.layer,
            colHeadStyle,
          ]}
        >
          <ColumnHeads win={win} edges={edges} picked={area} />
        </Animated.View>
        <Animated.View
          style={[
            { width: HEAD_W, height, backgroundColor: colors.head },
            styles.layer,
            rowHeadStyle,
          ]}
        >
          <RowHeads win={win} picked={area} />
        </Animated.View>
        <Animated.View
          style={[styles.layer, { backgroundColor: colors.head }, cornerStyle]}
        />
      </View>
    </GestureDetector>
  );
}

const styles = StyleSheet.create({
  grid: { flex: 1, overflow: "hidden" },
  layer: { position: "absolute", left: 0, top: 0 },
});
