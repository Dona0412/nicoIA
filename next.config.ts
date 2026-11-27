import type { NextConfig } from "next";
import { cabecerasFijas } from "./src/lib/seguridad/cabeceras";

const nextConfig: NextConfig = {
  // No anunciar el framework en las respuestas.
  poweredByHeader: false,
  reactStrictMode: true,
  // Nota: no usamos cacheComponents / Partial Prerendering porque son incompatibles
  // con la CSP basada en nonce (cada respuesta necesita un nonce nuevo).
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  async headers() {
    return [{ source: "/:path*", headers: [...cabecerasFijas] }];
  },
};

export default nextConfig;
