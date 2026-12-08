export interface ExtractedStudioPalette {
  background: string;
  surface: string;
  accent: string;
  textColor: string;
  secondaryTextColor: string;
  borderColor: string;
}

function rgbToHex(r: number, g: number, b: number): string {
  return `#${[r, g, b]
    .map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, "0"))
    .join("")}`;
}

/**
 * Extracts a clean, high-contrast studio palette (deep surface + vibrant accent)
 * from an event's uploaded hero/poster image using an offscreen Canvas.
 */
export async function extractPaletteFromImageUrl(
  imageUrl: string
): Promise<ExtractedStudioPalette | null> {
  if (typeof window === "undefined" || !imageUrl?.trim()) return null;

  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = "anonymous";

    img.onload = () => {
      try {
        const canvas = document.createElement("canvas");
        const size = 48;
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          resolve(null);
          return;
        }
        ctx.drawImage(img, 0, 0, size, size);
        const { data } = ctx.getImageData(0, 0, size, size);

        let sumR = 0;
        let sumG = 0;
        let sumB = 0;
        let count = 0;

        let bestAccent: [number, number, number] = [226, 184, 87];
        let bestSatScore = 0;

        for (let i = 0; i < data.length; i += 4) {
          const a = data[i + 3];
          if (a < 180) continue;
          const r = data[i];
          const g = data[i + 1];
          const b = data[i + 2];

          sumR += r;
          sumG += g;
          sumB += b;
          count++;

          const max = Math.max(r, g, b);
          const min = Math.min(r, g, b);
          const l = (max + min) / 2 / 255;
          const sat = max === min ? 0 : (max - min) / (255 - Math.abs(max + min - 255));
          // Favor vivid mid-to-bright accents that pop cleanly on dark studio surfaces
          const score = sat * (1 - Math.abs(l - 0.58));
          if (score > bestSatScore && l > 0.25 && l < 0.85) {
            bestSatScore = score;
            bestAccent = [r, g, b];
          }
        }

        if (count === 0) {
          resolve(null);
          return;
        }

        const avgR = sumR / count;
        const avgG = sumG / count;
        const avgB = sumB / count;
        const avgLum = (0.2126 * avgR + 0.7152 * avgG + 0.0722 * avgB) / 255;

        // If poster is predominantly light/editorial, create a crisp light editorial palette;
        // otherwise create a rich deep matte studio palette tinted by the poster.
        if (avgLum > 0.65) {
          const bgR = Math.round(248 + (avgR - 248) * 0.12);
          const bgG = Math.round(248 + (avgG - 248) * 0.12);
          const bgB = Math.round(249 + (avgB - 249) * 0.12);
          resolve({
            background: rgbToHex(bgR, bgG, bgB),
            surface: "#FFFFFF",
            accent: bestSatScore > 0.12 ? rgbToHex(...bestAccent) : "#111315",
            textColor: "#111315",
            secondaryTextColor: "#5A606B",
            borderColor: "#E2E5EA",
          });
        } else {
          const bgR = Math.round(14 + avgR * 0.12);
          const bgG = Math.round(16 + avgG * 0.12);
          const bgB = Math.round(20 + avgB * 0.12);
          resolve({
            background: rgbToHex(bgR, bgG, bgB),
            surface: rgbToHex(bgR + 8, bgG + 9, bgB + 11),
            accent: bestSatScore > 0.12 ? rgbToHex(...bestAccent) : "#E2B857",
            textColor: "#F5F7FA",
            secondaryTextColor: "#9CA3AF",
            borderColor: rgbToHex(bgR + 28, bgG + 30, bgB + 36),
          });
        }
      } catch {
        resolve(null);
      }
    };

    img.onerror = () => resolve(null);
    img.src = imageUrl;
  });
}
