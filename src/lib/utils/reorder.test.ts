import { describe, expect, it } from "vitest";
import { dropSpot, indexAfterMove, moveItem, type TileBox } from "./reorder";

describe("moveItem", () => {
  it("moves an item forward and backward", () => {
    expect(moveItem(["a", "b", "c", "d"], 0, 2)).toEqual(["b", "c", "a", "d"]);
    expect(moveItem(["a", "b", "c", "d"], 3, 1)).toEqual(["a", "d", "b", "c"]);
  });
});

describe("indexAfterMove", () => {
  it("follows the moved item", () => {
    expect(indexAfterMove(0, 0, 2)).toBe(2);
  });

  it("follows the neighbours that shift to make room", () => {
    // a b c d → b c a d: b and c step back one.
    expect(indexAfterMove(1, 0, 2)).toBe(0);
    expect(indexAfterMove(2, 0, 2)).toBe(1);
    expect(indexAfterMove(3, 0, 2)).toBe(3);
    // a b c d → a d b c: b and c step forward one.
    expect(indexAfterMove(1, 3, 1)).toBe(2);
    expect(indexAfterMove(0, 3, 1)).toBe(0);
  });

  it("agrees with moveItem for every item", () => {
    const items = ["a", "b", "c", "d", "e"];
    for (let from = 0; from < items.length; from++) {
      for (let to = 0; to < items.length; to++) {
        const moved = moveItem(items, from, to);
        items.forEach((item, index) => {
          expect(moved[indexAfterMove(index, from, to)]).toBe(item);
        });
      }
    }
  });
});

describe("dropSpot", () => {
  // Two rows: three tiles 50 wide on top, two below.
  const box = (left: number, top: number): TileBox => ({
    left,
    top,
    right: left + 50,
    bottom: top + 90,
  });
  const boxes = [box(0, 0), box(56, 0), box(112, 0), box(0, 100), box(56, 100)];

  it("drops before the tile whose middle is right of the pointer", () => {
    expect(dropSpot(boxes, 10, 40)).toEqual({
      index: 0,
      anchor: 0,
      edge: "left",
    });
    expect(dropSpot(boxes, 40, 40)).toEqual({
      index: 1,
      anchor: 1,
      edge: "left",
    });
    expect(dropSpot(boxes, 70, 140)).toEqual({
      index: 4,
      anchor: 4,
      edge: "left",
    });
  });

  it("shows the end of a row at that row, not at the start of the next", () => {
    expect(dropSpot(boxes, 400, 40)).toEqual({
      index: 3,
      anchor: 2,
      edge: "right",
    });
  });

  it("drops after the last tile past the end of the last row", () => {
    expect(dropSpot(boxes, 400, 140)).toEqual({
      index: 5,
      anchor: 4,
      edge: "right",
    });
  });

  it("takes the nearest row between and beyond the rows", () => {
    expect(dropSpot(boxes, 10, 94)?.anchor).toBe(0);
    expect(dropSpot(boxes, 10, 500)?.anchor).toBe(3);
  });

  it("has nowhere to drop among no tiles", () => {
    expect(dropSpot([], 0, 0)).toBeNull();
  });
});
