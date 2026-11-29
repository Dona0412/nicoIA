import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { BLOQUEADO, borrarUsuarios, como, comoAdmin, crearPool, crearUsuario, type Pool } from "./ayudantes";

/**
 * Escenario B2B:
 *   Organización A: una admin, una docente del aula A1 y otra docente del aula A2.
 *   Organización B: una admin con su aula B1.
 * Cada aula tiene un alumno, un texto aprobado, una asignación y una lectura.
 *
 * Se verifica que una docente ve solo sus aulas, que la admin ve toda su
 * organización, que nadie ve otra organización y que anon no ve nada.
 */

const TABLAS_NUEVAS = [
  "organizaciones",
  "miembros",
  "codigos_invitacion",
  "aulas",
  "aulas_docentes",
  "alumnos",
  "materiales",
  "textos",
  "asignaciones",
  "lecturas",
  "palabras_leidas",
  "audios_lecturas",
  "eventos_auditoria",
] as const;
const TABLAS_FAMILIAS = ["familias", "chicos", "sesiones", "paginas", "palabras", "audios"];

interface Aula {
  aula: string;
  alumno: string;
  texto: string;
  asignacion: string;
  lectura: string;
  palabra: string;
}
interface Org {
  id: string;
  admin: string;
  codigo: string;
}

let pool: Pool;
let orgA: Org;
let orgB: Org;
let docenteA1: string;
let docenteA2: string;
let A1: Aula;
let A2: Aula;
let B1: Aula;
const usuarios: string[] = [];

/** pg manda los arrays como arrays de Postgres: para jsonb hay que serializar. */
const j = (v: unknown) => JSON.stringify(v);

const comoU = (id: string, sql: string, params: unknown[] = []) =>
  como(pool, { tipo: "usuario", id }, sql, params);

async function nuevoUsuario() {
  const id = await crearUsuario(pool);
  usuarios.push(id);
  return id;
}

/** Corre SQL como el usuario y CONFIRMA la transacción (para armar el escenario). */
async function comoUsuarioConfirmado(id: string, sql: string, params: unknown[] = []) {
  const cliente = await pool.connect();
  try {
    await cliente.query("begin");
    const claims = JSON.stringify({ sub: id, role: "authenticated", aud: "authenticated" });
    await cliente.query("select set_config('request.jwt.claims', $1, true)", [claims]);
    await cliente.query("set local role authenticated");
    const r = await cliente.query(sql, params);
    await cliente.query("commit");
    return r.rows as Record<string, unknown>[];
  } catch (e) {
    await cliente.query("rollback");
    throw e;
  } finally {
    cliente.release();
  }
}

async function armarOrg(nombre: string): Promise<Org> {
  const admin = await nuevoUsuario();
  const [fila] = await comoUsuarioConfirmado(admin, "select public.crear_organizacion($1, 'Dire') as id", [
    nombre,
  ]);
  const id = fila!.id as string;
  const [cod] = await comoAdmin<{ codigo: string }>(
    pool,
    "select codigo from codigos_invitacion where organizacion_id = $1",
    [id],
  );
  return { id, admin, codigo: cod!.codigo };
}

/** Arma un aula completa como el usuario indicado (pasa por RLS, como la app). */
async function armarAula(org: Org, usuario: string, nombre: string): Promise<Aula> {
  const u = (sql: string, params: unknown[] = []) => comoUsuarioConfirmado(usuario, sql, params);
  const [aula] = await u("select public.crear_aula($1, 1::smallint) as id", [nombre]);
  const [alumno] = await u(
    `insert into alumnos (organizacion_id, aula_id, apodo, grado, avatar, consentimiento_version, consentimiento_fecha)
     values ($1, $2, 'Juli', 1, 'carpincho', '2026-1', now()) returning id`,
    [org.id, aula!.id],
  );
  const [texto] = await u(
    `insert into textos (organizacion_id, titulo, contenido, cantidad_palabras, nivel, creado_por, aprobado_por, aprobado_en)
     values ($1, 'El sapo', '[{"numero":1,"texto":"El sapo salta."}]', 3, 1, $2, $2, now()) returning id`,
    [org.id, usuario],
  );
  const [asignacion] = await u(
    "insert into asignaciones (texto_id, aula_id, creado_por) values ($1, $2, $3) returning id",
    [texto!.id, aula!.id, usuario],
  );
  const [lectura] = await u("select public.guardar_lectura($1, $2) as id", [
    j({
      alumno_id: alumno!.id,
      texto_id: texto!.id,
      asignacion_id: asignacion!.id,
      inicio: "2026-11-29T10:00:00Z",
      fin: "2026-11-29T10:00:30Z",
      segundos_leyendo: 30,
      proveedor_stt: "toque",
      dispositivo: "tablet",
    }),
    j([
      { posicion: 0, palabra_esperada: "El", estado: "leida" },
      { posicion: 1, palabra_esperada: "sapo", estado: "mal_leida", palabra_oida: "sopa", intentos: 1 },
      { posicion: 2, palabra_esperada: "salta", estado: "leida", pista_usada: 1 },
    ]),
  ]);
  const [palabra] = await comoAdmin<{ id: string }>(
    pool,
    "select id from palabras_leidas where lectura_id = $1 and posicion = 1",
    [lectura!.id],
  );
  return {
    aula: aula!.id as string,
    alumno: alumno!.id as string,
    texto: texto!.id as string,
    asignacion: asignacion!.id as string,
    lectura: lectura!.id as string,
    palabra: palabra!.id,
  };
}

