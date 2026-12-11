import { z } from "zod";

const SafeColorSchema = z
  .string()
  .trim()
  .min(1)
  .max(64)
  .refine(
    (val) =>
      val === "transparent" ||
      /^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})$/.test(val) ||
      /^rgba?\(\s*\d{1,3}\s*,\s*\d{1,3}\s*,\s*\d{1,3}(\s*,\s*(0|1|0?\.\d+))?\s*\)$/i.test(val) ||
      /^hsla?\(\s*\d{1,3}\s*,\s*\d{1,3}%\s*,\s*\d{1,3}%(\s*,\s*(0|1|0?\.\d+))?\s*\)$/i.test(val),
    "Invalid color value"
  );

const SafeImageUrlSchema = z
  .string()
  .trim()
  .min(1)
  .max(10_000_000)
  .refine((val) => {
    const lower = val.toLowerCase();
    if (lower.startsWith("javascript:") || lower.startsWith("vbscript:") || lower.startsWith("data:text/html")) {
      return false;
    }
    return (
      lower.startsWith("https://") ||
      lower.startsWith("http://") ||
      lower.startsWith("/") ||
      /^data:image\/(png|jpeg|jpg|webp|svg\+xml);base64,[a-z0-9+/=]+$/i.test(val)
    );
  }, "Unsupported background image URL");

export const CertificateFontFamilySchema = z.enum(["sans", "serif", "mono", "cinematic", "script"]);
export const CertificateFontWeightSchema = z.enum(["normal", "medium", "semibold", "bold", "extrabold"]);
export const CertificateAlignmentSchema = z.enum(["left", "center", "right"]);
export const CertificateBindingKeySchema = z.enum([
  "recipient_name",
  "event_title",
  "certificate_number",
  "issue_date",
  "event_date",
  "completion_status",
  "qr_code",
  "custom",
]);

export const CertificateElementSchema = z.object({
  id: z.string().trim().min(1).max(128),
  type: z.enum(["text", "qr", "badge", "signature", "mask"]),
  bindingKey: CertificateBindingKeySchema,
  x: z.number().finite().min(-200).max(2000),
  y: z.number().finite().min(-200).max(2000),
  width: z.number().finite().min(4).max(2000),
  height: z.number().finite().min(4).max(2000),
  zIndex: z.number().finite().min(-100).max(1000),
  isLocked: z.boolean().optional(),
  isVisible: z.boolean().optional(),
  text: z.string().max(400).optional(),
  sampleValue: z.string().max(400).optional(),
  fontSize: z.number().finite().min(4).max(240).optional(),
  fontWeight: CertificateFontWeightSchema.optional(),
  fontFamily: CertificateFontFamilySchema.optional(),
  color: SafeColorSchema.optional(),
  backgroundColor: SafeColorSchema.optional(),
  alignment: CertificateAlignmentSchema.optional(),
  letterSpacing: z.number().finite().min(-20).max(100).optional(),
  lineHeight: z.number().finite().min(0.5).max(5).optional(),
  rotation: z.number().finite().min(-360).max(360).optional(),
  borderRadius: z.number().finite().min(0).max(500).optional(),
  opacity: z.number().finite().min(0).max(1).optional(),
});

export const CertificateDesignDataSchema = z.object({
  canvas: z.object({
    width: z.number().finite().min(200).max(2000),
    height: z.number().finite().min(200).max(2000),
    unit: z.enum(["px", "pt", "mm"]),
  }),
  theme: z.object({
    background: SafeColorSchema,
    textColor: SafeColorSchema,
    accentColor: SafeColorSchema,
    borderColor: SafeColorSchema,
    fontFamily: CertificateFontFamilySchema,
  }),
  backgroundImage: z
    .object({
      url: SafeImageUrlSchema,
      fit: z.enum(["cover", "contain"]),
      position: z.string().max(64).optional(),
      overlayColor: SafeColorSchema.optional(),
      overlayOpacity: z.number().finite().min(0).max(1).optional(),
      fileName: z.string().max(256).optional(),
    })
    .optional(),
  elements: z.array(CertificateElementSchema).max(100),
  sampleData: z
    .object({
      recipientName: z.string().max(200).optional(),
      eventTitle: z.string().max(200).optional(),
      certificateNumber: z.string().max(120).optional(),
      issueDate: z.string().max(120).optional(),
      eventDate: z.string().max(120).optional(),
    })
    .optional(),
});

export const CertificatePdfPreviewRequestSchema = z.object({
  design: CertificateDesignDataSchema,
  certificate: z.object({
    recipientName: z.string().trim().min(1).max(200),
    eventTitle: z.string().trim().min(1).max(200),
    certificateNumber: z.string().trim().min(1).max(120),
    issuedAt: z.string().trim().max(120).optional(),
    eventDate: z.string().trim().max(120).optional(),
    certificateType: z.enum(["participation", "winner", "merit"]).optional(),
    awardTitle: z.string().trim().max(200).nullable().optional(),
  }),
});

export const CertificatePdfDesignOverrideSchema = z.object({
  design: CertificateDesignDataSchema.optional(),
});
