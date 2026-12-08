import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
import QRCode from "qrcode";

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
}): Promise<Buffer> {
  const pdf = await PDFDocument.create();
  const page = pdf.addPage([600, 285]);
  const regular = await pdf.embedFont(StandardFonts.Helvetica);
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  const mono = await pdf.embedFont(StandardFonts.CourierBold);

  const ink = rgb(0.07, 0.08, 0.09);
  const muted = rgb(0.38, 0.41, 0.46);
  const border = rgb(0.86, 0.88, 0.90);
  const surface = rgb(0.97, 0.975, 0.98);
  const white = rgb(1, 1, 1);

  // Outer card background & border
  page.drawRectangle({ x: 0, y: 0, width: 600, height: 285, color: white });
  page.drawRectangle({
    x: 10,
    y: 10,
    width: 580,
    height: 265,
    borderColor: border,
    borderWidth: 1.5,
    color: white,
  });

  // Right QR Stub Panel
  const stubX = 415;
  page.drawRectangle({
    x: stubX,
    y: 11,
    width: 174,
    height: 263,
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
    color: ink,
  });

  if (params.qrCredentialId) {
    const credText = sanitizePdfText(params.qrCredentialId, 28);
    const credW = mono.widthOfTextAtSize(credText, 7);
    page.drawText(credText, {
      x: stubCenterX - credW / 2,
      y: 50,
      size: 7,
      font: mono,
      color: muted,
    });
  }

  const footerNote = "SketchHUB Verified Pass";
  const footerW = regular.widthOfTextAtSize(footerNote, 7.5);
  page.drawText(footerNote, {
    x: stubCenterX - footerW / 2,
    y: 26,
    size: 7.5,
    font: regular,
    color: muted,
  });

  const bytes = await pdf.save();
  return Buffer.from(bytes);
}

/**
 * Generates an official vector A4 Landscape Certificate PDF (842x595 pt)
 * with embedded StandardFonts + public QR verification code.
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
}): Promise<Buffer> {
  const pdf = await PDFDocument.create();
  const page = pdf.addPage([842, 595]);
  const regular = await pdf.embedFont(StandardFonts.Helvetica);
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  const dark = rgb(0.09, 0.1, 0.12);
  const muted = rgb(0.4, 0.42, 0.45);
  const gold = rgb(0.72, 0.53, 0.14);
  const isWinner =
    params.certificateType === "winner" ||
    params.certificateType === "merit" ||
    Boolean(params.awardTitle);

  page.drawRectangle({
    x: 20,
    y: 20,
    width: 802,
    height: 555,
    borderColor: isWinner ? gold : dark,
    borderWidth: isWinner ? 3.5 : 3,
  });
  page.drawRectangle({
    x: 30,
    y: 30,
    width: 782,
    height: 535,
    borderColor: isWinner ? rgb(0.88, 0.78, 0.52) : rgb(0.82, 0.84, 0.86),
    borderWidth: 1.25,
  });

  const centered = (text: string, y: number, size: number, font = regular, color = dark) => {
    const safe = sanitizePdfText(text, 140);
    const width = font.widthOfTextAtSize(safe, size);
    page.drawText(safe, {
      x: Math.max(40, (842 - width) / 2),
      y,
      size,
      font,
      color,
    });
  };

  centered("SKETCHHUB OFFICIAL CREDENTIAL", 508, 12, bold, isWinner ? gold : muted);
  centered(
    params.awardHeading ||
      (isWinner ? "CERTIFICATE OF ACHIEVEMENT" : "CERTIFICATE OF PARTICIPATION"),
    452,
    27,
    bold
  );

  if (isWinner && params.awardTitle) {
    const badgeText = sanitizePdfText(params.awardTitle.toUpperCase(), 64);
    const badgeWidth = Math.min(540, bold.widthOfTextAtSize(badgeText, 12.5) + 44);
    page.drawRectangle({
      x: (842 - badgeWidth) / 2,
      y: 404,
      width: badgeWidth,
      height: 28,
      color: rgb(0.99, 0.96, 0.89),
      borderColor: gold,
      borderWidth: 1,
    });
    centered(badgeText, 414, 12.5, bold, gold);
  }

  centered("THIS CERTIFICATE IS PRESENTED TO", isWinner && params.awardTitle ? 372 : 395, 11.5, regular, muted);
  centered(params.recipientName, isWinner && params.awardTitle ? 320 : 335, 29, bold);

  page.drawLine({
    start: { x: 220, y: isWinner && params.awardTitle ? 305 : 320 },
    end: { x: 622, y: isWinner && params.awardTitle ? 305 : 320 },
    thickness: 1,
    color: isWinner ? gold : dark,
  });

  centered(
    isWinner ? "IN RECOGNITION OF OUTSTANDING PERFORMANCE AT" : "FOR ATTENDING AND PARTICIPATING IN",
    isWinner && params.awardTitle ? 268 : 282,
    11.5,
    regular,
    muted
  );
  centered(params.eventTitle, isWinner && params.awardTitle ? 230 : 242, 20, bold);

  const issuedDate = new Date(params.issuedAt);
  const dateText = Number.isNaN(issuedDate.getTime())
    ? "Date unavailable"
    : issuedDate.toLocaleDateString("en-IN", {
        day: "numeric",
        month: "short",
        year: "numeric",
        timeZone: "Asia/Kolkata",
      });

  page.drawText(`ISSUED: ${sanitizePdfText(dateText, 40)}`, {
    x: 85,
    y: 105,
    size: 11,
    font: regular,
    color: muted,
  });
  page.drawText(`CERTIFICATE ID: ${sanitizePdfText(params.certificateNumber, 48)}`, {
    x: 85,
    y: 80,
    size: 11,
    font: bold,
    color: dark,
  });

  try {
    const qrBuffer = await QRCode.toBuffer(params.verifyUrl, {
      type: "png",
      width: 200,
      margin: 1,
      color: { dark: "#17191C", light: "#FFFFFF" },
    });
    const qrImg = await pdf.embedPng(qrBuffer);
    page.drawImage(qrImg, { x: 655, y: 65, width: 105, height: 105 });
    page.drawText("SCAN TO VERIFY", {
      x: 666,
      y: 50,
      size: 8.5,
      font: bold,
      color: muted,
    });
  } catch {
    // Non-fatal
  }

  const bytes = await pdf.save();
  return Buffer.from(bytes);
}
