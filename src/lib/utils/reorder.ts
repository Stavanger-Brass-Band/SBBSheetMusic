// Ordering helpers for the drag-and-drop lists. Both are pure — callers assign
// the result back to state so Svelte sees a new array reference.

/**
 * Move the item at `from` to `to`, where `to` is the index it should end up at
 * once the item has been lifted out of the list (`splice` semantics).
 */
export function moveItem<T>(items: T[], from: number, to: number): T[] {
  const next = [...items];
  const [moved] = next.splice(from, 1);
  next.splice(to, 0, moved);
  return next;
}

/** True when both lists hold the same items in the same positions. */
export function isSameOrder(
  a: { id?: string }[],
  b: { id?: string }[],
): boolean {
  return (
    a.length === b.length && a.every((item, index) => item.id === b[index].id)
  );
}

/**
 * Where the item at `index` ends up after `moveItem(items, from, to)` — the
 * moved item itself, or a neighbour that shifted to make room. What keeps a
 * selection on the same item through a move.
 */
export function indexAfterMove(
  index: number,
  from: number,
  to: number,
): number {
  if (index === from) return to;
  if (from < index && index <= to) return index - 1;
  if (to <= index && index < from) return index + 1;
  return index;
}

/** A laid-out tile's box, as `getBoundingClientRect` gives it. */
export interface TileBox {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

/**
 * Where a tile dragged in a wrapping grid would be dropped, given the
 * pointer: before the tile at `index` (`boxes.length` for after the last).
 * The marker is drawn at `edge` of the tile at `anchor` — on the row the
 * pointer is on, so the end of a row shows there rather than at the start of
 * the next, which is the same place in the list.
 */
export interface DropSpot {
  index: number;
  anchor: number;
  edge: "left" | "right";
}

/**
 * The drop spot for a pointer at (`x`, `y`) among tiles laid out in rows:
 * the row it is on — or the nearest, between and beyond them — and on that
 * row, before the first tile whose middle is right of the pointer.
 */
export function dropSpot(
  boxes: readonly TileBox[],
  x: number,
  y: number,
): DropSpot | null {
  if (!boxes.length) return null;
  const distance = (box: TileBox) =>
    y < box.top ? box.top - y : y > box.bottom ? y - box.bottom : 0;
  const nearest = boxes.reduce((best, box) =>
    distance(box) < distance(best) ? box : best,
  );
  const row = boxes
    .map((box, index) => ({ box, index }))
    .filter(({ box }) => box.top === nearest.top);

  const before = row.find(({ box }) => x < (box.left + box.right) / 2);
  if (before)
    return { index: before.index, anchor: before.index, edge: "left" };
  const last = row[row.length - 1];
  return { index: last.index + 1, anchor: last.index, edge: "right" };
}
