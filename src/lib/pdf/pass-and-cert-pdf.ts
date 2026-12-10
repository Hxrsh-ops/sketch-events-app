import { PDFDocument, StandardFonts, rgb, RGB } from "pdf-lib";
import QRCode from "qrcode";
import type { TicketDesignData } from "@/lib/validations/ticket-schemas";
import {
  DEFAULT_CERTIFICATE_DESIGN,
  type CertificateDesignData,
} from "@/types/certificate-template";

function hexToPdfRgb(hex: string | undefined, fallback: RGB): RGB {
  if (!hex) return fallback;
  const clean = hex.trim().replace(/^#/, "");
  const full =
    clean.length === 3
      ? clean
          .split("")
          .map((c) => c + c)
          .join("")
      : clean.slice(0, 6);
  if (!/^[0-9a-fA-F]{6}$/.test(full)) return fallback;
  const r = parseInt(full.slice(0, 2), 16) / 255;
  const g = parseInt(full.slice(2, 4), 16) / 255;
  const b = parseInt(full.slice(4, 6), 16) / 255;
  return rgb(r, g, b);
}

function isDarkPdfColor(hex?: string): boolean {
  if (!hex) return false;
  const clean = hex.trim().replace(/^#/, "");
  const full =
    clean.length === 3
      ? clean
          .split("")
          .map((c) => c + c)
          .join("")
      : clean.slice(0, 6);
  if (!/^[0-9a-fA-F]{6}$/.test(full)) return false;
  const r = parseInt(full.slice(0, 2), 16);
  const g = parseInt(full.slice(2, 4), 16);
  const b = parseInt(full.slice(4, 6), 16);
  return (0.299 * r + 0.587 * g + 0.114 * b) / 255 <= 0.55;
}

function sanitizePdfText(input: string, maxLen = 120): string {
  // Standard Helvetica/Courier support WinAnsi (ASCII + basic Latin-1); replace unsupported glyphs safely
  return (input || "")
    .replace(/[\r\n\t]+/g, " ")
    .replace(/•/g, "-")
    .replace(/—/g, "-")
    .replace(/–/g, "-")
    .replace(/[“”]/g, '"')
    .replace(/[‘’]/g, "'")
    .replace(/[^\x20-\x7E\xA0-\xFF]/g, "")
    .trim()
    .slice(0, maxLen);
}

/**
 * Generates a crisp, font-embedded vector Ticket Pass PDF (600x285 pt landscape)
 * using pdf-lib StandardFonts + QR PNG. Never suffers from missing Linux/Lambda system fonts.
 */
export async function generateTicketPassPdf(params: {
  eventTitle: string;
  venue: string;
  startDate?: string;
  attendeeName: string;
  registrationId: string;
  ticketNumber: string;
  qrCredentialId?: string;
  teamName?: string | null;
  badgeText?: string;
  qrPayload: string;
  design?: TicketDesignData;
}): Promise<Buffer> {
  const pdf = await PDFDocument.create();
  const page = pdf.addPage([600, 285]);
  const regular = await pdf.embedFont(StandardFonts.Helvetica);
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  const mono = await pdf.embedFont(StandardFonts.CourierBold);

  const design = params.design;
  const white = rgb(1, 1, 1);
  const cardBg = design?.theme?.background
    ? hexToPdfRgb(design.theme.background, white)
    : white;
  const darkBg = isDarkPdfColor(design?.theme?.background);
  const ink = design?.theme?.textColor
    ? hexToPdfRgb(design.theme.textColor, darkBg ? white : rgb(0.07, 0.08, 0.09))
    : darkBg
      ? white
      : rgb(0.07, 0.08, 0.09);
  const muted = design?.theme?.secondaryTextColor
    ? hexToPdfRgb(design.theme.secondaryTextColor, rgb(0.38, 0.41, 0.46))
    : rgb(0.38, 0.41, 0.46);
  const border = design?.theme?.borderColor
    ? hexToPdfRgb(design.theme.borderColor, rgb(0.86, 0.88, 0.90))
    : rgb(0.86, 0.88, 0.90);
  const accent = design?.theme?.accent
    ? hexToPdfRgb(design.theme.accent, ink)
    : ink;
  const surface = design?.theme?.surface
    ? hexToPdfRgb(design.theme.surface, rgb(0.97, 0.975, 0.98))
    : rgb(0.97, 0.975, 0.98);
  const stubInk = isDarkPdfColor(design?.theme?.surface) ? white : rgb(0.07, 0.08, 0.09);
  const stubMuted = isDarkPdfColor(design?.theme?.surface) ? rgb(0.75, 0.78, 0.82) : rgb(0.38, 0.41, 0.46);

  // Outer card background & border
  page.drawRectangle({ x: 0, y: 0, width: 600, height: 285, color: cardBg });
  page.drawRectangle({
    x: 10,
    y: 10,
    width: 580,
    height: 265,
    borderColor: border,
    borderWidth: 1.5,
    color: cardBg,
  });
  // Top accent bar
  page.drawRectangle({ x: 10, y: 270, width: 580, height: 5, color: accent });

  // Right QR Stub Panel
  const stubX = 415;
  page.drawRectangle({
    x: stubX,
    y: 11,
    width: 174,
    height: 259,
    color: surface,
  });

  // Dashed perforation line
  for (let y = 20; y < 268; y += 10) {
    page.drawLine({
      start: { x: stubX, y },
      end: { x: stubX, y: Math.min(268, y + 5) },
      thickness: 1,
      color: border,
    });
  }

  // Left Content Area
  const leftX = 32;
  const badge = sanitizePdfText(params.badgeText || "OFFICIAL ADMISSION PASS", 36).toUpperCase();
  page.drawText(`SKETCHHUB  |  ${badge}`, {
    x: leftX,
    y: 242,
    size: 8.5,
    font: bold,
    color: muted,
  });

  // Event Title (wrap up to 2 lines cleanly)
  const rawTitle = sanitizePdfText(params.eventTitle || "SketchHUB Event", 72);
  const maxTitleWidth = stubX - leftX - 24;
  const titleWords = rawTitle.split(" ");
  const titleLines: string[] = [];
  let currentLine = "";
  for (const w of titleWords) {
    const candidate = currentLine ? `${currentLine} ${w}` : w;
    if (bold.widthOfTextAtSize(candidate, 19) <= maxTitleWidth || !currentLine) {
      currentLine = candidate;
    } else {
      titleLines.push(currentLine);
      currentLine = w;
      if (titleLines.length === 1) break;
    }
  }
  if (currentLine && titleLines.length < 2) titleLines.push(currentLine);

  let titleY = 212;
  for (const line of titleLines) {
    page.drawText(line, { x: leftX, y: titleY, size: 19, font: bold, color: ink });
    titleY -= 24;
  }

  // Date (IST) & Venue
  let dateLabel = "Scheduled Event";
  if (params.startDate) {
    const parsed = new Date(params.startDate);
    if (!Number.isNaN(parsed.getTime())) {
      dateLabel =
        parsed.toLocaleString("en-IN", {
          weekday: "short",
          day: "numeric",
          month: "short",
          year: "numeric",
          hour: "numeric",
          minute: "2-digit",
          hour12: true,
          timeZone: "Asia/Kolkata",
        }) + " IST";
    }
  }

  const metaY = titleLines.length > 1 ? 152 : 172;
  page.drawText("DATE & TIME", { x: leftX, y: metaY, size: 7.5, font: bold, color: muted });
  page.drawText(sanitizePdfText(dateLabel, 55), {
    x: leftX,
    y: metaY - 13,
    size: 10.5,
    font: regular,
    color: ink,
  });

  page.drawText("VENUE", { x: leftX, y: metaY - 36, size: 7.5, font: bold, color: muted });
  page.drawText(sanitizePdfText(params.venue || "Campus Venue", 58), {
    x: leftX,
    y: metaY - 49,
    size: 10.5,
    font: regular,
    color: ink,
  });

  // Divider above Attendee Footer
  page.drawLine({
    start: { x: leftX, y: 84 },
    end: { x: stubX - 24, y: 84 },
    thickness: 0.75,
    color: border,
  });

  // Attendee & Pass Type
  page.drawText("PASS HOLDER", { x: leftX, y: 66, size: 7.5, font: bold, color: muted });
  page.drawText(sanitizePdfText(params.attendeeName, 36), {
    x: leftX,
    y: 50,
    size: 13,
    font: bold,
    color: ink,
  });

  const passTypeText = params.teamName
    ? `TEAM: ${sanitizePdfText(params.teamName, 26)}`
    : "INDIVIDUAL ENTRY";
  page.drawText(passTypeText, {
    x: leftX,
    y: 32,
    size: 8.5,
    font: bold,
    color: muted,
  });

  // Right Stub: QR Code + Registration & Credential IDs
  const stubCenterX = stubX + 87;
  const scanLabel = "SCAN AT ENTRY";
  const scanW = bold.widthOfTextAtSize(scanLabel, 8);
  page.drawText(scanLabel, {
    x: stubCenterX - scanW / 2,
    y: 244,
    size: 8,
    font: bold,
    color: muted,
  });

  try {
    const qrBuffer = await QRCode.toBuffer(params.qrPayload, {
      type: "png",
      width: 260,
      margin: 1,
      errorCorrectionLevel: "M",
      color: { dark: "#111315", light: "#FFFFFF" },
    });
    const qrImage = await pdf.embedPng(qrBuffer);
    const qrSize = 132;
    page.drawRectangle({
      x: stubCenterX - qrSize / 2 - 6,
      y: 94,
      width: qrSize + 12,
      height: qrSize + 12,
      color: white,
      borderColor: border,
      borderWidth: 1,
    });
    page.drawImage(qrImage, {
      x: stubCenterX - qrSize / 2,
      y: 100,
      width: qrSize,
      height: qrSize,
    });
  } catch {
    // Non-fatal fallback
  }

  const regText = sanitizePdfText(params.registrationId || params.ticketNumber, 28);
  const regW = mono.widthOfTextAtSize(regText, 8.5);
  page.drawText(regText, {
    x: stubCenterX - regW / 2,
    y: 66,
    size: 8.5,
    font: mono,
    color: stubInk,
  });

  if (params.qrCredentialId) {
    const credText = sanitizePdfText(params.qrCredentialId, 28);
    const credW = mono.widthOfTextAtSize(credText, 7);
    page.drawText(credText, {
      x: stubCenterX - credW / 2,
      y: 50,
      size: 7,
      font: mono,
      color: stubMuted,
    });
  }

  const footerNote = "SketchHUB Verified Pass";
  const footerW = regular.widthOfTextAtSize(footerNote, 7.5);
  page.drawText(footerNote, {
    x: stubCenterX - footerW / 2,
    y: 26,
    size: 7.5,
    font: regular,
    color: stubMuted,
  });

  const bytes = await pdf.save();
  return Buffer.from(bytes);
}

async function embedDesignBackgroundImage(
  pdf: PDFDocument,
  url: string
): Promise<Awaited<ReturnType<PDFDocument["embedPng"]>> | null> {
  try {
    let bytes: Uint8Array | null = null;
    let isJpg = false;
    let isPng = false;

    if (url.startsWith("data:image/")) {
      const match = url.match(/^data:image\/(png|jpeg|jpg);base64,(.+)$/i);
      if (!match) return null;
      isPng = match[1].toLowerCase() === "png";
      isJpg = !isPng;
      bytes = Uint8Array.from(Buffer.from(match[2], "base64"));
    } else if (url.startsWith("/") && !url.startsWith("//")) {
      const [{ readFile }, pathMod] = await Promise.all([
        import("fs/promises"),
        import("path"),
      ]);
      const publicRoot = pathMod.resolve(process.cwd(), "public");
      const targetPath = pathMod.resolve(publicRoot, url.replace(/^\/+/, ""));
      if (!targetPath.startsWith(publicRoot + pathMod.sep)) return null;
      const buf = new Uint8Array(await readFile(targetPath));
      if (buf[0] === 0x89 && buf[1] === 0x50) {
        isPng = true;
      } else if (buf[0] === 0xff && buf[1] === 0xd8) {
        isJpg = true;
      } else {
        return null;
      }
      bytes = buf;
    } else if (/^https?:\/\//i.test(url)) {
      const res = await fetch(url, { signal: AbortSignal.timeout(4000) });
      if (!res.ok) return null;
      const contentType = (res.headers.get("content-type") || "").toLowerCase();
      const buf = new Uint8Array(await res.arrayBuffer());
      if (contentType.includes("png") || (buf[0] === 0x89 && buf[1] === 0x50)) {
        isPng = true;
      } else if (contentType.includes("jpeg") || contentType.includes("jpg") || (buf[0] === 0xff && buf[1] === 0xd8)) {
        isJpg = true;
      } else {
        return null;
      }
      bytes = buf;
    }

    if (!bytes) return null;
    if (isPng) return await pdf.embedPng(bytes);
    if (isJpg) return await pdf.embedJpg(bytes);
    return null;
  } catch {
    return null;
  }
}

/**
 * Generates an official vector Certificate PDF matching the Certificate Studio design
 * and canvas orientation (A4 Landscape 842x595 pt or Portrait 595x842 pt, filling the full page
 * with zero unused sidebars), with embedded StandardFonts and verification QR code.
 */
export async function generateCertificatePdf(params: {
  recipientName: string;
  eventTitle: string;
  certificateNumber: string;
  issuedAt: string;
  verifyUrl: string;
  awardHeading?: string;
  certificateType?: "participation" | "winner" | "merit";
  awardTitle?: string | null;
  design?: CertificateDesignData;
}): Promise<Buffer> {
  const isWinner =
    params.certificateType === "winner" ||
    params.certificateType === "merit" ||
    Boolean(params.awardTitle);

  const baseDesign: CertificateDesignData = params.design
    ? params.design
    : {
        ...DEFAULT_CERTIFICATE_DESIGN,
        theme: isWinner
          ? {
              ...DEFAULT_CERTIFICATE_DESIGN.theme,
              background: "#0B0E13",
              accentColor: "#E5B84B",
              borderColor: "#8A6D29",
            }
          : DEFAULT_CERTIFICATE_DESIGN.theme,
        elements: DEFAULT_CERTIFICATE_DESIGN.elements.map((el) => {
          if (el.id === "cert-headline") {
            return {
              ...el,
              text:
                params.awardHeading ||
                (isWinner ? "CERTIFICATE OF ACHIEVEMENT" : "CERTIFICATE OF PARTICIPATION"),
              color: isWinner ? "#E5B84B" : el.color,
            };
          }
          if (el.id === "cert-for-label" && isWinner) {
            return {
              ...el,
              text: params.awardTitle
                ? `${params.awardTitle.toUpperCase()} - IN RECOGNITION OF OUTSTANDING PERFORMANCE`
                : "IN RECOGNITION OF OUTSTANDING PERFORMANCE AT",
            };
          }
          return el;
        }),
      };

  const canvasW = Math.max(300, baseDesign.canvas?.width || 842);
  const canvasH = Math.max(300, baseDesign.canvas?.height || 595);
  const isLandscape = canvasW >= canvasH;
  const pageW = isLandscape ? 842 : 595;
  const pageH = Math.max(240, Math.round((pageW * canvasH) / canvasW));
  const scaleX = pageW / canvasW;
  const scaleY = pageH / canvasH;
  const scale = Math.min(scaleX, scaleY);

  const pdf = await PDFDocument.create();
  const page = pdf.addPage([pageW, pageH]);

  const sansRegular = await pdf.embedFont(StandardFonts.Helvetica);
  const sansBold = await pdf.embedFont(StandardFonts.HelveticaBold);
  const serifRegular = await pdf.embedFont(StandardFonts.TimesRoman);
  const serifBold = await pdf.embedFont(StandardFonts.TimesRomanBold);
  const monoRegular = await pdf.embedFont(StandardFonts.Courier);
  const monoBold = await pdf.embedFont(StandardFonts.CourierBold);

  const bgRgb = hexToPdfRgb(baseDesign.theme?.background, rgb(0.05, 0.067, 0.09));
  const accentRgb = hexToPdfRgb(baseDesign.theme?.accentColor, rgb(0.886, 0.722, 0.341));
  const textRgb = hexToPdfRgb(baseDesign.theme?.textColor, rgb(1, 1, 1));
  const borderRgb = hexToPdfRgb(baseDesign.theme?.borderColor, rgb(0.188, 0.212, 0.239));

  // Full-bleed canvas background filling entire PDF page
  page.drawRectangle({ x: 0, y: 0, width: pageW, height: pageH, color: bgRgb });

  // Optional background artwork
  if (baseDesign.backgroundImage?.url) {
    const embeddedImg = await embedDesignBackgroundImage(pdf, baseDesign.backgroundImage.url);
    if (embeddedImg) {
      const imgDims = embeddedImg.scale(1);
      const imgAspect = imgDims.width / Math.max(1, imgDims.height);
      const pageAspect = pageW / pageH;
      let drawW = pageW;
      let drawH = pageH;
      if (baseDesign.backgroundImage.fit === "contain") {
        if (imgAspect > pageAspect) {
          drawW = pageW;
          drawH = pageW / imgAspect;
        } else {
          drawH = pageH;
          drawW = pageH * imgAspect;
        }
      } else {
        if (imgAspect > pageAspect) {
          drawH = pageH;
          drawW = pageH * imgAspect;
        } else {
          drawW = pageW;
          drawH = pageW / imgAspect;
        }
      }
      page.drawImage(embeddedImg, {
        x: (pageW - drawW) / 2,
        y: (pageH - drawH) / 2,
        width: drawW,
        height: drawH,
      });

      const overlayOpacity = baseDesign.backgroundImage.overlayOpacity ?? 0.2;
      if (overlayOpacity > 0) {
        const overlayRgb = hexToPdfRgb(baseDesign.backgroundImage.overlayColor, rgb(0, 0, 0));
        page.drawRectangle({
          x: 0,
          y: 0,
          width: pageW,
          height: pageH,
          color: overlayRgb,
          opacity: Math.max(0, Math.min(0.95, overlayOpacity)),
        });
      }
    }
  }

  // Double certificate border frame within safe margins
  const outerInset = Math.round(20 * scale);
  const innerInset = Math.round(28 * scale);
  page.drawRectangle({
    x: outerInset,
    y: outerInset,
    width: pageW - outerInset * 2,
    height: pageH - outerInset * 2,
    borderColor: accentRgb,
    borderWidth: 2 * scale,
    borderOpacity: 0.8,
  });
  page.drawRectangle({
    x: innerInset,
    y: innerInset,
    width: pageW - innerInset * 2,
    height: pageH - innerInset * 2,
    borderColor: borderRgb,
    borderWidth: 1 * scale,
    borderOpacity: 0.5,
  });

  const issuedDate = new Date(params.issuedAt);
  const displayDate = Number.isNaN(issuedDate.getTime())
    ? params.issuedAt || "November 21, 2026"
    : issuedDate.toLocaleDateString("en-US", {
        month: "long",
        day: "numeric",
        year: "numeric",
      });

  let qrImg: Awaited<ReturnType<PDFDocument["embedPng"]>> | null = null;
  try {
    const qrBuffer = await QRCode.toBuffer(params.verifyUrl, {
      type: "png",
      width: 220,
      margin: 1,
      color: { dark: "#0D1117", light: "#FFFFFF" },
    });
    qrImg = await pdf.embedPng(qrBuffer);
  } catch {
    qrImg = null;
  }

  const pickPdfFont = (family?: string, weight?: string) => {
    const isBold = weight === "bold" || weight === "extrabold" || weight === "semibold";
    if (family === "serif") return isBold ? serifBold : serifRegular;
    if (family === "mono") return isBold ? monoBold : monoRegular;
    return isBold ? sansBold : sansRegular;
  };

  const safeMargin = innerInset + 8;

  for (const el of baseDesign.elements || []) {
    if (el.isVisible === false) continue;

    const elX = Math.max(safeMargin, Math.min(pageW - safeMargin - 20, el.x * scaleX));
    const elW = Math.max(20, Math.min(pageW - elX - safeMargin, el.width * scaleX));
    const elH = Math.max(12, el.height * scaleY);
    const pdfBottomY = Math.max(safeMargin, Math.min(pageH - safeMargin - elH, pageH - (el.y + el.height) * scaleY));

    if (el.type === "mask") {
      const maskRgb = hexToPdfRgb(el.backgroundColor || el.color, rgb(1, 1, 1));
      page.drawRectangle({
        x: el.x * scaleX,
        y: pageH - (el.y + el.height) * scaleY,
        width: el.width * scaleX,
        height: el.height * scaleY,
        color: maskRgb,
        opacity: el.opacity ?? 1,
      });
      continue;
    }

    if (el.type === "qr") {
      const qrBoxSize = Math.min(elW, elH);
      const qrBoxX = Math.max(safeMargin, Math.min(pageW - safeMargin - qrBoxSize, el.x * scaleX));
      const qrBoxY = Math.max(safeMargin, Math.min(pageH - safeMargin - qrBoxSize, pageH - (el.y + el.height) * scaleY));
      page.drawRectangle({
        x: qrBoxX,
        y: qrBoxY,
        width: qrBoxSize,
        height: qrBoxSize,
        color: rgb(1, 1, 1),
        borderColor: borderRgb,
        borderWidth: 0.75,
      });
      if (qrImg) {
        const pad = Math.max(4, Math.round(qrBoxSize * 0.08));
        page.drawImage(qrImg, {
          x: qrBoxX + pad,
          y: qrBoxY + pad,
          width: Math.max(16, qrBoxSize - pad * 2),
          height: Math.max(16, qrBoxSize - pad * 2),
        });
      }
      continue;
    }

    let rawValue = typeof el.text === "string" ? el.text : "";
    if (el.bindingKey === "recipient_name") {
      rawValue = params.recipientName || el.sampleValue || rawValue;
    } else if (el.bindingKey === "event_title") {
      rawValue = params.eventTitle || el.sampleValue || rawValue;
    } else if (el.bindingKey === "certificate_number") {
      const num = params.certificateNumber || el.sampleValue || rawValue;
      rawValue = num ? (num.startsWith("ID:") ? num : `ID: ${num}`) : "";
    } else if (el.bindingKey === "issue_date") {
      rawValue = displayDate;
    } else if (el.bindingKey === "event_date") {
      rawValue = displayDate;
    }

    const textValue = sanitizePdfText(rawValue, 160);
    if (!textValue) continue;

    if (el.backgroundColor) {
      const bgBoxRgb = hexToPdfRgb(el.backgroundColor, rgb(1, 1, 1));
      page.drawRectangle({
        x: el.x * scaleX,
        y: pageH - (el.y + el.height) * scaleY,
        width: el.width * scaleX,
        height: el.height * scaleY,
        color: bgBoxRgb,
        opacity: el.opacity ?? 1,
      });
    }

    const font = pickPdfFont(el.fontFamily, el.fontWeight);
    const elColor = hexToPdfRgb(el.color, textRgb);
    const targetSize = Math.max(8, (el.fontSize || 14) * scale);
    let fittedSize = targetSize;
    let textWidth = font.widthOfTextAtSize(textValue, fittedSize);

    while (textWidth > elW && fittedSize > 8.5) {
      fittedSize -= 0.5;
      textWidth = font.widthOfTextAtSize(textValue, fittedSize);
    }

    let drawX = elX;
    if (el.alignment === "center") {
      drawX = elX + Math.max(0, (elW - textWidth) / 2);
    } else if (el.alignment === "right") {
      drawX = elX + Math.max(0, elW - textWidth);
    }
    drawX = Math.max(safeMargin, Math.min(pageW - safeMargin - textWidth, drawX));

    const baselineY = pdfBottomY + Math.max(2, (elH - fittedSize * 0.75) / 2);

    page.drawText(textValue, {
      x: drawX,
      y: baselineY,
      size: fittedSize,
      font,
      color: elColor,
    });
  }

  const bytes = await pdf.save();
  return Buffer.from(bytes);
}
