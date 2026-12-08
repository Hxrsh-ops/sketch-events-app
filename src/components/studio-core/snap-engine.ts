export interface RectBox {
  id: string;
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface SnapGuide {
  orientation: "v" | "h";
  position: number;
  start: number;
  end: number;
  kind: "center" | "edge" | "margin" | "element";
}

export interface SnapResult {
  x: number;
  y: number;
  guides: SnapGuide[];
}

export type AlignmentAction =
  | "left"
  | "center-h"
  | "right"
  | "top"
  | "center-v"
  | "bottom";

const DEFAULT_THRESHOLD = 6;

/**
 * Computes magnetic snapping for a dragged element against canvas edges,
 * canvas centers, safe margins, optional QR/stub boundary, and sibling elements.
 */
export function computeSmartSnaps(params: {
  active: RectBox;
  siblings: RectBox[];
  canvasWidth: number;
  canvasHeight: number;
  safeMargin?: number;
  contentMaxX?: number;
  threshold?: number;
}): SnapResult {
  const {
    active,
    siblings,
    canvasWidth,
    canvasHeight,
    safeMargin = 28,
    contentMaxX = canvasWidth,
    threshold = DEFAULT_THRESHOLD,
  } = params;

  const activeW = Math.max(1, active.width);
  const activeH = Math.max(1, active.height);
  const activeLeft = active.x;
  const activeCenterX = active.x + activeW / 2;
  const activeRight = active.x + activeW;
  const activeTop = active.y;
  const activeCenterY = active.y + activeH / 2;
  const activeBottom = active.y + activeH;

  // Vertical target lines (X-axis)
  const vTargets: Array<{ pos: number; kind: SnapGuide["kind"]; start: number; end: number }> = [
    { pos: contentMaxX / 2, kind: "center", start: 0, end: canvasHeight },
    { pos: canvasWidth / 2, kind: "center", start: 0, end: canvasHeight },
    { pos: safeMargin, kind: "margin", start: safeMargin, end: canvasHeight - safeMargin },
    { pos: contentMaxX - safeMargin, kind: "margin", start: safeMargin, end: canvasHeight - safeMargin },
    { pos: 0, kind: "edge", start: 0, end: canvasHeight },
    { pos: contentMaxX, kind: "edge", start: 0, end: canvasHeight },
  ];

  // Horizontal target lines (Y-axis)
  const hTargets: Array<{ pos: number; kind: SnapGuide["kind"]; start: number; end: number }> = [
    { pos: canvasHeight / 2, kind: "center", start: 0, end: contentMaxX },
    { pos: safeMargin, kind: "margin", start: safeMargin, end: contentMaxX - safeMargin },
    { pos: canvasHeight - safeMargin, kind: "margin", start: safeMargin, end: contentMaxX - safeMargin },
    { pos: 0, kind: "edge", start: 0, end: contentMaxX },
    { pos: canvasHeight, kind: "edge", start: 0, end: contentMaxX },
  ];

  for (const sib of siblings) {
    if (sib.id === active.id) continue;
    const sTop = Math.min(activeTop, sib.y);
    const sBot = Math.max(activeBottom, sib.y + sib.height);
    const sLeft = Math.min(activeLeft, sib.x);
    const sRight = Math.max(activeRight, sib.x + sib.width);

    vTargets.push(
      { pos: sib.x, kind: "element", start: sTop, end: sBot },
      { pos: sib.x + sib.width / 2, kind: "element", start: sTop, end: sBot },
      { pos: sib.x + sib.width, kind: "element", start: sTop, end: sBot }
    );
    hTargets.push(
      { pos: sib.y, kind: "element", start: sLeft, end: sRight },
      { pos: sib.y + sib.height / 2, kind: "element", start: sLeft, end: sRight },
      { pos: sib.y + sib.height, kind: "element", start: sLeft, end: sRight }
    );
  }

  let bestDx = threshold + 1;
  let snappedX = active.x;
  let vGuide: SnapGuide | null = null;

  const xAnchors: Array<{ val: number; offset: number }> = [
    { val: activeCenterX, offset: -activeW / 2 },
    { val: activeLeft, offset: 0 },
    { val: activeRight, offset: -activeW },
  ];

  for (const target of vTargets) {
    for (const anchor of xAnchors) {
      const dist = Math.abs(anchor.val - target.pos);
      if (dist < bestDx) {
        bestDx = dist;
        snappedX = Math.round(target.pos + anchor.offset);
        vGuide = {
          orientation: "v",
          position: target.pos,
          start: target.start,
          end: target.end,
          kind: target.kind,
        };
      }
    }
  }

  let bestDy = threshold + 1;
  let snappedY = active.y;
  let hGuide: SnapGuide | null = null;

  const yAnchors: Array<{ val: number; offset: number }> = [
    { val: activeCenterY, offset: -activeH / 2 },
    { val: activeTop, offset: 0 },
    { val: activeBottom, offset: -activeH },
  ];

  for (const target of hTargets) {
    for (const anchor of yAnchors) {
      const dist = Math.abs(anchor.val - target.pos);
      if (dist < bestDy) {
        bestDy = dist;
        snappedY = Math.round(target.pos + anchor.offset);
        hGuide = {
          orientation: "h",
          position: target.pos,
          start: target.start,
          end: target.end,
          kind: target.kind,
        };
      }
    }
  }

  const guides: SnapGuide[] = [];
  if (vGuide && bestDx <= threshold) guides.push(vGuide);
  if (hGuide && bestDy <= threshold) guides.push(hGuide);

  return { x: snappedX, y: snappedY, guides };
}

/**
 * Aligns an element relative to the usable canvas bounds (respecting safe margin & optional stub boundary).
 */
export function alignElementToCanvas(params: {
  x: number;
  y: number;
  width: number;
  height: number;
  action: AlignmentAction;
  canvasWidth: number;
  canvasHeight: number;
  safeMargin?: number;
  contentMaxX?: number;
}): { x: number; y: number } {
  const {
    x,
    y,
    width,
    height,
    action,
    canvasWidth,
    canvasHeight,
    safeMargin = 28,
    contentMaxX = canvasWidth,
  } = params;

  switch (action) {
    case "left":
      return { x: safeMargin, y };
    case "center-h":
      return { x: Math.round((contentMaxX - width) / 2), y };
    case "right":
      return { x: Math.max(safeMargin, Math.round(contentMaxX - safeMargin - width)), y };
    case "top":
      return { x, y: safeMargin };
    case "center-v":
      return { x, y: Math.round((canvasHeight - height) / 2) };
    case "bottom":
      return { x, y: Math.max(safeMargin, Math.round(canvasHeight - safeMargin - height)) };
    default:
      return { x, y };
  }
}
