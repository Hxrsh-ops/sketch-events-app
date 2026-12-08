export interface ContrastReport {
  ratio: number;
  level: "AAA" | "AA" | "LOW";
  suggestedColor: "#111315" | "#FFFFFF";
}

function parseHexToRgb(hex: string): [number, number, number] | null {
  const clean = (hex || "").trim().replace(/^#/, "");
  if (clean.length === 3) {
    const r = parseInt(clean[0] + clean[0], 16);
    const g = parseInt(clean[1] + clean[1], 16);
    const b = parseInt(clean[2] + clean[2], 16);
    return Number.isNaN(r) || Number.isNaN(g) || Number.isNaN(b) ? null : [r, g, b];
  }
  if (clean.length === 6) {
    const r = parseInt(clean.slice(0, 2), 16);
    const g = parseInt(clean.slice(2, 4), 16);
    const b = parseInt(clean.slice(4, 6), 16);
    return Number.isNaN(r) || Number.isNaN(g) || Number.isNaN(b) ? null : [r, g, b];
  }
  return null;
}

function relativeLuminance([r, g, b]: [number, number, number]): number {
  const toLinear = (c: number) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  };
  return 0.2126 * toLinear(r) + 0.7152 * toLinear(g) + 0.0722 * toLinear(b);
}

/**
 * Alpha-composites an overlay hex color on top of a base hex color.
 */
export function blendHexColors(baseHex: string, overlayHex: string, overlayAlpha: number): string {
  const base = parseHexToRgb(baseHex) || [17, 19, 21];
  const over = parseHexToRgb(overlayHex) || [0, 0, 0];
  const a = Math.max(0, Math.min(1, overlayAlpha));
  const r = Math.round(over[0] * a + base[0] * (1 - a));
  const g = Math.round(over[1] * a + base[1] * (1 - a));
  const b = Math.round(over[2] * a + base[2] * (1 - a));
  return `#${[r, g, b].map((v) => v.toString(16).padStart(2, "0")).join("")}`;
}

/**
 * Evaluates WCAG 2.1 contrast ratio between a text color and its effective surface background.
 */
export function evaluateContrast(fgHex: string, bgHex: string): ContrastReport {
  const fg = parseHexToRgb(fgHex) || [255, 255, 255];
  const bg = parseHexToRgb(bgHex) || [17, 19, 21];

  const l1 = relativeLuminance(fg);
  const l2 = relativeLuminance(bg);
  const lighter = Math.max(l1, l2);
  const darker = Math.min(l1, l2);
  const ratio = Number(((lighter + 0.05) / (darker + 0.05)).toFixed(2));

  // Compare pure dark ink vs pure white against bg to recommend the highest-contrast fix
  const whiteRatio = (1.0 + 0.05) / (l2 + 0.05);
  const darkLum = relativeLuminance([17, 19, 21]);
  const darkRatio = (Math.max(l2, darkLum) + 0.05) / (Math.min(l2, darkLum) + 0.05);
  const suggestedColor = whiteRatio >= darkRatio ? "#FFFFFF" : "#111315";

  const level: ContrastReport["level"] =
    ratio >= 7 ? "AAA" : ratio >= 4.5 ? "AA" : "LOW";

  return { ratio, level, suggestedColor };
}
