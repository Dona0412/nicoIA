import { expect, test } from "@playwright/test";
import { vigilarCsp } from "./ayudantes";

test.describe("cabeceras de seguridad", () => {
  test("la página de inicio responde con todas las cabeceras", async ({ request }) => {
    const r = await request.get("/");
    expect(r.status()).toBe(200);
    const h = r.headers();

    const csp = h["content-security-policy"] ?? "";
    expect(csp).toMatch(/script-src 'self' 'nonce-[A-Za-z0-9+/=]+' 'strict-dynamic'/);
    expect(csp).not.toContain("unsafe-eval");
    expect(csp).toContain("frame-ancestors 'none'");
    expect(csp).toContain("object-src 'none'");

    expect(h["strict-transport-security"]).toContain("max-age=63072000");
    expect(h["x-frame-options"]).toBe("DENY");
    expect(h["x-content-type-options"]).toBe("nosniff");
    expect(h["referrer-policy"]).toBe("strict-origin-when-cross-origin");
    expect(h["permissions-policy"]).toContain("camera=(self)");
    expect(h["permissions-policy"]).toContain("microphone=(self)");
    expect(h["x-powered-by"]).toBeUndefined();
  });

  test("cada respuesta trae un nonce distinto", async ({ request }) => {
    const nonce = async () =>
      /'nonce-([^']+)'/.exec((await request.get("/")).headers()["content-security-policy"] ?? "")?.[1];
    expect(await nonce()).not.toBe(await nonce());
  });

  test("la página funciona sin violar la CSP", async ({ page }) => {
    const violaciones = vigilarCsp(page);
    await page.goto("/docente/ingresar");
    // Si la hidratación funciona, el botón de modo cambia el formulario.
    await page.getByRole("button", { name: "Con contraseña" }).click();
    await expect(page.getByLabel("Tu contraseña")).toBeVisible();
    expect(violaciones).toEqual([]);
  });
});
