import { TicketDesignData, CanvasElement } from "@/lib/validations/ticket-schemas";

export interface TicketEmailRenderInput {
  eventTitle: string;
  venue: string;
  startDate: string;
  attendeeName: string;
  registrationId: string;
  ticketNumber?: string;
  qrCredentialId: string;
  teamName?: string | null;
  category?: string;
  liveTicketUrl?: string;
  whatsappLink?: string;
  qrImageUrl?: string;
  recipientName: string;
  design?: TicketDesignData;
  isPreview?: boolean;
}

export interface RenderedEmailOutput {
  html: string;
  text: string;
}

export function escapeEmailHtml(str: string): string {
  return String(str || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}

function sanitizeColor(color: string | undefined, fallback: string): string {
  if (!color) return fallback;
  const trimmed = color.trim();
  if (/^#(?:[0-9a-fA-F]{3,4}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})$/.test(trimmed)) {
    return trimmed;
  }
  if (/^rgba?\([0-9.,\s%]+\)$/i.test(trimmed) || /^hsla?\([0-9.,\s%deg]+\)$/i.test(trimmed)) {
    return trimmed;
  }
  return fallback;
}

function sanitizeImageUrl(url?: string): string {
  if (!url) return "";
  const trimmed = url.trim();
  // Security (Low #4): Reject quotes, parens, backslashes, semicolons, whitespace, and angle brackets
  // to prevent CSS url('...') or HTML attribute breakout in email clients.
  if (/['"()\\;\s<>]/.test(trimmed)) return "";
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  if (trimmed.startsWith("/") && !trimmed.startsWith("//")) return trimmed;
  return "";
}

function isLightHex(hex?: string): boolean {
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
  return (0.299 * r + 0.587 * g + 0.114 * b) / 255 > 0.6;
}

function resolveEmailFontFamily(fontFamily?: string): string {
  switch (fontFamily) {
    case "serif":
      return "Georgia,'Times New Roman',Times,serif";
    case "mono":
      return "ui-monospace,SFMono-Regular,Menlo,Monaco,Consolas,monospace";
    case "cinematic":
      return "'Trebuchet MS','Segoe UI',Roboto,Helvetica,Arial,sans-serif";
    case "sans":
    default:
      return "-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif";
  }
}

function resolveElementWeight(weight?: string): string {
  switch (weight) {
    case "extrabold":
      return "800";
    case "bold":
      return "700";
    case "semibold":
      return "600";
    case "medium":
      return "500";
    case "normal":
    default:
      return "400";
  }
}

export function formatEmailEventDate(rawDate: string): string {
  if (!rawDate) return "Scheduled Event";
  const parsed = new Date(rawDate);
  if (Number.isNaN(parsed.getTime())) return rawDate;
  return (
    parsed.toLocaleString("en-IN", {
      weekday: "short",
      year: "numeric",
      month: "short",
      day: "numeric",
      hour: "numeric",
      minute: "2-digit",
      hour12: true,
      timeZone: "Asia/Kolkata",
    }) + " IST"
  );
}

function resolveElementValueForEmail(
  el: CanvasElement,
  input: TicketEmailRenderInput,
  formattedDate: string,
  passTypeLabel: string
): string {
  const isBound = Boolean(el.bindingKey && el.bindingKey !== "custom");
  if (!isBound) {
    return typeof el.text === "string" ? el.text : "";
  }
  if (input.isPreview && typeof el.sampleValue === "string" && el.sampleValue.length > 0) {
    return el.sampleValue;
  }
  switch (el.bindingKey) {
    case "event_title":
      return input.eventTitle || el.sampleValue || el.text || "";
    case "attendee_name":
      return input.attendeeName || input.recipientName || el.sampleValue || el.text || "";
    case "ticket_number":
      return input.ticketNumber || input.registrationId || el.sampleValue || el.text || "";
    case "venue":
      return input.venue || el.sampleValue || el.text || "";
    case "start_date":
      return input.startDate ? formattedDate : el.sampleValue || el.text || formattedDate;
    case "team_name":
      return input.teamName ? passTypeLabel : input.isPreview ? (el.sampleValue || passTypeLabel) : passTypeLabel;
    case "category":
      return input.category || el.sampleValue || el.text || "OFFICIAL PASS";
    case "status":
      return el.sampleValue || el.text || "CONFIRMED";
    default:
      return el.sampleValue || el.text || "";
  }
}

/**
 * Pure, client-safe email renderer for ticket passes.
 * Uses email-safe HTML tables and inline CSS while faithfully reflecting
 * TicketDesignData colors, typography, background artwork, stub branding, and elements.
 */
export function renderTicketPassEmailHtml(input: TicketEmailRenderInput): RenderedEmailOutput {
  const { design } = input;
  const hasCustomDesign = Boolean(design);

  const cardBg = sanitizeColor(
    design?.theme?.background,
    hasCustomDesign ? "#111315" : "#FFFFFF"
  );
  const surfaceBg = sanitizeColor(
    design?.theme?.surface,
    hasCustomDesign ? "#181B1E" : "#FAFAFB"
  );
  const accentColor = sanitizeColor(
    design?.theme?.accent,
    hasCustomDesign ? "#E2B857" : "#111315"
  );
  const isCardLight = isLightHex(cardBg);
  const textColor = sanitizeColor(
    design?.theme?.textColor,
    isCardLight ? "#172033" : "#F3F4F6"
  );
  const secondaryTextColor = sanitizeColor(
    design?.theme?.secondaryTextColor,
    isCardLight ? "#5C6475" : "#9CA3AF"
  );
  const borderColor = sanitizeColor(
    design?.theme?.borderColor,
    isCardLight ? "#E2E5EA" : "#2C3136"
  );

  const fontFamily = resolveEmailFontFamily(design?.theme?.fontFamily);
  const badgeText = design?.stub?.badgeText || "ADMISSION PASS";
  const qrLabel = design?.qr?.label || "SCAN TO VERIFY";
  const hasStub = design?.stub?.perforationPosition !== "none";
  const stubBg = isCardLight && hasCustomDesign ? "#FFD600" : surfaceBg;
  const stubInk = isLightHex(stubBg) ? "#172033" : textColor;
  const stubSubInk = isLightHex(stubBg) ? "#475569" : secondaryTextColor;
  const ctaTextColor = isLightHex(accentColor) ? "#111315" : "#FFFFFF";

  const formattedDate = formatEmailEventDate(input.startDate);
  const passTypeLabel = input.teamName ? `Team: ${input.teamName}` : "Individual Entry";
  const displayTicketId = input.ticketNumber || input.registrationId;
  const ticketFileName = `${displayTicketId}_pass.pdf`;
  const whatsappLink = sanitizeImageUrl(input.whatsappLink);
  const bgImageUrl = sanitizeImageUrl(design?.backgroundImage?.url);
  const bgFit = design?.backgroundImage?.fit === "contain" ? "contain" : "cover";
  const bgPosition = (design?.backgroundImage?.position || "center").replace("-", " ");

  // Sort custom visual elements into email-safe reading order
  const rawElements = design?.elements || [];
  const textElements = rawElements
    .filter((el) => el.type === "text" || el.type === "badge")
    .slice()
    .sort((a, b) => (Math.abs(a.y - b.y) > 14 ? a.y - b.y : a.x - b.x));

  const hasUnsupportedLayoutFeatures = rawElements.some(
    (el) =>
      Boolean(el.rotation) ||
      el.type === "artwork" ||
      el.type === "separator" ||
      el.type === "stub_info"
  );

  const customElementsRowsHtml = textElements
    .map((el) => {
      const val = resolveElementValueForEmail(el, input, formattedDate, passTypeLabel);
      if (!val) return "";
      const elColor = sanitizeColor(el.color, textColor);
      const elSize = Math.max(11, Math.min(26, Math.round(el.fontSize || 14)));
      const elWeight = resolveElementWeight(el.fontWeight);
      const elAlign = el.alignment || "left";
      const elTracking =
        typeof el.letterSpacing === "number" && el.letterSpacing !== 0
          ? `letter-spacing:${el.letterSpacing}px;`
          : "";
      const padBottom = elSize >= 20 ? "8px" : "5px";
      return `<tr>
        <td align="${elAlign}" style="padding:0 0 ${padBottom} 0;font-family:${fontFamily};font-size:${elSize}px;line-height:1.3;font-weight:${elWeight};color:${escapeEmailHtml(elColor)};${elTracking}">
          ${escapeEmailHtml(val)}
        </td>
      </tr>`;
    })
    .filter(Boolean)
    .join("");

  const fallbackNoteComment = hasUnsupportedLayoutFeatures
    ? "<!-- Graceful email fallback: rotated, separator, or freeform XY elements are linearized into email-safe table rows; pixel-exact canvas layout is preserved in the Live Admission Pass and attached PDF. -->"
    : "";

  const headerBackgroundStyle = bgImageUrl
    ? `background-color:${escapeEmailHtml(cardBg)};background-image:url('${escapeEmailHtml(bgImageUrl)}');background-size:${bgFit};background-position:${escapeEmailHtml(bgPosition)};background-repeat:no-repeat;`
    : `background-color:${escapeEmailHtml(cardBg)};`;

  const html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Pass Confirmed — ${escapeEmailHtml(input.eventTitle)}</title>
</head>
<body style="margin:0;padding:24px 14px;background-color:#F4F5F7;font-family:${fontFamily};color:#111315;-webkit-font-smoothing:antialiased;">
  ${fallbackNoteComment}
  <table width="100%" cellpadding="0" cellspacing="0" role="presentation" style="max-width:560px;margin:0 auto;">
    <tr>
      <td style="padding:0 0 12px 2px;">
        <span style="font-size:13px;font-weight:700;letter-spacing:0.06em;text-transform:uppercase;color:#111315;">SketchHUB</span>
        <span style="font-size:12px;color:#6B7280;margin-left:8px;">Event Operations</span>
      </td>
    </tr>
    <tr>
      <td>
        <table width="100%" cellpadding="0" cellspacing="0" role="presentation" style="background-color:${escapeEmailHtml(cardBg)};border:1px solid ${escapeEmailHtml(borderColor)};border-radius:14px;overflow:hidden;">
          <!-- Template Accent Top Bar -->
          <tr>
            <td style="height:5px;line-height:5px;font-size:1px;background-color:${escapeEmailHtml(accentColor)};">&nbsp;</td>
          </tr>

          <!-- Main Pass Body -->
          <tr>
            <td style="padding:24px 26px 20px 26px;${headerBackgroundStyle}">
              <table width="100%" cellpadding="0" cellspacing="0" role="presentation" style="margin-bottom:12px;">
                <tr>
                  <td valign="middle">
                    <span style="display:inline-block;padding:4px 10px;border-radius:999px;background-color:${escapeEmailHtml(accentColor)};color:${ctaTextColor};font-size:10px;font-weight:700;letter-spacing:0.08em;text-transform:uppercase;">
                      ${escapeEmailHtml(badgeText)}
                    </span>
                  </td>
                  <td align="right" valign="middle" style="font-family:ui-monospace,SFMono-Regular,Menlo,Monaco,Consolas,monospace;font-size:11px;font-weight:700;color:${escapeEmailHtml(textColor)};">
                    ${escapeEmailHtml(displayTicketId)}
                  </td>
                </tr>
              </table>

              ${
                customElementsRowsHtml
                  ? `<table width="100%" cellpadding="0" cellspacing="0" role="presentation" style="margin:6px 0 8px 0;">
                      ${customElementsRowsHtml}
                    </table>
                    <p style="margin:10px 0 0 0;font-size:12px;line-height:1.5;color:${escapeEmailHtml(secondaryTextColor)};">
                      Hi ${escapeEmailHtml(input.recipientName)}, your registration is confirmed. Present the QR code below at check-in.
                    </p>`
                  : `<h1 style="margin:8px 0 8px 0;font-family:${fontFamily};font-size:22px;line-height:1.25;font-weight:800;letter-spacing:-0.02em;color:${escapeEmailHtml(textColor)};">
                      ${escapeEmailHtml(input.eventTitle)}
                    </h1>
                    <p style="margin:0;font-size:13px;line-height:1.5;color:${escapeEmailHtml(secondaryTextColor)};">
                      Hi ${escapeEmailHtml(input.recipientName)}, your registration is confirmed. Show the QR code below at the check-in desk.
                    </p>`
              }
            </td>
          </tr>

          <!-- Event Details Grid -->
          <tr>
            <td style="padding:16px 26px;background-color:${escapeEmailHtml(surfaceBg)};border-top:1px solid ${escapeEmailHtml(borderColor)};border-bottom:${hasStub ? `2px dashed ${escapeEmailHtml(borderColor)}` : `1px solid ${escapeEmailHtml(borderColor)}`};">
              <table width="100%" cellpadding="0" cellspacing="0" role="presentation">
                <tr>
                  <td width="50%" valign="top" style="padding:0 12px 10px 0;">
                    <div style="font-size:10px;font-weight:700;letter-spacing:0.08em;text-transform:uppercase;color:${escapeEmailHtml(secondaryTextColor)};">Date &amp; Time</div>
                    <div style="font-size:13px;font-weight:600;color:${escapeEmailHtml(textColor)};margin-top:3px;">${escapeEmailHtml(formattedDate)}</div>
                  </td>
                  <td width="50%" valign="top" style="padding:0 0 10px 12px;">
                    <div style="font-size:10px;font-weight:700;letter-spacing:0.08em;text-transform:uppercase;color:${escapeEmailHtml(secondaryTextColor)};">Venue</div>
                    <div style="font-size:13px;font-weight:600;color:${escapeEmailHtml(textColor)};margin-top:3px;">${escapeEmailHtml(input.venue)}</div>
                  </td>
                </tr>
                <tr>
                  <td width="50%" valign="top" style="padding:4px 12px 0 0;">
                    <div style="font-size:10px;font-weight:700;letter-spacing:0.08em;text-transform:uppercase;color:${escapeEmailHtml(secondaryTextColor)};">Attendee</div>
                    <div style="font-size:13px;font-weight:600;color:${escapeEmailHtml(textColor)};margin-top:3px;">${escapeEmailHtml(input.recipientName)}</div>
                  </td>
                  <td width="50%" valign="top" style="padding:4px 0 0 12px;">
                    <div style="font-size:10px;font-weight:700;letter-spacing:0.08em;text-transform:uppercase;color:${escapeEmailHtml(secondaryTextColor)};">Pass Type</div>
                    <div style="font-size:13px;font-weight:600;color:${escapeEmailHtml(textColor)};margin-top:3px;">${escapeEmailHtml(passTypeLabel)}</div>
                  </td>
                </tr>
              </table>
            </td>
          </tr>

          <!-- QR Check-In Stub Block -->
          <tr>
            <td style="padding:24px 26px;text-align:center;background-color:${escapeEmailHtml(stubBg)};">
              <div style="margin-bottom:10px;font-size:10px;font-weight:800;letter-spacing:0.12em;text-transform:uppercase;color:${escapeEmailHtml(stubInk)};">
                ${escapeEmailHtml(qrLabel)}
              </div>
              ${
                input.qrImageUrl
                  ? `<div style="display:inline-block;padding:12px;background-color:#FFFFFF;border:1px solid ${escapeEmailHtml(borderColor)};border-radius:10px;">
                      <img src="${escapeEmailHtml(input.qrImageUrl)}" alt="Entry QR Code for ${escapeEmailHtml(input.registrationId)}" width="184" height="184" style="display:block;border:0;" />
                    </div>`
                  : `<div style="display:inline-block;padding:16px 24px;background-color:#FFFFFF;border:1px solid ${escapeEmailHtml(borderColor)};border-radius:10px;color:#172033;font-family:ui-monospace,SFMono-Regular,Menlo,Monaco,Consolas,monospace;font-size:12px;font-weight:700;">
                      QR: ${escapeEmailHtml(input.qrCredentialId)}
                    </div>`
              }
              <div style="margin-top:12px;font-family:ui-monospace,SFMono-Regular,Menlo,Monaco,Consolas,monospace;font-size:13px;font-weight:700;color:${escapeEmailHtml(stubInk)};letter-spacing:0.03em;">
                ${escapeEmailHtml(input.registrationId)}
              </div>
              <div style="margin-top:4px;font-family:ui-monospace,SFMono-Regular,Menlo,Monaco,Consolas,monospace;font-size:11px;color:${escapeEmailHtml(stubSubInk)};">
                ${escapeEmailHtml(input.qrCredentialId)}
              </div>

              ${
                input.liveTicketUrl
                  ? `<div style="margin-top:18px;">
                      <a href="${escapeEmailHtml(input.liveTicketUrl)}" style="display:inline-block;padding:11px 22px;background-color:${escapeEmailHtml(accentColor)};color:${ctaTextColor};text-decoration:none;font-size:13px;font-weight:700;border-radius:8px;">
                        Open Live Admission Pass &rarr;
                      </a>
                    </div>`
                  : ""
              }

              ${
                whatsappLink
                  ? `<div style="margin-top:16px;padding:14px 16px;background-color:#F0FDF4;border:1px solid #BBF7D0;border-radius:10px;text-align:center;">
                      <div style="font-size:11px;font-weight:700;color:#166534;letter-spacing:0.04em;text-transform:uppercase;">Participants-Only WhatsApp Group</div>
                      <p style="margin:4px 0 10px 0;font-size:12px;color:#15803D;line-height:1.4;">Join the official event WhatsApp group for live updates, room announcements, and coordination.</p>
                      <a href="${escapeEmailHtml(whatsappLink)}" style="display:inline-block;padding:8px 18px;background-color:#16A34A;color:#FFFFFF;text-decoration:none;font-size:12px;font-weight:600;border-radius:8px;">
                        Join WhatsApp Group &rarr;
                      </a>
                    </div>`
                  : ""
              }

              <p style="margin:16px 0 0 0;font-size:11px;color:${escapeEmailHtml(stubSubInk)};line-height:1.5;">
                Your printable pass (${escapeEmailHtml(ticketFileName)}) is attached to this email.
              </p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
    <tr>
      <td style="padding:18px 8px 0 8px;text-align:center;font-size:11px;color:#6B7280;">
        &copy; ${new Date().getFullYear()} SketchHUB Events &bull; Automated Ticket Delivery
      </td>
    </tr>
  </table>
</body>
</html>`;

  const text = `SKETCHHUB — REGISTRATION CONFIRMED

Event: ${input.eventTitle}
Attendee: ${input.recipientName}
${input.teamName ? `Team: ${input.teamName}\n` : ""}Date & Time: ${formattedDate}
Venue: ${input.venue}
Registration ID: ${input.registrationId}
Credential ID: ${input.qrCredentialId}
${input.liveTicketUrl ? `Live Admission Pass: ${input.liveTicketUrl}\n` : ""}${whatsappLink ? `Participants-Only WhatsApp Group: ${whatsappLink}\n` : ""}
Present your QR code or Registration ID at the venue check-in desk.
`;

  return { html, text };
}
