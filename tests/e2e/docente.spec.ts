import { expect, test } from "@playwright/test";
import { emailDePrueba, linkDelEmail, registrar } from "./ayudantes";

const CONTRASENA = "Lectura2026ok";

test.describe("login del docente", () => {
  test("el panel está detrás del candado", async ({ page }) => {
    await page.goto("/docente");
    await expect(page).toHaveURL(/\/docente\/ingresar$/);
    await expect(page.getByRole("heading", { name: "Entrar como docente" })).toBeVisible();
  });

  test("el registro valida los datos con mensajes claros", async ({ page }) => {
    await page.goto("/docente/registro");
    await page.getByLabel("Tu email").fill("no-es-email");
    await page.getByLabel("Elegí una contraseña").fill("corta");
    await page.getByLabel("Repetí la contraseña").fill("otra");
    await page.getByRole("button", { name: "Crear cuenta" }).click();
    await expect(page.getByText("Revisá el email")).toBeVisible();
    await expect(page.getByText("al menos 10 caracteres", { exact: false }).last()).toBeVisible();
    await expect(page.getByText("Confirmá que sos mayor de edad y trabajás en educación.")).toBeVisible();
  });

  test("registro → confirmación por email → panel → salir → entrar con contraseña", async ({ page }) => {
    const email = emailDePrueba("registro");
    await registrar(page, email, CONTRASENA);

    // Sin confirmar el email no se puede entrar.
    await page.goto("/docente/ingresar");
    await page.getByRole("button", { name: "Con contraseña" }).click();
    await page.getByLabel("Tu email").fill(email);
    await page.getByLabel("Tu contraseña").fill(CONTRASENA);
    await page.getByRole("button", { name: "Entrar" }).click();
    await expect(page.locator("p[role=alert]")).toContainText("Todavía no confirmaste tu email");

    // Confirmar con el link del email.
    await page.goto(await linkDelEmail(email, /Confirmá tu email/));
    await expect(page).toHaveURL(/\/docente\/bienvenida$/);
    await expect(page.getByText(email)).toBeVisible();

    await page.getByRole("button", { name: "Salir" }).click();
    await expect(page).toHaveURL(/\/docente\/ingresar$/);

    // Entrar con contraseña.
    await page.getByRole("button", { name: "Con contraseña" }).click();
    await page.getByLabel("Tu email").fill(email);
    await page.getByLabel("Tu contraseña").fill(CONTRASENA);
    await page.getByRole("button", { name: "Entrar" }).click();
    await expect(page).toHaveURL(/\/docente\/bienvenida$/);
  });

  test("entrar con magic link", async ({ page }) => {
    const email = emailDePrueba("magic");
    await registrar(page, email, CONTRASENA);
    await page.goto(await linkDelEmail(email, /Confirmá tu email/));
    await page.getByRole("button", { name: "Salir" }).click();

    await page.getByLabel("Tu email").fill(email);
    await page.getByRole("button", { name: "Mandame el link" }).click();
    await expect(page.getByRole("status")).toContainText("te mandamos un link");

    const link = await linkDelEmail(email, /Tu link para entrar/);
    await page.goto(link);
    await expect(page).toHaveURL(/\/docente\/bienvenida$/);

    // Reusar el mismo link no funciona.
    await page.getByRole("button", { name: "Salir" }).click();
    await page.goto(link);
    await expect(page).toHaveURL(/\/docente\/ingresar\?error=link$/);
    await expect(page.locator("p[role=alert]")).toContainText("El link venció o ya se usó");
  });

  test("con un link inválido no entra", async ({ page }) => {
    await page.goto("/auth/confirm?token_hash=inventado1234567&type=email");
    await expect(page).toHaveURL(/error=link/);
  });

  test("el magic link no revela si un email está registrado", async ({ page }) => {
    await page.goto("/docente/ingresar");
    await page.getByLabel("Tu email").fill(emailDePrueba("no-existe"));
    await page.getByRole("button", { name: "Mandame el link" }).click();
    await expect(page.getByRole("status")).toContainText("Si ese email tiene una cuenta");
  });
});

test.describe("límite de intentos", () => {
  // IP propia para este test, así no comparte el contador con los demás.
  test.use({ extraHTTPHeaders: { "x-forwarded-for": `203.0.113.${Math.floor(Math.random() * 250) + 1}` } });

  test("después de 5 intentos por minuto pide esperar", async ({ page }) => {
    await page.goto("/docente/ingresar");
    await page.getByRole("button", { name: "Con contraseña" }).click();
    for (let i = 0; i < 5; i++) {
      await page.getByLabel("Tu email").fill("alguien@ejemplo.test");
      await page.getByLabel("Tu contraseña").fill("NoEsLaClave123");
      await page.getByRole("button", { name: "Entrar" }).click();
      await expect(page.locator("p[role=alert]")).toContainText("no son correctos");
    }
    await page.getByLabel("Tu contraseña").fill("NoEsLaClave123");
    await page.getByRole("button", { name: "Entrar" }).click();
    await expect(page.locator("p[role=alert]")).toContainText("Hiciste muchos intentos seguidos");
  });
});
