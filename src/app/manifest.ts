import type { MetadataRoute } from "next";

// Lets students add the portal to their home screen. On iPhone this is required for device alerts
// (Safari only allows web push for sites added to the Home Screen).
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Mock Test Portal",
    short_name: "Mock Tests",
    description: "Mock tests for CAT, CMAT, NMAT and SNAP",
    start_url: "/exams",
    scope: "/",
    display: "standalone",
    background_color: "#F7F7F5",
    theme_color: "#1C1F23",
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
      { src: "/icons/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