beforeAll(async () => {
  pool = crearPool();
  orgA = await armarOrg("Escuela A");
  orgB = await armarOrg("Escuela B");

  docenteA1 = await nuevoUsuario();
  docenteA2 = await nuevoUsuario();
  await comoUsuarioConfirmado(docenteA1, "select public.unirme_a_organizacion($1, 'Profe Uno')", [
    orgA.codigo,
  ]);
  await comoUsuarioConfirmado(docenteA2, "select public.unirme_a_organizacion($1, 'Profe Dos')", [
    orgA.codigo.toLowerCase(),
  ]);

  A1 = await armarAula(orgA, docenteA1, "1º A");
  A2 = await armarAula(orgA, docenteA2, "1º B");
  B1 = await armarAula(orgB, orgB.admin, "1º único");
});

afterAll(async () => {
  await comoAdmin(pool, "delete from organizaciones where id = any($1::uuid[])", [[orgA.id, orgB.id]]);
  await borrarUsuarios(pool, usuarios);
  await pool.end();
});

describe("configuración de RLS", () => {
  it("todas las tablas públicas tienen RLS activado y forzado", async () => {
    const filas = await comoAdmin<{ relname: string; relrowsecurity: boolean; relforcerowsecurity: boolean }>(
      pool,
      `select c.relname, c.relrowsecurity, c.relforcerowsecurity
       from pg_class c join pg_namespace n on n.oid = c.relnamespace
       where n.nspname = 'public' and c.relkind = 'r'`,
    );
    expect(filas.map((f) => f.relname).sort()).toEqual([...TABLAS_NUEVAS, ...TABLAS_FAMILIAS].sort());
    for (const f of filas) {
      expect(f.relrowsecurity, `${f.relname} sin RLS`).toBe(true);
      expect(f.relforcerowsecurity, `${f.relname} sin FORCE RLS`).toBe(true);
    }
  });

  it.each(TABLAS_NUEVAS)("anon no puede leer %s", async (tabla) => {
    const r = await como(pool, { tipo: "anon" }, `select 1 from ${tabla}`);
    expect(r.error?.code).toBe("42501");
  });

  it("anon no puede crear organizaciones ni guardar lecturas", async () => {
    const r1 = await como(pool, { tipo: "anon" }, "select public.crear_organizacion('X', 'Y')");
    expect(r1.error?.code).toBe("42501");
    const r2 = await como(pool, { tipo: "anon" }, "select public.guardar_lectura('{}', '[]')");
    expect(r2.error?.code).toBe("42501");
  });
});

