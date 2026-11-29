/**
 * Cabeceras de seguridad de la app.
 *
 * - La CSP se arma por request en el proxy, con un nonce nuevo cada vez.
 * - El resto de las cabeceras son fijas y se aplican desde next.config.ts a todas
 *   las rutas (incluidos los archivos estáticos).
 */

export interface OpcionesCsp {
  nonce: string;
  esDesarrollo: boolean;
  /**
   * La página se sirve por http://localhost (build de producción en los e2e).
   * Safari no exime a localhost de upgrade-insecure-requests: pediría los scripts
   * por https y la página nunca se hidrataría.
   */
  esHttpLocal?: boolean;
}

/** Content Security Policy estricta basada en nonce + 'strict-dynamic'. */
export function construirCsp({ nonce, esDesarrollo, esHttpLocal = false }: OpcionesCsp): string {
  const directivas: Record<string, string[]> = {
    "default-src": ["'self'"],
    // En desarrollo React necesita 'unsafe-eval' para reconstruir stacks de error.
    "script-src": [
      "'self'",
      `'nonce-${nonce}'`,
      "'strict-dynamic'",
      ...(esDesarrollo ? ["'unsafe-eval'"] : []),
    ],
    "style-src": ["'self'", esDesarrollo ? "'unsafe-inline'" : `'nonce-${nonce}'`],
    // blob: lo vamos a necesitar para previsualizar la foto de la página (etapa 1).
    "img-src": ["'self'", "blob:", "data:"],
    "font-src": ["'self'"],
    // El navegador solo habla con nuestro propio servidor. Cuando sumemos el
    // streaming de audio (etapa 1) se agrega acá el origen exacto del proveedor.
    "connect-src": ["'self'", ...(esDesarrollo ? ["ws:"] : [])],
    "media-src": ["'self'", "blob:"],
    "worker-src": ["'self'", "blob:"],
    "manifest-src": ["'self'"],
    "object-src": ["'none'"],
    "base-uri": ["'self'"],
    "form-action": ["'self'"],
    "frame-ancestors": ["'none'"],
    "frame-src": ["'none'"],
  };

  const partes = Object.entries(directivas).map(([nombre, valores]) => `${nombre} ${valores.join(" ")}`);
  if (!esDesarrollo && !esHttpLocal) partes.push("upgrade-insecure-requests");
  return partes.join("; ");
}

/** Genera un nonce impredecible (128 bits) en base64. */
export function generarNonce(): string {
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  return btoa(String.fromCharCode(...bytes));
}

/** Cabeceras fijas para todas las respuestas. */
export const cabecerasFijas: ReadonlyArray<{ key: string; value: string }> = [
  // 2 años, subdominios incluidos. Los navegadores la ignoran sobre http://localhost.
  { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains; preload" },
  // Equivalente viejo de frame-ancestors 'none', para navegadores que no lo entienden.
  { key: "X-Frame-Options", value: "DENY" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  {
    key: "Permissions-Policy",
    value: [
      "camera=(self)",
      "microphone=(self)",
      "geolocation=()",
      "payment=()",
      "usb=()",
      "bluetooth=()",
      "serial=()",
      "hid=()",
      "midi=()",
      "display-capture=()",
      "browsing-topics=()",
    ].join(", "),
  },
  { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
  { key: "Cross-Origin-Resource-Policy", value: "same-origin" },
  { key: "X-DNS-Prefetch-Control", value: "off" },
];
