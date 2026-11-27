import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { BLOQUEADO, borrarUsuarios, como, comoAdmin, crearPool, crearUsuario, type Pool } from "./ayudantes";

/**
 * Escenario: dos familias (A y B), cada una con un chico, una sesión, una página,
 * una palabra y un audio. Se verifica que cada adulto ve y toca SOLO lo suyo, y
 * que un visitante anónimo no ve nada.
 */

const TABLAS = ["familias", "chicos", "sesiones", "paginas", "palabras", "audios"] as const;

interface Familia {
  usuario: string;
  chico: string;
  sesion: string;
  pagina: string;
  palabra: string;
  audio: string;
}

let pool: Pool;
let A: Familia;
let B: Familia;

async function armarFamilia(pool: Pool): Promise<Familia> {
  const usuario = await crearUsuario(pool);
  const [chico] = await comoAdmin<{ id: string }>(
    pool,
    "insert into chicos (familia_id, apodo, grado) values ($1, 'Juli', 2) returning id",
    [usuario],
  );
  const [sesion] = await comoAdmin<{ id: string }>(
    pool,
    "insert into sesiones (chico_id, dispositivo) values ($1, 'tablet') returning id",
    [chico!.id],
  );
  const [pagina] = await comoAdmin<{ id: string }>(
    pool,
    `insert into paginas (sesion_id, texto_detectado) values ($1, '[{"numero":1,"texto":"El sapo salta."}]') returning id`,
    [sesion!.id],
  );
  const [palabra] = await comoAdmin<{ id: string }>(
    pool,
    "insert into palabras (pagina_id, posicion, palabra) values ($1, 0, 'sapo') returning id",
    [pagina!.id],
  );
  const [audio] = await comoAdmin<{ id: string }>(
    pool,
    "insert into audios (sesion_id, url) values ($1, 'audios/x.webm') returning id",
    [sesion!.id],
  );
  return {
    usuario,
    chico: chico!.id,
    sesion: sesion!.id,
    pagina: pagina!.id,
    palabra: palabra!.id,
    audio: audio!.id,
  };
}

beforeAll(async () => {
  pool = crearPool();
  A = await armarFamilia(pool);
  B = await armarFamilia(pool);
});

afterAll(async () => {
  await borrarUsuarios(pool, [A.usuario, B.usuario]);
  await pool.end();
});

const idDe = (f: Familia, tabla: (typeof TABLAS)[number]) =>
  ({
    familias: f.usuario,
    chicos: f.chico,
    sesiones: f.sesion,
    paginas: f.pagina,
    palabras: f.palabra,
    audios: f.audio,
  })[tabla];

describe("configuración de RLS", () => {
  it("todas las tablas públicas tienen RLS activado y forzado", async () => {
    const filas = await comoAdmin<{ relname: string; relrowsecurity: boolean; relforcerowsecurity: boolean }>(
      pool,
      `select c.relname, c.relrowsecurity, c.relforcerowsecurity
       from pg_class c join pg_namespace n on n.oid = c.relnamespace
       where n.nspname = 'public' and c.relkind = 'r'`,
    );
    expect(filas.map((f) => f.relname).sort()).toEqual([...TABLAS].sort());
    for (const f of filas) {
      expect(f.relrowsecurity, `${f.relname} sin RLS`).toBe(true);
      expect(f.relforcerowsecurity, `${f.relname} sin FORCE RLS`).toBe(true);
    }
  });

  it("al crear un usuario se crea su familia con el email", async () => {
    const [familia] = await comoAdmin<{ email_adulto: string }>(
      pool,
      "select email_adulto from familias where id = $1",
      [A.usuario],
    );
    expect(familia?.email_adulto).toMatch(/@ejemplo\.test$/);
  });
});

describe.each(TABLAS)("tabla %s", (tabla) => {
  it("el adulto A ve exactamente su fila", async () => {
    const r = await como(pool, { tipo: "usuario", id: A.usuario }, `select id from ${tabla}`);
    expect(r.error).toBeUndefined();
    expect(r.filas.map((f) => f.id)).toEqual([idDe(A, tabla)]);
  });

  it("el adulto A no puede leer la fila de B ni buscándola por id", async () => {
    const r = await como(pool, { tipo: "usuario", id: A.usuario }, `select id from ${tabla} where id = $1`, [
      idDe(B, tabla),
    ]);
    expect(r.filas).toHaveLength(0);
  });

  it("un visitante anónimo no puede leer nada", async () => {
    const r = await como(pool, { tipo: "anon" }, `select id from ${tabla}`);
    expect(r.error?.code).toBe("42501");
  });

  if (tabla !== "familias") {
    it("el adulto A no puede borrar la fila de B", async () => {
      const r = await como(pool, { tipo: "usuario", id: A.usuario }, `delete from ${tabla} where id = $1`, [
        idDe(B, tabla),
      ]);
      expect(r.cantidad).toBe(0);
      const [sigue] = await comoAdmin(pool, `select 1 from ${tabla} where id = $1`, [idDe(B, tabla)]);
      expect(sigue).toBeDefined();
    });

    it("el adulto A puede borrar su propia fila", async () => {
      const r = await como(pool, { tipo: "usuario", id: A.usuario }, `delete from ${tabla} where id = $1`, [
        idDe(A, tabla),
      ]);
      expect(r.error).toBeUndefined();
      expect(r.cantidad).toBe(1);
    });

    it("un visitante anónimo no puede borrar", async () => {
      const r = await como(pool, { tipo: "anon" }, `delete from ${tabla}`);
      expect(BLOQUEADO).toContain(r.error?.code);
    });
  }
});