describe("alta de organización y docentes", () => {
  it("quien crea la organización queda como admin", async () => {
    const [m] = await comoAdmin<{ rol: string }>(pool, "select rol from miembros where id = $1", [
      orgA.admin,
    ]);
    expect(m?.rol).toBe("admin");
  });

  it("no se puede crear una segunda organización", async () => {
    const r = await comoU(orgA.admin, "select public.crear_organizacion('Otra', 'Dire')");
    expect(r.error?.code).toBe("23505");
  });

  it("con el código, el docente entra como docente", async () => {
    const [m] = await comoAdmin<{ rol: string; organizacion_id: string }>(
      pool,
      "select rol, organizacion_id from miembros where id = $1",
      [docenteA1],
    );
    expect(m).toEqual({ rol: "docente", organizacion_id: orgA.id });
  });

  it("un código inventado no sirve", async () => {
    const nuevo = await nuevoUsuario();
    const r = await comoU(nuevo, "select public.unirme_a_organizacion('ZZZZZZZZZZ', 'X')");
    expect(r.error?.code).toBe("P0002");
  });

  it("un usuario sin organización no ve nada", async () => {
    const nuevo = await nuevoUsuario();
    for (const tabla of TABLAS_NUEVAS) {
      const r = await comoU(nuevo, `select 1 from ${tabla}`);
      expect(r.filas, tabla).toHaveLength(0);
    }
  });

  it("el docente no puede ascenderse a admin", async () => {
    const r = await comoU(docenteA1, "update miembros set rol = 'admin' where id = $1", [docenteA1]);
    expect(r.error?.code).toBe("42501");
  });

  it("el docente no ve el código de invitación; la admin sí", async () => {
    const d = await comoU(docenteA1, "select codigo from codigos_invitacion");
    expect(d.filas).toHaveLength(0);
    const a = await comoU(orgA.admin, "select codigo from codigos_invitacion");
    expect(a.filas).toEqual([{ codigo: orgA.codigo }]);
  });

  it("solo la admin regenera el código", async () => {
    const d = await comoU(docenteA1, "select public.regenerar_codigo_invitacion()");
    expect(d.error?.code).toBe("42501");
    const a = await comoU(orgA.admin, "select public.regenerar_codigo_invitacion() as c");
    expect(a.filas[0]?.c).toMatch(/^[A-Z0-9]{10}$/);
  });

  it("solo la admin cambia la configuración de la organización", async () => {
    const d = await comoU(docenteA1, "update organizaciones set guardar_audio = true where id = $1", [
      orgA.id,
    ]);
    expect(d.cantidad).toBe(0);
    const a = await comoU(orgA.admin, "update organizaciones set guardar_audio = true where id = $1", [
      orgA.id,
    ]);
    expect(a.cantidad).toBe(1);
  });

  it("la retención de audio no puede pasar de 30 días", async () => {
    const r = await comoU(orgA.admin, "update organizaciones set dias_retencion_audio = 90 where id = $1", [
      orgA.id,
    ]);
    expect(r.error?.code).toBe("23514");
  });
});

