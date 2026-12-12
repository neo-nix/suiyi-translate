export interface SelectionAnchor {
  left: number;
  top: number;
  right: number;
  bottom: number;
}
export interface Point {
  x: number;
  y: number;
}
export function selectionAnchor(
  selection: Selection | null = document.getSelection(),
  point?: Point,
): SelectionAnchor | undefined {
  if (!selection || selection.isCollapsed || !selection.rangeCount) return;
  const range = selection.getRangeAt(0);
  const rects = Array.from(range.getClientRects?.() ?? []).filter(
    (r) => r.width || r.height,
  );
  let rect = rects.at(-1) ?? range.getBoundingClientRect();
  if (point && rects.length) {
    rect = rects.reduce((a, b) =>
      distance(b, point) < distance(a, point) ? b : a,
    );
  }
  if (!rect || !Number.isFinite(rect.left) || !(rect.width || rect.height))
    return;
  return {
    left: rect.left,
    top: rect.top,
    right: rect.right,
    bottom: rect.bottom,
  };
}
function distance(rect: SelectionAnchor, point: Point) {
  return Math.hypot(
    Math.max(rect.left - point.x, 0, point.x - rect.right),
    Math.max(rect.top - point.y, 0, point.y - rect.bottom),
  );
}
export function popupPosition(
  anchor: SelectionAnchor,
  size: { width: number; height: number },
  viewport: { width: number; height: number },
) {
  const margin = 12,
    gap = 10;
  const below = Math.max(0, viewport.height - margin - anchor.bottom - gap);
  const above = Math.max(0, anchor.top - margin - gap);
  const side =
    below >= Math.min(280, viewport.height * 0.45) || below >= above
      ? "below"
      : "above";
  const available = side === "below" ? below : above;
  const maxHeight = Math.min(
    viewport.height - margin * 2,
    Math.max(160, available),
  );
  const height = Math.min(size.height, maxHeight);
  const x = Math.max(
    margin,
    Math.min(anchor.left, viewport.width - size.width - margin),
  );
  const y = Math.max(
    margin,
    Math.min(
      side === "below" ? anchor.bottom + gap : anchor.top - gap - height,
      viewport.height - height - margin,
    ),
  );
  return { x, y, maxHeight, side };
}