describe("escrituras cruzadas entre familias", () => {
  const comoA = (sql: string, params: unknown[] = []) =>
    como(pool, { tipo: "usuario", id: A.usuario }, sql, params);

  it("A no puede crear un chico en la familia de B", async () => {
    const r = await comoA("insert into chicos (familia_id, apodo, grado) values ($1, 'Intruso', 1)", [
      B.usuario,
    ]);
    expect(BLOQUEADO).toContain(r.error?.code);
  });

  it("A puede crear un chico en su propia familia", async () => {
    const r = await comoA("insert into chicos (familia_id, apodo, grado) values ($1, 'Lu', 1) returning id", [
      A.usuario,
    ]);
    expect(r.error).toBeUndefined();
    expect(r.cantidad).toBe(1);
  });

  it("A no puede pasar su chico a la familia de B", async () => {
    const r = await comoA("update chicos set familia_id = $1 where id = $2", [B.usuario, A.chico]);
    expect(BLOQUEADO).toContain(r.error?.code);
  });

  it("A no puede modificar el chico de B", async () => {
    const r = await comoA("update chicos set apodo = 'Hackeado' where id = $1", [B.chico]);
    expect(r.cantidad).toBe(0);
  });

  it("A no puede crear una sesión para el chico de B", async () => {
    const r = await comoA("insert into sesiones (chico_id) values ($1)", [B.chico]);
    expect(BLOQUEADO).toContain(r.error?.code);
  });

  it("A no puede mover su sesión al chico de B", async () => {
    const r = await comoA("update sesiones set chico_id = $1 where id = $2", [B.chico, A.sesion]);
    expect(BLOQUEADO).toContain(r.error?.code);
  });

  it("A no puede agregar páginas a una sesión de B", async () => {
    const r = await comoA("insert into paginas (sesion_id) values ($1)", [B.sesion]);
    expect(BLOQUEADO).toContain(r.error?.code);
  });

  it("A no puede agregar palabras a una página de B", async () => {
    const r = await comoA("insert into palabras (pagina_id, posicion, palabra) values ($1, 5, 'hola')", [
      B.pagina,
    ]);
    expect(BLOQUEADO).toContain(r.error?.code);
  });

  it("A no puede cambiar el estado de las palabras de B", async () => {
    const r = await comoA("update palabras set estado = 'leida' where id = $1", [B.palabra]);
    expect(r.cantidad).toBe(0);
  });

  it("A no puede registrar audios en una sesión de B", async () => {
    const r = await comoA("insert into audios (sesion_id, url) values ($1, 'x')", [B.sesion]);
    expect(BLOQUEADO).toContain(r.error?.code);
  });

  it("A no puede alargar la vida de un audio más allá de 30 días", async () => {
    const r = await comoA("update audios set borrar_en = now() + interval '90 days' where id = $1", [
      A.audio,
    ]);
    expect(r.error?.code).toBe("23514"); // check_violation
  });
});

describe("tabla familias: permisos por columna", () => {
  const comoA = (sql: string, params: unknown[] = []) =>
    como(pool, { tipo: "usuario", id: A.usuario }, sql, params);

  it("A puede guardar su consentimiento", async () => {
    const r = await comoA(
      "update familias set consentimiento_version = 'v1', consentimiento_fecha = now() where id = $1",
      [A.usuario],
    );
    expect(r.error).toBeUndefined();
    expect(r.cantidad).toBe(1);
  });

  it("A no puede modificar la familia de B", async () => {
    const r = await comoA("update familias set pais = 'UY' where id = $1", [B.usuario]);
    expect(r.cantidad).toBe(0);
  });

  it("A no puede cambiar su email ni su id directamente", async () => {
    const email = await comoA("update familias set email_adulto = 'otro@x.com' where id = $1", [A.usuario]);
    expect(email.error?.code).toBe("42501");
    const id = await comoA("update familias set id = $1 where id = $2", [B.usuario, A.usuario]);
    expect(id.error?.code).toBe("42501");
  });

  it("A no puede crear ni borrar familias", async () => {
    const alta = await comoA("insert into familias (id, email_adulto) values (gen_random_uuid(), 'x@x.com')");
    expect(alta.error?.code).toBe("42501");
    const baja = await comoA("delete from familias where id = $1", [A.usuario]);
    expect(baja.error?.code).toBe("42501");
  });
});

describe("funciones auxiliares", () => {
  it("no filtran datos de otras familias aunque se llamen directo", async () => {
    const r = await como(pool, { tipo: "usuario", id: A.usuario }, "select private.es_mi_chico($1) as mio", [
      B.chico,
    ]);
    expect(r.filas[0]?.mio).toBe(false);
  });

  it("anon no puede ejecutarlas", async () => {
    const r = await como(pool, { tipo: "anon" }, "select private.es_mi_chico($1)", [A.chico]);
    expect(r.error?.code).toBe("42501");
  });
});
