// Genera .env.local a partir de la instancia LOCAL de Supabase (supabase status).
// Las claves locales son de desarrollo y no sirven fuera de tu máquina.
// Uso: npm run db:start && npm run env:local
import { execFileSync } from "node:child_process";
import { existsSync, writeFileSync } from "node:fs";

const salida = execFileSync("npx", ["supabase", "status", "-o", "json"], { encoding: "utf8" });
const estado = JSON.parse(salida.slice(salida.indexOf("{")));

if (existsSync(".env.local") && !process.argv.includes("--forzar")) {
  console.log(".env.local ya existe. Usá `npm run env:local -- --forzar` para pisarlo.");
  process.exit(0);
}

const contenido = [
  "# Generado por scripts/env-local.mjs para Supabase LOCAL. No commitear.",
  `SUPABASE_URL=${estado.API_URL}`,
  `SUPABASE_PUBLISHABLE_KEY=${estado.PUBLISHABLE_KEY ?? estado.ANON_KEY}`,
  "",
  "# Solo para los tests de RLS (conexión directa a la base local).",
  `SUPABASE_DB_URL=${estado.DB_URL}`,
  `MAILPIT_URL=${estado.MAILPIT_URL ?? "http://127.0.0.1:54324"}`,
  "",
].join("\n");

writeFileSync(".env.local", contenido, { mode: 0o600 });
console.log("Listo: .env.local creado para Supabase local.");
