import { describe, expect, it } from "vitest";
import { cabecerasFijas, construirCsp, generarNonce } from "@/lib/seguridad/cabeceras";

function directivas(csp: string): Map<string, string[]> {
  return new Map(
    csp.split(";").map((d) => {
      const [nombre = "", ...valores] = d.trim().split(/\s+/);
      return [nombre, valores];
    }),
  );
}

describe("construirCsp", () => {
  const prod = directivas(construirCsp({ nonce: "abc123", esDesarrollo: false }));
  const dev = directivas(construirCsp({ nonce: "abc123", esDesarrollo: true }));

  it("usa nonce y strict-dynamic en scripts, sin unsafe-inline ni unsafe-eval en producción", () => {
    const script = prod.get("script-src");
    expect(script).toContain("'nonce-abc123'");
    expect(script).toContain("'strict-dynamic'");
    expect(script).not.toContain("'unsafe-inline'");
    expect(script).not.toContain("'unsafe-eval'");
  });

  it("no permite estilos inline en producción", () => {
    expect(prod.get("style-src")).toEqual(["'self'", "'nonce-abc123'"]);
  });

  it("bloquea objetos, iframes y que nos embeban", () => {
    expect(prod.get("object-src")).toEqual(["'none'"]);
    expect(prod.get("frame-ancestors")).toEqual(["'none'"]);
    expect(prod.get("frame-src")).toEqual(["'none'"]);
    expect(prod.get("base-uri")).toEqual(["'self'"]);
    expect(prod.get("form-action")).toEqual(["'self'"]);
  });

  it("solo se conecta con el propio origen en producción", () => {
    expect(prod.get("connect-src")).toEqual(["'self'"]);
    expect(prod.has("upgrade-insecure-requests")).toBe(true);
  });

  it("en desarrollo agrega solo lo que necesita Next.js", () => {
    expect(dev.get("script-src")).toContain("'unsafe-eval'");
    expect(dev.get("connect-src")).toContain("ws:");
    expect(dev.has("upgrade-insecure-requests")).toBe(false);
    const local = directivas(construirCsp({ nonce: "abc123", esDesarrollo: false, esHttpLocal: true }));
    expect(local.has("upgrade-insecure-requests")).toBe(false);
  });
});

describe("generarNonce", () => {
  it("genera valores en base64 de 128 bits y distintos cada vez", () => {
    const nonces = new Set(Array.from({ length: 200 }, generarNonce));
    expect(nonces.size).toBe(200);
    for (const n of nonces) expect(n).toMatch(/^[A-Za-z0-9+/]{22}==$/);
  });
});

describe("cabecerasFijas", () => {
  const mapa = new Map(cabecerasFijas.map((c) => [c.key, c.value]));

  it("incluye HSTS de al menos un año con subdominios", () => {
    const hsts = mapa.get("Strict-Transport-Security") ?? "";
    const maxAge = Number(/max-age=(\d+)/.exec(hsts)?.[1]);
    expect(maxAge).toBeGreaterThanOrEqual(31_536_000);
    expect(hsts).toContain("includeSubDomains");
  });

  it("incluye las protecciones básicas", () => {
    expect(mapa.get("X-Frame-Options")).toBe("DENY");
    expect(mapa.get("X-Content-Type-Options")).toBe("nosniff");
    expect(mapa.get("Referrer-Policy")).toBe("strict-origin-when-cross-origin");
  });

  it("permite cámara y micrófono solo en el propio origen", () => {
    const permisos = mapa.get("Permissions-Policy") ?? "";
    expect(permisos).toContain("camera=(self)");
    expect(permisos).toContain("microphone=(self)");
    expect(permisos).toContain("geolocation=()");
  });
});
