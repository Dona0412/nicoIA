import { randomUUID } from "node:crypto";
import pg from "pg";

/**
 * Ayudantes para probar Row Level Security directamente en Postgres.
 *
 * Nos conectamos como superusuario a la base LOCAL y, dentro de una transacción,
 * cambiamos al rol `authenticated` (o `anon`) con los mismos claims JWT que pone
 * Supabase. Así auth.uid() devuelve el usuario que queremos simular y las
 * políticas se evalúan igual que en producción.
 */

const urlBase = process.env.SUPABASE_DB_URL ?? "postgresql://postgres:postgres@127.0.0.1:54322/postgres";

if (!/@(127\.0\.0\.1|localhost)[:/]/.test(urlBase)) {
  // Protección: estos tests crean y borran usuarios. Nunca contra una base remota.
  throw new Error("Los tests de RLS solo corren contra Supabase local.");
}

export function crearPool() {
  return new pg.Pool({ connectionString: urlBase, max: 2 });
}

export type Pool = pg.Pool;

/** Crea un usuario en auth.users (el trigger crea su familia) y devuelve su id. */
export async function crearUsuario(pool: Pool, email = `test-${randomUUID()}@ejemplo.test`): Promise<string> {
  const id = randomUUID();
  await pool.query(
    `insert into auth.users (id, instance_id, aud, role, email, encrypted_password, email_confirmed_at, created_at, updated_at)
     values ($1, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', $2, '', now(), now(), now())`,
    [id, email],
  );
  return id;
}

export async function borrarUsuarios(pool: Pool, ids: string[]) {
  await pool.query("delete from auth.users where id = any($1::uuid[])", [ids]);
}

/** Inserta datos como superusuario (saltea RLS por ser dueño con BYPASSRLS). */
export async function comoAdmin<T>(pool: Pool, sql: string, params: unknown[] = []): Promise<T[]> {
  const r = await pool.query(sql, params);
  return r.rows as T[];
}

type Rol = { tipo: "usuario"; id: string } | { tipo: "anon" };

/**
 * Corre `sql` como el rol indicado dentro de una transacción que siempre se
 * deshace, así ningún test deja datos. Devuelve filas y cantidad afectada, o el
 * error de Postgres si la operación fue rechazada.
 */
export async function como(
  pool: Pool,
  rol: Rol,
  sql: string,
  params: unknown[] = [],
): Promise<{
  filas: Record<string, unknown>[];
  cantidad: number;
  error?: { code: string; message: string };
}> {
  const cliente = await pool.connect();
  try {
    await cliente.query("begin");
    if (rol.tipo === "usuario") {
      const claims = JSON.stringify({ sub: rol.id, role: "authenticated", aud: "authenticated" });
      await cliente.query("select set_config('request.jwt.claims', $1, true)", [claims]);
      await cliente.query("set local role authenticated");
    } else {
      await cliente.query("select set_config('request.jwt.claims', $1, true)", [
        JSON.stringify({ role: "anon" }),
      ]);
      await cliente.query("set local role anon");
    }
    try {
      const r = await cliente.query(sql, params);
      return { filas: r.rows, cantidad: r.rowCount ?? 0 };
    } catch (e) {
      const err = e as { code?: string; message?: string };
      return { filas: [], cantidad: 0, error: { code: err.code ?? "?", message: err.message ?? "" } };
    }
  } finally {
    await cliente.query("rollback");
    cliente.release();
  }
}

/** Códigos de Postgres que indican que la operación fue bloqueada por permisos o RLS. */
export const BLOQUEADO = ["42501"]; // insufficient_privilege / new row violates row-level security policy
