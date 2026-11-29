import { expect, type Page } from "@playwright/test";

const MAILPIT = process.env.MAILPIT_URL ?? "http://127.0.0.1:54324";

/** Email único por test, para no chocar con corridas anteriores. */
export function emailDePrueba(prefijo: string): string {
  return `${prefijo}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}@ejemplo.test`;
}

/**
 * Espera el último email que recibió `destinatario` en Mailpit (el buzón de prueba
 * de Supabase local) y devuelve el link a /auth/confirm que trae.
 */
export async function linkDelEmail(destinatario: string, asunto: RegExp): Promise<string> {
  let link: string | undefined;
  await expect
    .poll(
      async () => {
        const busqueda = await fetch(
          `${MAILPIT}/api/v1/search?query=${encodeURIComponent(`to:"${destinatario}"`)}`,
        );
        const { messages } = (await busqueda.json()) as { messages: { ID: string; Subject: string }[] };
        const mensaje = messages.find((m) => asunto.test(m.Subject));
        if (!mensaje) return undefined;
        const detalle = (await (await fetch(`${MAILPIT}/api/v1/message/${mensaje.ID}`)).json()) as {
          HTML: string;
        };
        link = /href="([^"]*\/auth\/confirm[^"]*)"/.exec(detalle.HTML)?.[1]?.replaceAll("&amp;", "&");
        return link;
      },
      { timeout: 15_000, message: `No llegó el email "${asunto}" a ${destinatario}` },
    )
    .toBeTruthy();
  return link!;
}

/** Junta las violaciones de CSP que reporte el navegador durante el test. */
export function vigilarCsp(page: Page): string[] {
  const violaciones: string[] = [];
  page.on("console", (msg) => {
    const texto = msg.text();
    if (/Content Security Policy|Refused to (load|execute|apply)/i.test(texto)) violaciones.push(texto);
  });
  return violaciones;
}

export async function registrar(page: Page, email: string, contrasena: string) {
  await page.goto("/docente/registro");
  await page.getByLabel("Tu email").fill(email);
  await page.getByLabel("Elegí una contraseña").fill(contrasena);
  await page.getByLabel("Repetí la contraseña").fill(contrasena);
  await page.getByLabel(/Soy mayor de edad/).check();
  await page.getByRole("button", { name: "Crear cuenta" }).click();
  await expect(page.getByRole("status")).toContainText("Te mandamos un email");
}
