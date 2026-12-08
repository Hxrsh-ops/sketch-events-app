import { describe, it, expect } from "vitest";
import { computeSmartSnaps, alignElementToCanvas } from "@/components/studio-core/snap-engine";
import { evaluateContrast, blendHexColors } from "@/components/studio-core/contrast-guard";
import {
  TICKET_STUDIO_PRESETS,
  CERTIFICATE_STUDIO_PRESETS,
} from "@/components/studio-core/studio-presets";

describe("Studio v2 Core Engine", () => {
  it("snaps element magnetically to canvas center and emits center guide", () => {
    const res = computeSmartSnaps({
      active: { id: "a", x: 197, y: 90, width: 160, height: 40 },
      siblings: [],
      canvasWidth: 800,
      canvasHeight: 380,
      contentMaxX: 560, // center = 280 -> active center = 277 (within 6px)
      threshold: 6,
    });
    expect(res.x).toBe(200);
    expect(res.guides.some((g) => g.orientation === "v" && g.kind === "center")).toBe(true);
  });

  it("snaps element to sibling left edge and emits element guide", () => {
    const res = computeSmartSnaps({
      active: { id: "a", x: 103, y: 120, width: 120, height: 30 },
      siblings: [{ id: "b", x: 100, y: 40, width: 200, height: 30 }],
      canvasWidth: 800,
      canvasHeight: 380,
      threshold: 6,
    });
    expect(res.x).toBe(100);
    expect(res.guides.some((g) => g.orientation === "v" && g.kind === "element")).toBe(true);
  });

  it("aligns element cleanly to canvas center-h, right, and bottom respecting safe margin", () => {
    const center = alignElementToCanvas({
      x: 10,
      y: 20,
      width: 200,
      height: 40,
      action: "center-h",
      canvasWidth: 800,
      canvasHeight: 380,
      contentMaxX: 560,
    });
    expect(center.x).toBe(180);

    const right = alignElementToCanvas({
      x: 10,
      y: 20,
      width: 200,
      height: 40,
      action: "right",
      canvasWidth: 800,
      canvasHeight: 380,
      safeMargin: 28,
      contentMaxX: 560,
    });
    expect(right.x).toBe(332);
  });

  it("flags low WCAG contrast and recommends high-contrast auto-fix color", () => {
    const low = evaluateContrast("#777777", "#666666");
    expect(low.level).toBe("LOW");
    expect(low.ratio).toBeLessThan(4.5);

    const high = evaluateContrast("#111315", "#FFFFFF");
    expect(high.level).toBe("AAA");
    expect(high.ratio).toBeGreaterThan(15);

    const blended = blendHexColors("#FFFFFF", "#000000", 0.5);
    expect(blended).toBe("#808080");
  });

  it("ships 6 curated presets for both Ticket Studio and Certificate Studio", () => {
    expect(TICKET_STUDIO_PRESETS.length).toBe(6);
    expect(CERTIFICATE_STUDIO_PRESETS.length).toBe(6);
  });
});
