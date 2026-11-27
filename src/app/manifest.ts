import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Leé con Nico",
    short_name: "Nico",
    description: "Un compañero de lectura para chicos de 1º a 3º grado.",
    lang: "es-AR",
    start_url: "/",
    scope: "/",
    display: "standalone",
    orientation: "any",
    background_color: "#fff8ee",
    theme_color: "#fff8ee",
    // Íconos PNG para iOS/Android se suman en la etapa 4 (pulido para celular).
    icons: [{ src: "/icon.svg", sizes: "any", type: "image/svg+xml", purpose: "any" }],
  };
}
