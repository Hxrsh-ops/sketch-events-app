import { TicketPassPayload, TicketPassPayloadSchema } from "./types";
import { TicketDesignData } from "@/lib/validations/ticket-schemas";
import { buildSignedQrUrl } from "@/lib/qr/sign-qr-url";

export interface RenderedEmail {
  html: string;
  text: string;
}

/**
 * Validates the job payload and renders clean, authentic monochrome editorial HTML
 * and plaintext for ticket passes (with Gmail-native HTTPS signed QR image URL).
 */
export function renderTicketPassEmail(
  rawPayload: Record<string, unknown>,
  recipientName: string,
  design?: TicketDesignData
): RenderedEmail {
  const parseResult = TicketPassPayloadSchema.safeParse(rawPayload);
  if (!parseResult.success) {
    const errorDetails = parseResult.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join(", ");
    throw new Error(`Invalid ticket pass payload: ${errorDetails}`);
  }

  const payload: TicketPassPayload = parseResult.data;
  const badgeText = design?.stub?.badgeText || "ADMISSION PASS";

  const formattedDate = new Date(payload.start_date).toLocaleString("en-IN", {
    weekday: "short",
    year: "numeric",
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
    timeZone: "Asia/Kolkata",
  }) + " IST";

  const canonicalQrPayload =
    payload.qr_credential_id || payload.registration_id || payload.ticket_number || "";
  const qrImageUrl =
    payload.qr_code_data_url && /^https?:\/\//i.test(payload.qr_code_data_url)
      ? payload.qr_code_data_url
      : canonicalQrPayload
        ? buildSignedQrUrl(canonicalQrPayload)
        : payload.qr_code_data_url || "";

  const ticketFileName = `${payload.ticket_number || payload.registration_id}_pass.pdf`;
  const passTypeLabel = payload.team_name ? `Team: ${payload.team_name}` : "Individual Entry";
  const whatsappLink =
    typeof (rawPayload as any)?.whatsapp_link === "string" &&
    /^https?:\/\//i.test((rawPayload as any).whatsapp_link.trim())
      ? (rawPayload as any).whatsapp_link.trim()
      : "";

  const html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Pass Confirmed — ${escapeHtml(payload.event_title)}</title>
</head>
<body style="margin:0;padding:28px 14px;background-color:#F4F5F7;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#111315;-webkit-font-smoothing:antialiased;">
  <table width="100%" cellpadding="0" cellspacing="0" role="presentation" style="max-width:540px;margin:0 auto;">
    <tr>
      <td style="padding:0 0 14px 2px;">
        <span style="font-size:13px;font-weight:700;letter-spacing:0.06em;text-transform:uppercase;color:#111315;">SketchHUB</span>
        <span style="font-size:12px;color:#6B7280;margin-left:8px;">Event Operations</span>
      </td>
    </tr>
    <tr>
      <td>
        <table width="100%" cellpadding="0" cellspacing="0" role="presentation" style="background:#FFFFFF;border:1px solid #E2E5EA;border-radius:12px;overflow:hidden;">
          <!-- Header -->
          <tr>
            <td style="padding:26px 28px 20px 28px;border-bottom:1px solid #ECEEF2;">
              <table width="100%" cellpadding="0" cellspacing="0" role="presentation">
                <tr>
                  <td style="font-size:11px;font-weight:600;letter-spacing:0.08em;text-transform:uppercase;color:#6B7280;">
                    ${escapeHtml(badgeText)}
                  </td>
                  <td align="right" style="font-family:ui-monospace,SFMono-Regular,Menlo,Monaco,Consolas,monospace;font-size:11px;font-weight:600;color:#374151;">
                    ${escapeHtml(payload.ticket_number || payload.registration_id)}
                  </td>
                </tr>
              </table>
              <h1 style="margin:10px 0 8px 0;font-size:21px;line-height:1.3;font-weight:700;letter-spacing:-0.02em;color:#111315;">
                ${escapeHtml(payload.event_title)}
              </h1>
              <p style="margin:0;font-size:13px;line-height:1.5;color:#4B5563;">
                Hi ${escapeHtml(recipientName)}, your registration is confirmed. Show the QR code below at the check-in desk.
              </p>
            </td>
          </tr>

          <!-- Event Details Grid -->
          <tr>
            <td style="padding:18px 28px;background:#FAFAFB;border-bottom:1px solid #ECEEF2;">
              <table width="100%" cellpadding="0" cellspacing="0" role="presentation">
                <tr>
                  <td width="50%" valign="top" style="padding:0 12px 12px 0;">
                    <div style="font-size:10px;font-weight:600;letter-spacing:0.08em;text-transform:uppercase;color:#6B7280;">Date &amp; Time</div>
                    <div style="font-size:13px;font-weight:600;color:#111315;margin-top:3px;">${escapeHtml(formattedDate)}</div>
                  </td>
                  <td width="50%" valign="top" style="padding:0 0 12px 12px;">
                    <div style="font-size:10px;font-weight:600;letter-spacing:0.08em;text-transform:uppercase;color:#6B7280;">Venue</div>
                    <div style="font-size:13px;font-weight:600;color:#111315;margin-top:3px;">${escapeHtml(payload.venue)}</div>
                  </td>
                </tr>
                <tr>
                  <td width="50%" valign="top" style="padding:4px 12px 0 0;">
                    <div style="font-size:10px;font-weight:600;letter-spacing:0.08em;text-transform:uppercase;color:#6B7280;">Attendee</div>
                    <div style="font-size:13px;font-weight:600;color:#111315;margin-top:3px;">${escapeHtml(recipientName)}</div>
                  </td>
                  <td width="50%" valign="top" style="padding:4px 0 0 12px;">
                    <div style="font-size:10px;font-weight:600;letter-spacing:0.08em;text-transform:uppercase;color:#6B7280;">Pass Type</div>
                    <div style="font-size:13px;font-weight:600;color:#111315;margin-top:3px;">${escapeHtml(passTypeLabel)}</div>
                  </td>
                </tr>
              </table>
            </td>
          </tr>

          <!-- QR Check-In Block -->
          <tr>
            <td style="padding:26px 28px;text-align:center;">
              ${
                qrImageUrl
                  ? `<div style="display:inline-block;padding:12px;background:#FFFFFF;border:1px solid #E2E5EA;border-radius:10px;">
                      <img src="${escapeHtml(qrImageUrl)}" alt="Entry QR Code for ${escapeHtml(payload.registration_id)}" width="184" height="184" style="display:block;border:0;" />
                    </div>`
                  : ""
              }
              <div style="margin-top:12px;font-family:ui-monospace,SFMono-Regular,Menlo,Monaco,Consolas,monospace;font-size:13px;font-weight:700;color:#111315;letter-spacing:0.03em;">
                ${escapeHtml(payload.registration_id)}
              </div>
              <div style="margin-top:4px;font-family:ui-monospace,SFMono-Regular,Menlo,Monaco,Consolas,monospace;font-size:11px;color:#6B7280;">
                ${escapeHtml(payload.qr_credential_id)}
              </div>

              ${
                payload.live_ticket_url
                  ? `<div style="margin-top:20px;">
                      <a href="${escapeHtml(payload.live_ticket_url)}" style="display:inline-block;padding:11px 22px;background:#111315;color:#FFFFFF;text-decoration:none;font-size:13px;font-weight:600;border-radius:8px;">
                        Open Live Admission Pass &rarr;
                      </a>
                    </div>`
                  : ""
              }

              ${
                whatsappLink
                  ? `<div style="margin-top:16px;padding:14px 16px;background:#F0FDF4;border:1px solid #BBF7D0;border-radius:10px;text-align:center;">
                      <div style="font-size:11px;font-weight:700;color:#166534;letter-spacing:0.04em;text-transform:uppercase;">Participants-Only WhatsApp Group</div>
                      <p style="margin:4px 0 10px 0;font-size:12px;color:#15803D;line-height:1.4;">Join the official event WhatsApp group for live updates, room announcements, and coordination.</p>
                      <a href="${escapeHtml(whatsappLink)}" style="display:inline-block;padding:8px 18px;background:#16A34A;color:#FFFFFF;text-decoration:none;font-size:12px;font-weight:600;border-radius:8px;">
                        Join WhatsApp Group &rarr;
                      </a>
                    </div>`
                  : ""
              }

              <p style="margin:16px 0 0 0;font-size:11px;color:#6B7280;line-height:1.5;">
                Your printable pass (${escapeHtml(ticketFileName)}) is attached to this email.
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

Event: ${payload.event_title}
Attendee: ${recipientName}
${payload.team_name ? `Team: ${payload.team_name}\n` : ""}Date & Time: ${formattedDate}
Venue: ${payload.venue}
Registration ID: ${payload.registration_id}
Credential ID: ${payload.qr_credential_id}
${payload.live_ticket_url ? `Live Admission Pass: ${payload.live_ticket_url}\n` : ""}${whatsappLink ? `Participants-Only WhatsApp Group: ${whatsappLink}\n` : ""}
Present your QR code or Registration ID at the venue check-in desk.
`;

  return { html, text };
}

/**
 * Validates the job payload and renders responsive HTML and plaintext for certificates.
 */
export function renderCertificateEmail(
  rawPayload: Record<string, unknown>,
  recipientName: string,
  subject: string
): RenderedEmail {
  const certificateNumber = String(rawPayload.certificateNumber || "SKETCH-CERT-VERIFIED");
  const eventTitle = String(rawPayload.eventTitle || "SKETCH Event");
  const issuedAt = String(rawPayload.issuedAt || new Date().toISOString());
  const formattedDate = new Date(issuedAt).toLocaleDateString("en-US", {
    year: "numeric",
    month: "long",
    day: "numeric",
  });

  const html = `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${escapeHtml(subject)}</title>
</head>
<body style="margin:0;padding:24px;background-color:#F4F5F6;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#17191C;">
  <table width="100%" cellpadding="0" cellspacing="0" style="max-width:540px;margin:0 auto;background:#FFFFFF;border-radius:16px;border:1px solid #E5E7EA;overflow:hidden;box-shadow:0 4px 12px rgba(0,0,0,0.04);">
    <tr>
      <td style="padding:28px 32px;background:#17191C;color:#FFFFFF;text-align:left;">
        <span style="font-size:11px;font-weight:800;letter-spacing:0.12em;text-transform:uppercase;color:#8F96A0;">CERTIFICATE OF PARTICIPATION</span>
        <h1 style="margin:6px 0 0 0;font-size:22px;font-weight:800;letter-spacing:-0.02em;color:#FFFFFF;">${escapeHtml(eventTitle)}</h1>
      </td>
    </tr>
    <tr>
      <td style="padding:32px;">
        <p style="margin:0 0 16px 0;font-size:15px;line-height:1.5;">Dear <strong>${escapeHtml(recipientName)}</strong>,</p>
        <p style="margin:0 0 24px 0;font-size:14px;line-height:1.6;color:#555E68;">
          Congratulations! Your participation and verified attendance at <strong>${escapeHtml(eventTitle)}</strong> has been formally recorded and certified.
        </p>

        <table width="100%" cellpadding="0" cellspacing="0" style="background:#F9FAFB;border-radius:12px;border:1px solid #E5E7EA;margin-bottom:24px;">
          <tr>
            <td style="padding:20px;">
              <div style="font-size:11px;font-weight:700;color:#6B7280;text-transform:uppercase;letter-spacing:0.05em;">CERTIFICATE SERIAL NUMBER</div>
              <div style="font-size:18px;font-weight:800;letter-spacing:0.02em;color:#111827;font-family:monospace;margin-top:2px;">${escapeHtml(certificateNumber)}</div>

              <hr style="border:none;border-top:1px solid #E5E7EA;margin:16px 0;" />

              <div style="font-size:11px;font-weight:700;color:#6B7280;text-transform:uppercase;">Date of Issuance</div>
              <div style="font-size:13px;font-weight:600;color:#17191C;">${escapeHtml(formattedDate)}</div>
            </td>
          </tr>
        </table>

        <p style="margin:0;font-size:13px;color:#6B7280;line-height:1.5;">
          This digital credential is authenticated on the SKETCH Event Operations Platform.
        </p>
      </td>
    </tr>
    <tr>
      <td style="padding:20px 32px;background:#F9FAFB;border-top:1px solid #E5E7EA;text-align:center;font-size:12px;color:#9CA3AF;">
        &copy; ${new Date().getFullYear()} SKETCH Events Platform &bull; Digital Credential Verification Service
      </td>
    </tr>
  </table>
</body>
</html>`;

  const text = `SKETCH EVENTS: CERTIFICATE OF PARTICIPATION

Event: ${eventTitle}
Recipient: ${recipientName}
Certificate Number: ${certificateNumber}
Issued On: ${formattedDate}

Congratulations! Your attendance has been officially verified and recorded.
`;

  return { html, text };
}

/**
 * Validates the job payload and renders responsive HTML and plaintext for announcements and reminders.
 */
export function renderAnnouncementEmail(
  rawPayload: Record<string, unknown>,
  recipientName: string,
  subject: string
): RenderedEmail {
  const bodyContent = String(rawPayload.bodyContent || "");
  const sender = String(rawPayload.sender || "SKETCH Team");

  const html = `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${escapeHtml(subject)}</title>
</head>
<body style="margin:0;padding:24px;background-color:#F4F5F6;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#17191C;">
  <table width="100%" cellpadding="0" cellspacing="0" style="max-width:540px;margin:0 auto;background:#FFFFFF;border-radius:16px;border:1px solid #E5E7EA;overflow:hidden;box-shadow:0 4px 12px rgba(0,0,0,0.04);">
    <tr>
      <td style="padding:28px 32px;background:#17191C;color:#FFFFFF;text-align:left;">
        <span style="font-size:11px;font-weight:800;letter-spacing:0.12em;text-transform:uppercase;color:#8F96A0;">EVENT ANNOUNCEMENT</span>
        <h1 style="margin:6px 0 0 0;font-size:20px;font-weight:800;letter-spacing:-0.02em;color:#FFFFFF;">${escapeHtml(subject)}</h1>
      </td>
    </tr>
    <tr>
      <td style="padding:32px;">
        <p style="margin:0 0 16px 0;font-size:15px;line-height:1.5;">Hello <strong>${escapeHtml(recipientName)}</strong>,</p>
        <div style="font-size:14px;line-height:1.6;color:#374151;white-space:pre-wrap;">
          ${escapeHtml(bodyContent)}
        </div>
        <p style="margin:24px 0 0 0;font-size:13px;color:#6B7280;line-height:1.5;">
          Sent by ${escapeHtml(sender)} &bull; SKETCH Events Operations
        </p>
      </td>
    </tr>
    <tr>
      <td style="padding:20px 32px;background:#F9FAFB;border-top:1px solid #E5E7EA;text-align:center;font-size:12px;color:#9CA3AF;">
        &copy; ${new Date().getFullYear()} SKETCH Events Platform &bull; Operational Communications
      </td>
    </tr>
  </table>
</body>
</html>`;

  const text = `SKETCH EVENTS: ANNOUNCEMENT

Subject: ${subject}
Hello ${recipientName},

${bodyContent}

Sent by ${sender}
`;

  return { html, text };
}

function escapeHtml(str: string): string {
  return str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}
