import { defineConfig, devices } from "@playwright/test";

const puerto = 3000;

/**
 * Tests end-to-end contra el build de producción (así la CSP es la real, sin
 * 'unsafe-eval'). Necesitan Supabase local corriendo y .env.local (npm run env:local).
 */
export default defineConfig({
  testDir: "tests/e2e",
  fullyParallel: false,
  workers: 1,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [["github"], ["html", { open: "never" }]] : "list",
  use: {
    baseURL: `http://localhost:${puerto}`,
    trace: "retain-on-failure",
  },
  projects: [
    {
      name: "celular-chrome",
      // E2E_CANAL=chrome usa el Chrome instalado en la máquina en vez del de Playwright.
      use: {
        ...devices["Pixel 7"],
        ...(process.env.E2E_CANAL ? { channel: process.env.E2E_CANAL } : {}),
        // Cada navegador usa una "IP" distinta para no compartir el límite de intentos.
        extraHTTPHeaders: { "x-forwarded-for": "198.51.100.1" },
      },
    },
    // Safari de iOS es prioridad del producto.
    {
      name: "celular-safari",
      use: { ...devices["iPhone 14"], extraHTTPHeaders: { "x-forwarded-for": "198.51.100.2" } },
    },
  ],
  webServer: {
    command: `npm run start -- --port ${puerto}`,
    url: `http://localhost:${puerto}`,
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
  },
});
