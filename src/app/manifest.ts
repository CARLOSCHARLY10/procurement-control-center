import type { MetadataRoute } from "next";

/** Permite instalar la plataforma en el teléfono o el computador como una app (PWA). */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Procurement Control Center – Compras",
    short_name: "Compras",
    description: "Pide compras, aprueba y da seguimiento desde el teléfono.",
    lang: "es",
    start_url: "/",
    scope: "/",
    display: "standalone",
    orientation: "portrait",
    background_color: "#f8fafc",
    theme_color: "#1d4ed8",
    categories: ["business", "productivity"],
    icons: [
      { src: "/iconos/icono-192.png", sizes: "192x192", type: "image/png" },
      { src: "/iconos/icono-512.png", sizes: "512x512", type: "image/png" },
      { src: "/iconos/icono-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
    shortcuts: [
      { name: "Nueva solicitud", url: "/solicitudes/nueva", icons: [{ src: "/iconos/icono-192.png", sizes: "192x192" }] },
      { name: "Mis solicitudes", url: "/solicitudes", icons: [{ src: "/iconos/icono-192.png", sizes: "192x192" }] },
    ],
  };
}