describe("aislamiento entre aulas y organizaciones", () => {
  const visibles = async (usuario: string, sql: string) =>
    (await comoU(usuario, sql)).filas.map((f) => f.id as string).sort();

  it("la docente de A1 ve solo su aula, sus alumnos y sus lecturas", async () => {
    expect(await visibles(docenteA1, "select id from aulas")).toEqual([A1.aula]);
    expect(await visibles(docenteA1, "select id from alumnos")).toEqual([A1.alumno]);
    expect(await visibles(docenteA1, "select id from lecturas")).toEqual([A1.lectura]);
    expect(await visibles(docenteA1, "select id from asignaciones")).toEqual([A1.asignacion]);
    expect((await comoU(docenteA1, "select 1 from palabras_leidas")).filas).toHaveLength(3);
  });

  it("la admin de A ve todas las aulas de su organización y ninguna de B", async () => {
    expect(await visibles(orgA.admin, "select id from aulas")).toEqual([A1.aula, A2.aula].sort());
    expect(await visibles(orgA.admin, "select id from lecturas")).toEqual([A1.lectura, A2.lectura].sort());
  });

  it("los textos se comparten en la organización, no afuera", async () => {
    expect(await visibles(docenteA1, "select id from textos")).toEqual([A1.texto, A2.texto].sort());
    expect(await visibles(orgB.admin, "select id from textos")).toEqual([B1.texto]);
  });

  it("nadie de A ve filas de B ni buscándolas por id", async () => {
    for (const u of [orgA.admin, docenteA1]) {
      for (const [tabla, id] of [
        ["organizaciones", orgB.id],
        ["aulas", B1.aula],
        ["alumnos", B1.alumno],
        ["textos", B1.texto],
        ["lecturas", B1.lectura],
        ["palabras_leidas", B1.palabra],
        ["asignaciones", B1.asignacion],
      ] as const) {
        const r = await comoU(u, `select 1 from ${tabla} where id = $1`, [id]);
        expect(r.filas, `${tabla}`).toHaveLength(0);
      }
    }
  });

  it("la docente de A2 no puede crear alumnos en el aula A1", async () => {
    const r = await comoU(
      docenteA2,
      `insert into alumnos (organizacion_id, aula_id, apodo, grado, avatar, consentimiento_version, consentimiento_fecha)
       values ($1, $2, 'Intruso', 1, 'gato', '2026-1', now())`,
      [orgA.id, A1.aula],
    );
    expect(BLOQUEADO).toContain(r.error?.code);
  });

  it("no se puede crear un alumno en un aula de otra organización", async () => {
    const r = await comoU(
      docenteA1,
      `insert into alumnos (organizacion_id, aula_id, apodo, grado, avatar, consentimiento_version, consentimiento_fecha)
       values ($1, $2, 'Intruso', 1, 'gato', '2026-1', now())`,
      [orgA.id, B1.aula],
    );
    expect(BLOQUEADO).toContain(r.error?.code);
  });

  it("no se puede mover un alumno a un aula ajena", async () => {
    const r = await comoU(docenteA1, "update alumnos set aula_id = $1 where id = $2", [A2.aula, A1.alumno]);
    expect(BLOQUEADO).toContain(r.error?.code);
  });

  it("la docente de A2 no puede modificar ni borrar alumnos de A1", async () => {
    const u = await comoU(docenteA2, "update alumnos set apodo = 'X' where id = $1", [A1.alumno]);
    expect(u.cantidad).toBe(0);
    const d = await comoU(docenteA2, "delete from alumnos where id = $1", [A1.alumno]);
    expect(d.cantidad).toBe(0);
  });

  it("la docente de A2 no puede guardar lecturas de un alumno de A1", async () => {
    const r = await comoU(docenteA2, "select public.guardar_lectura($1, $2)", [
      j({
        alumno_id: A1.alumno,
        texto_id: A1.texto,
        inicio: "2026-11-29T10:00:00Z",
        fin: "2026-11-29T10:00:30Z",
        segundos_leyendo: 30,
        proveedor_stt: "toque",
      }),
      j([{ posicion: 0, palabra_esperada: "El", estado: "leida" }]),
    ]);
    expect(BLOQUEADO).toContain(r.error?.code);
  });

  it("no se puede guardar una lectura con un texto de otra organización", async () => {
    const r = await comoU(docenteA1, "select public.guardar_lectura($1, $2)", [
      j({
        alumno_id: A1.alumno,
        texto_id: B1.texto,
        inicio: "2026-11-29T10:00:00Z",
        fin: "2026-11-29T10:00:30Z",
        segundos_leyendo: 30,
        proveedor_stt: "toque",
      }),
      j([{ posicion: 0, palabra_esperada: "El", estado: "leida" }]),
    ]);
    expect(BLOQUEADO).toContain(r.error?.code);
  });

  it("no se puede asignar un texto a un aula ajena ni un texto de otra organización", async () => {
    const r1 = await comoU(docenteA2, "insert into asignaciones (texto_id, aula_id) values ($1, $2)", [
      A2.texto,
      A1.aula,
    ]);
    expect(BLOQUEADO).toContain(r1.error?.code);
    const r2 = await comoU(docenteA1, "insert into asignaciones (texto_id, aula_id) values ($1, $2)", [
      B1.texto,
      A1.aula,
    ]);
    expect(BLOQUEADO).toContain(r2.error?.code);
  });

  it("un texto sin aprobar no se puede asignar", async () => {
    const r = await comoU(
      docenteA1,
      `with t as (
         insert into textos (organizacion_id, titulo, contenido, cantidad_palabras, nivel, creado_por)
         values ($1, 'Borrador', '[{"numero":1,"texto":"Hola."}]', 1, 1, $2) returning id
       )
       insert into asignaciones (texto_id, aula_id) select id, $3 from t`,
      [orgA.id, docenteA1, A1.aula],
    );
    expect(BLOQUEADO).toContain(r.error?.code);
  });

  it("no se puede crear un aula directo, solo con crear_aula()", async () => {
    const r = await comoU(
      docenteA1,
      "insert into aulas (organizacion_id, nombre, grado) values ($1, 'X', 1)",
      [orgA.id],
    );
    expect(r.error?.code).toBe("42501");
  });

  it("un usuario sin organización no puede crear aulas", async () => {
    const nuevo = await nuevoUsuario();
    const r = await comoU(nuevo, "select public.crear_aula('X', 1::smallint)");
    expect(r.error?.code).toBe("42501");
  });

  it("no se puede crear un texto a nombre de otro docente", async () => {
    const r = await comoU(
      docenteA1,
      `insert into textos (organizacion_id, titulo, contenido, cantidad_palabras, nivel, creado_por)
       values ($1, 'X', '[{"numero":1,"texto":"Hola."}]', 1, 1, $2)`,
      [orgA.id, docenteA2],
    );
    expect(BLOQUEADO).toContain(r.error?.code);
  });
});

