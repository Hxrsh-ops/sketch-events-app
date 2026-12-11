/**
 * Shared Certificate Template Store & Configuration Persistence
 *
 * Ensures design configuration parity across Certificate Studio preview,
 * individual participant issuance, batch issuance, and downloaded SVG vectors.
 */

import {
  CertificateDesignData,
  DEFAULT_CERTIFICATE_DESIGN,
} from "@/types/certificate-template";

export const CERTIFICATE_TEMPLATE_STORAGE_KEY = "sketch_certificate_template_active";
export const WINNER_CERTIFICATE_TEMPLATE_STORAGE_KEY = "sketch_certificate_template_winner";
export const CERTIFICATE_TEMPLATE_EVENT = "sketch_certificate_template_updated";

export const DEFAULT_WINNER_CERTIFICATE_DESIGN: CertificateDesignData = {
  ...DEFAULT_CERTIFICATE_DESIGN,
  theme: {
    ...DEFAULT_CERTIFICATE_DESIGN.theme,
    background: "#0B0E13",
    accentColor: "#E5B84B",
    textColor: "#FFFFFF",
    borderColor: "#8A6D29",
  },
  elements: DEFAULT_CERTIFICATE_DESIGN.elements.map((el) => {
    if (
      el.id === "cert-headline" ||
      el.id === "cert-title" ||
      el.text?.toUpperCase().includes("PARTICIPATION")
    ) {
      return {
        ...el,
        text: "CERTIFICATE OF ACHIEVEMENT",
        color: "#E5B84B",
      };
    }
    if (
      el.id === "cert-for-label" ||
      el.id === "cert-subtitle" ||
      el.text?.toUpperCase().includes("ATTENDANCE") ||
      el.text?.toUpperCase().includes("ATTENDING")
    ) {
      return {
        ...el,
        text: "FIRST PLACE WINNER — IN RECOGNITION OF OUTSTANDING PERFORMANCE",
      };
    }
    return el;
  }),
};

export function getWinnerCertificateDesign(): CertificateDesignData {
  if (typeof window === "undefined") {
    return DEFAULT_WINNER_CERTIFICATE_DESIGN;
  }

  try {
    const raw = localStorage.getItem(WINNER_CERTIFICATE_TEMPLATE_STORAGE_KEY);
    if (!raw) return DEFAULT_WINNER_CERTIFICATE_DESIGN;
    const parsed = JSON.parse(raw);
    if (parsed && Array.isArray(parsed.elements) && parsed.elements.length > 0) {
      return parsed;
    }
  } catch (err) {
    console.warn("[certificate-store] Failed to read winner certificate template:", err);
  }

  return DEFAULT_WINNER_CERTIFICATE_DESIGN;
}

export function saveWinnerCertificateDesign(design: CertificateDesignData): void {
  if (typeof window === "undefined") return;

  try {
    localStorage.setItem(WINNER_CERTIFICATE_TEMPLATE_STORAGE_KEY, JSON.stringify(design));
    window.dispatchEvent(
      new CustomEvent(CERTIFICATE_TEMPLATE_EVENT, {
        detail: { variant: "winner", design },
      })
    );
  } catch (err) {
    console.error("[certificate-store] Failed to persist winner certificate template:", err);
  }
}

/**
 * Retrieve the active certificate design configuration.
 * Loads from localStorage when available on the client, or returns the default design.
 */
export function getActiveCertificateDesign(): CertificateDesignData {
  if (typeof window === "undefined") {
    return DEFAULT_CERTIFICATE_DESIGN;
  }

  try {
    const raw = localStorage.getItem(CERTIFICATE_TEMPLATE_STORAGE_KEY);
    if (!raw) return DEFAULT_CERTIFICATE_DESIGN;
    const parsed = JSON.parse(raw);
    if (parsed && Array.isArray(parsed.elements) && parsed.elements.length > 0) {
      return parsed;
    }
  } catch (err) {
    console.warn("[certificate-store] Failed to read certificate template from storage:", err);
  }

  return DEFAULT_CERTIFICATE_DESIGN;
}

/**
 * Save the active certificate design configuration.
 * Persists to browser localStorage and broadcasts a synchronization event to all listeners.
 */
export function saveActiveCertificateDesign(design: CertificateDesignData): void {
  if (typeof window === "undefined") return;

  try {
    localStorage.setItem(CERTIFICATE_TEMPLATE_STORAGE_KEY, JSON.stringify(design));
    window.dispatchEvent(
      new CustomEvent(CERTIFICATE_TEMPLATE_EVENT, {
        detail: { variant: "participation", design },
      })
    );
  } catch (err) {
    console.error("[certificate-store] Failed to persist certificate template:", err);
  }
}

/**
 * Subscribe to active certificate design updates across the application.
 */
export function subscribeToActiveCertificateDesign(
  callback: (design: CertificateDesignData) => void
): () => void {
  if (typeof window === "undefined") return () => {};

  const handleUpdate = (e: Event) => {
    const customEvent = e as CustomEvent<
      CertificateDesignData | { variant: "participation" | "winner"; design: CertificateDesignData }
    >;
    const detail = customEvent.detail;
    if (detail && typeof detail === "object" && "variant" in detail && "design" in detail) {
      if (detail.variant === "participation") {
        callback(detail.design);
      }
      return;
    }
    if (detail) {
      callback(detail as CertificateDesignData);
    } else {
      callback(getActiveCertificateDesign());
    }
  };

  const handleStorage = (e: StorageEvent) => {
    if (e.key === CERTIFICATE_TEMPLATE_STORAGE_KEY) {
      callback(getActiveCertificateDesign());
    }
  };

  window.addEventListener(CERTIFICATE_TEMPLATE_EVENT, handleUpdate);
  window.addEventListener("storage", handleStorage);

  return () => {
    window.removeEventListener(CERTIFICATE_TEMPLATE_EVENT, handleUpdate);
    window.removeEventListener("storage", handleStorage);
  };
}
