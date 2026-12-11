"use client";

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";

interface ModalPortalProps {
  children: React.ReactNode;
}

/**
 * Renders overlays directly into document.body after hydration so parent CSS
 * containing blocks (such as container-type: inline-size or backdrop-filter)
 * cannot clip or constrain fixed backdrops below sticky headers or above the fold,
 * while remaining SSR and hydration-safe.
 */
export function ModalPortal({ children }: ModalPortalProps) {
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  if (!mounted || typeof document === "undefined") {
    return <>{children}</>;
  }

  return createPortal(children, document.body);
}
