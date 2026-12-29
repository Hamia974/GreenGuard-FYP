import type { MetadataRoute } from "next";

/**
 * Lets Green Guard be added to a phone's home screen as an app. On iPhone this is
 * also what makes Health buddy alerts possible: iOS only allows web push for a site
 * opened from the home screen, and only when it has a manifest like this one.
 */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Green Guard",
    short_name: "Green Guard",
    description: "AI-powered plant health monitoring and agricultural decision support system.",
    start_url: "/dashboard",
    scope: "/",
    display: "standalone",
    background_color: "#070d08",
    theme_color: "#070d08",
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
    ],
  };
}
