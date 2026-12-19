import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "SketchHUB Event Operations",
    short_name: "SketchHUB",
    description: "Campus Event Operations, QR Attendance, Tickets & Certificates",
    start_url: "/events",
    display: "standalone",
    orientation: "portrait-primary",
    background_color: "#FFF9EF",
    theme_color: "#FFD600",
    icons: [
      {
        src: "/icons/icon-192.png",
        sizes: "192x192",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/icons/icon-512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/icons/icon-maskable-512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "maskable",
      },
    ],
  };
}