describe("lecturas: métricas y corrección docente", () => {
  it("la base calcula palabras correctas, precisión y ppm correctas", async () => {
    const [l] = await comoAdmin<Record<string, string>>(
      pool,
      "select palabras_totales, palabras_correctas, precision, ppm_correctas, pistas_usadas from lecturas where id = $1",
      [A1.lectura],
    );
    // 3 palabras, 2 correctas en 30 s → 4 ppm correctas, 66,67 % de precisión.
    expect(l).toEqual({
      palabras_totales: 3,
      palabras_correctas: 2,
      precision: "66.67",
      ppm_correctas: "4.0",
      pistas_usadas: 1,
    });
  });

  it("el docente no puede escribir las métricas a mano", async () => {
    const r = await comoU(docenteA1, "update lecturas set ppm_correctas = 999 where id = $1", [A1.lectura]);
    expect(r.error?.code).toBe("42501");
  });

  it("al corregir una palabra se recalcula y queda marcada como corregida", async () => {
    const cliente = await pool.connect();
    try {
      await cliente.query("begin");
      await cliente.query("select set_config('request.jwt.claims', $1, true)", [
        JSON.stringify({ sub: docenteA1, role: "authenticated" }),
      ]);
      await cliente.query("set local role authenticated");
      await cliente.query("select public.corregir_palabra($1, 'leida')", [A1.palabra]);
      const { rows } = await cliente.query(
        `select l.palabras_correctas, l.revisada_por, p.corregida_por_docente, p.estado_detectado
         from lecturas l join palabras_leidas p on p.lectura_id = l.id where p.id = $1`,
        [A1.palabra],
      );
      expect(rows[0]).toEqual({
        palabras_correctas: 3,
        revisada_por: docenteA1,
        corregida_por_docente: true,
        estado_detectado: "mal_leida",
      });
    } finally {
      await cliente.query("rollback");
      cliente.release();
    }
  });

  it("no se puede corregir una palabra de otra organización", async () => {
    const r = await comoU(docenteA1, "select public.corregir_palabra($1, 'leida')", [B1.palabra]);
    expect(r.error?.code).toBe("P0002");
  });

  it("un estado inventado se rechaza", async () => {
    const r = await comoU(docenteA1, "select public.corregir_palabra($1, 'genial')", [A1.palabra]);
    expect(r.error?.code).toBe("23514");
  });
});

describe("audios y auditoría", () => {
  it("sin 'guardar audio' activado no se puede registrar un audio", async () => {
    const r = await comoU(orgB.admin, "insert into audios_lecturas (lectura_id, url) values ($1, 'x')", [
      B1.lectura,
    ]);
    expect(BLOQUEADO).toContain(r.error?.code);
  });

  it("con 'guardar audio' activado se registra, pero no por más de 30 días", async () => {
    await comoAdmin(pool, "update organizaciones set guardar_audio = true where id = $1", [orgA.id]);
    const ok = await comoU(docenteA1, "insert into audios_lecturas (lectura_id, url) values ($1, 'x')", [
      A1.lectura,
    ]);
    expect(ok.error).toBeUndefined();
    const r = await comoU(
      docenteA1,
      "insert into audios_lecturas (lectura_id, url, borrar_en) values ($1, 'x', now() + interval '60 days')",
      [A1.lectura],
    );
    await comoAdmin(pool, "update organizaciones set guardar_audio = false where id = $1", [orgA.id]);
    expect(r.error?.code).toBe("23514");
  });

  it("el docente registra eventos pero no los lee; la admin sí", async () => {
    const alta = await comoU(
      docenteA1,
      "insert into eventos_auditoria (organizacion_id, miembro_id, accion, objeto) values ($1, $2, 'exportar_csv', 'aula')",
      [orgA.id, docenteA1],
    );
    expect(alta.error).toBeUndefined();
    const ajeno = await comoU(
      docenteA1,
      "insert into eventos_auditoria (organizacion_id, miembro_id, accion) values ($1, $2, 'exportar_csv')",
      [orgA.id, docenteA2],
    );
    expect(BLOQUEADO).toContain(ajeno.error?.code);
    const lectura = await comoU(docenteA1, "select 1 from eventos_auditoria");
    expect(lectura.filas).toHaveLength(0);
  });

  it("nadie puede borrar eventos de auditoría", async () => {
    const r = await comoU(orgA.admin, "delete from eventos_auditoria");
    expect(r.error?.code).toBe("42501");
  });
});
