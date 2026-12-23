import { describe, expect, test } from "vitest";
import {
  columnOf,
  dropMove,
  keyMove,
  moveAcross,
} from "~/features/issues/board-order";

const board = { todo: ["a", "b", "c"], doing: ["d"], done: [] };
const open = () => false;

describe("columnOf", () => {
  test("finds the column of a card or a column id", () => {
    expect(columnOf(board, "b")).toBe("todo");
    expect(columnOf(board, "done")).toBe("done");
    expect(columnOf(board, "x")).toBeUndefined();
  });
});

describe("moveAcross", () => {
  test("moves a card into another column at the index", () => {
    expect(moveAcross(board, "b", "doing", 0)).toEqual({
      todo: ["a", "c"],
      doing: ["b", "d"],
      done: [],
    });
  });

  test("keeps the order inside the same column", () => {
    expect(moveAcross(board, "b", "todo", 0)).toBe(board);
  });
});

describe("dropMove", () => {
  test("reorders inside a column onto the card under the pointer", () => {
    const drop = dropMove({
      items: board,
      start: board,
      id: "a",
      overId: "c",
      collapsed: open,
    });
    expect(drop?.items.todo).toEqual(["b", "c", "a"]);
    expect(drop?.move).toEqual({
      id: "a",
      stateId: "todo",
      beforeId: "c",
      afterId: null,
    });
  });

  test("saves a card already placed in another column", () => {
    const items = moveAcross(board, "b", "doing", 1);
    expect(
      dropMove({ items, start: board, id: "b", overId: "b", collapsed: open })
        ?.move,
    ).toEqual({ id: "b", stateId: "doing", beforeId: "d", afterId: null });
  });

  test("drops into an empty column", () => {
    expect(
      dropMove({
        items: board,
        start: board,
        id: "d",
        overId: "done",
        collapsed: open,
      })?.move,
    ).toEqual({ id: "d", stateId: "done", beforeId: null, afterId: null });
  });

  test("puts a card on top of a collapsed column", () => {
    const drop = dropMove({
      items: board,
      start: board,
      id: "d",
      overId: "todo",
      collapsed: (id) => id === "todo",
    });
    expect(drop?.items).toEqual({
      todo: ["d", "a", "b", "c"],
      doing: [],
      done: [],
    });
    expect(drop?.move.afterId).toBe("a");
  });

  test("returns null when the card lands where it started", () => {
    expect(
      dropMove({
        items: board,
        start: board,
        id: "b",
        overId: "b",
        collapsed: open,
      }),
    ).toBeNull();
  });
});

describe("keyMove", () => {
  const columns = ["todo", "doing", "done"];

  test("moves up and down inside the column", () => {
    expect(keyMove(board, columns, "b", "ArrowDown")).toEqual({
      id: "b",
      stateId: "todo",
      beforeId: "c",
      afterId: null,
    });
    expect(keyMove(board, columns, "b", "ArrowUp")).toEqual({
      id: "b",
      stateId: "todo",
      beforeId: null,
      afterId: "a",
    });
  });

  test("stops at the column edges", () => {
    expect(keyMove(board, columns, "a", "ArrowUp")).toBeNull();
    expect(keyMove(board, columns, "c", "ArrowDown")).toBeNull();
    expect(keyMove(board, columns, "a", "ArrowLeft")).toBeNull();
  });

  test("moves to the next column at the same height", () => {
    expect(keyMove(board, columns, "c", "ArrowRight")).toEqual({
      id: "c",
      stateId: "doing",
      beforeId: "d",
      afterId: null,
    });
    expect(keyMove(board, columns, "d", "ArrowLeft")).toEqual({
      id: "d",
      stateId: "todo",
      beforeId: null,
      afterId: "a",
    });
  });

  test("skips columns that are not open", () => {
    expect(keyMove(board, ["doing", "done"], "a", "ArrowRight")).toBeNull();
  });
});
