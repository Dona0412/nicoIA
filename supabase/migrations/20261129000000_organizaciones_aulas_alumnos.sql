-- =============================================================================
-- Nico Aula — MVP B2B: organizaciones, aulas, alumnos, textos y lecturas
--
-- Cambia la raíz del modelo: antes todo colgaba de una familia (un adulto);
-- ahora todo cuelga de una ORGANIZACIÓN (escuela, fundación, programa) y el
-- adulto es un MIEMBRO con rol (admin o docente).
--
-- Las tablas de familias de la etapa 0 se CONGELAN: quedan como están, con su
-- RLS, pero ya no se crean filas nuevas (se quita el trigger que creaba una
-- familia por cada usuario).
--
-- Principios (los mismos de la etapa 0):
--   * Datos mínimos del alumno: apodo, grado y avatar. Nunca apellido, DNI ni foto.
--   * RLS ACTIVADO y FORZADO en todas las tablas nuevas. "anon" no tiene permisos.
--   * Un docente ve solo sus aulas; un admin ve toda su organización; nadie ve
--     otra organización.
--   * Los chicos no tienen credenciales: la tablet en modo aula usa la sesión
--     del docente que la abrió.
-- =============================================================================

-- La etapa 0 creaba una familia por cada usuario nuevo. En el modelo B2B los
-- usuarios son docentes, así que dejamos de crear familias (sin borrar nada).
drop trigger if exists al_crear_usuario_crear_familia on auth.users;

-- -----------------------------------------------------------------------------
-- Tablas
-- -----------------------------------------------------------------------------

create table public.organizaciones (
  id uuid primary key default gen_random_uuid(),
  nombre text not null check (char_length(btrim(nombre)) between 2 and 80),
  pais char(2) not null default 'AR' check (pais ~ '^[A-Z]{2}$'),
  plan text not null default 'piloto' check (plan in ('piloto', 'anual')),
  -- El audio NO se guarda por defecto. Si la organización lo activa, se borra
  -- como máximo a los 30 días.
  guardar_audio boolean not null default false,
  dias_retencion_audio smallint not null default 30 check (dias_retencion_audio between 1 and 30),
  -- Versión vigente de la hoja de consentimiento que firman las familias.
  consentimiento_version text not null default '2026-1'
    check (char_length(btrim(consentimiento_version)) between 1 and 20),
  creado timestamptz not null default now()
);
comment on table public.organizaciones is 'Escuela, fundación o programa que contrata Nico. Raíz de RLS.';

create table public.miembros (
  id uuid primary key references auth.users (id) on delete cascade,
  organizacion_id uuid not null references public.organizaciones (id) on delete cascade,
  rol text not null check (rol in ('admin', 'docente')),
  nombre_visible text not null check (char_length(btrim(nombre_visible)) between 1 and 60),
  creado timestamptz not null default now()
);
comment on table public.miembros is 'Un adulto, un rol, una organización (MVP). id = auth.users.id.';

-- El código para sumarse a una organización lo ven solo sus admins.
create table public.codigos_invitacion (
  organizacion_id uuid primary key references public.organizaciones (id) on delete cascade,
  codigo text not null unique check (codigo ~ '^[A-Z0-9]{10}$'),
  creado timestamptz not null default now()
);

create table public.aulas (
  id uuid primary key default gen_random_uuid(),
  organizacion_id uuid not null references public.organizaciones (id) on delete cascade,
  nombre text not null check (char_length(btrim(nombre)) between 1 and 60),
  grado smallint not null check (grado between 1 and 3),
  anio_lectivo smallint not null default extract(year from now())::smallint
    check (anio_lectivo between 2024 and 2100),
  creado timestamptz not null default now()
);

create table public.aulas_docentes (
  aula_id uuid not null references public.aulas (id) on delete cascade,
  miembro_id uuid not null references public.miembros (id) on delete cascade,
  primary key (aula_id, miembro_id)
);

create table public.alumnos (
  id uuid primary key default gen_random_uuid(),
  organizacion_id uuid not null references public.organizaciones (id) on delete cascade,
  aula_id uuid not null references public.aulas (id) on delete cascade,
  -- Solo apodo, nunca nombre completo ni apellido.
  apodo text not null check (char_length(btrim(apodo)) between 1 and 20),
  grado smallint not null check (grado between 1 and 3),
  avatar text not null check (avatar ~ '^[a-z]{2,20}$'),
  -- Lo firma cada familia: se guarda la versión de la hoja y la fecha.
  consentimiento_version text not null check (char_length(btrim(consentimiento_version)) between 1 and 20),
  consentimiento_fecha timestamptz not null,
  activo boolean not null default true,
  creado timestamptz not null default now()
);
comment on table public.alumnos is 'Datos mínimos: apodo, grado y avatar. Sin cuenta propia.';

create table public.materiales (
  id uuid primary key default gen_random_uuid(),
  organizacion_id uuid not null references public.organizaciones (id) on delete cascade,
  creado_por uuid references public.miembros (id) on delete set null,
  tipo text not null check (tipo in ('foto', 'pdf', 'texto')),
  -- En el MVP el archivo original se procesa en memoria y NO se guarda. Si en
  -- el futuro se guarda, se borra a los 7 días.
  archivo_url text,
  borrar_en timestamptz,
  estado text not null default 'en_revision' check (estado in ('procesando', 'en_revision', 'aprobado')),
  creado timestamptz not null default now(),
  constraint archivo_con_fecha_de_borrado check (archivo_url is null or borrar_en is not null),
  constraint borrado_max_7_dias check (borrar_en is null or borrar_en <= creado + interval '7 days')
);

create table public.textos (
  id uuid primary key default gen_random_uuid(),
  organizacion_id uuid not null references public.organizaciones (id) on delete cascade,
  material_id uuid references public.materiales (id) on delete set null,
  titulo text not null check (char_length(btrim(titulo)) between 1 and 120),
  -- Texto por líneas: [{ "numero": 1, "texto": "..." }, ...]
  contenido jsonb not null check (jsonb_typeof(contenido) = 'array' and jsonb_array_length(contenido) between 1 and 200),
  cantidad_palabras integer not null check (cantidad_palabras between 1 and 1000),
  nivel smallint not null check (nivel between 1 and 3),
  creado_por uuid references public.miembros (id) on delete set null,
  aprobado_por uuid references public.miembros (id) on delete set null,
  aprobado_en timestamptz,
  creado timestamptz not null default now(),
  constraint aprobado_con_fecha check (aprobado_por is null or aprobado_en is not null)
);
comment on table public.textos is 'Texto confirmado por un docente. Reutilizable en toda la organización.';

create table public.asignaciones (
  id uuid primary key default gen_random_uuid(),
  texto_id uuid not null references public.textos (id) on delete cascade,
  aula_id uuid not null references public.aulas (id) on delete cascade,
  desde date not null default current_date,
  hasta date,
  repeticiones_objetivo smallint not null default 1 check (repeticiones_objetivo between 1 and 10),
  creado_por uuid references public.miembros (id) on delete set null,
  creado timestamptz not null default now(),
  constraint hasta_despues_de_desde check (hasta is null or hasta >= desde)
);

create table public.lecturas (
  id uuid primary key default gen_random_uuid(),
  alumno_id uuid not null references public.alumnos (id) on delete cascade,
  texto_id uuid not null references public.textos (id) on delete cascade,
  asignacion_id uuid references public.asignaciones (id) on delete set null,
  inicio timestamptz not null,
  fin timestamptz not null,
  segundos_leyendo numeric(8, 2) not null check (segundos_leyendo > 0 and segundos_leyendo <= 3600),
  -- Las métricas las calcula la base (private.recalcular_lectura), no el navegador.
  palabras_totales integer not null default 0 check (palabras_totales >= 0),
  palabras_correctas integer not null default 0 check (palabras_correctas >= 0),
  ppm_correctas numeric(6, 1) not null default 0 check (ppm_correctas >= 0),
  precision numeric(5, 2) not null default 0 check (precision between 0 and 100),
  pistas_usadas integer not null default 0 check (pistas_usadas >= 0),
  proveedor_stt text not null check (proveedor_stt in ('voz_navegador', 'toque', 'deepgram', 'azure', 'openai')),
  dispositivo text check (dispositivo in ('celular', 'tablet', 'computadora', 'otro')),
  creado_por uuid default auth.uid() references public.miembros (id) on delete set null,
  revisada_por uuid references public.miembros (id) on delete set null,
  revisada_en timestamptz,
  creado timestamptz not null default now(),
  constraint fin_despues_de_inicio check (fin >= inicio)
);
comment on table public.lecturas is 'Un chico leyendo un texto una vez.';

create table public.palabras_leidas (
  id uuid primary key default gen_random_uuid(),
  lectura_id uuid not null references public.lecturas (id) on delete cascade,
  posicion integer not null check (posicion >= 0),
  palabra_esperada text not null check (char_length(palabra_esperada) between 1 and 60),
  palabra_oida text check (char_length(palabra_oida) <= 60),
  estado text not null check (estado in ('leida', 'mal_leida', 'salteada', 'repetida', 'autocorregida')),
  -- Estado que había detectado el sistema antes de que el docente lo corrija.
  estado_detectado text check (estado_detectado in ('leida', 'mal_leida', 'salteada', 'repetida', 'autocorregida')),
  intentos smallint not null default 0 check (intentos >= 0),
  -- 0 = sin pista; 1, 2, 3 = primera sílaba, todas las sílabas, palabra entera.
  pista_usada smallint not null default 0 check (pista_usada between 0 and 3),
  ms_desde_anterior integer check (ms_desde_anterior >= 0),
  confianza numeric(4, 3) check (confianza between 0 and 1),
  corregida_por_docente boolean not null default false,
  unique (lectura_id, posicion)
);

create table public.audios_lecturas (
  id uuid primary key default gen_random_uuid(),
  lectura_id uuid not null references public.lecturas (id) on delete cascade,
  url text not null,
  creado timestamptz not null default now(),
  borrar_en timestamptz not null default (now() + interval '30 days'),
  constraint borrar_en_max_30_dias check (borrar_en <= creado + interval '30 days')
);

create table public.eventos_auditoria (
  id bigint generated always as identity primary key,
  organizacion_id uuid not null references public.organizaciones (id) on delete cascade,
  miembro_id uuid references public.miembros (id) on delete set null,
  accion text not null check (accion in ('exportar_csv', 'corregir_lectura', 'escuchar_audio', 'borrar_alumno', 'borrar_datos')),
  objeto text check (char_length(objeto) <= 200),
  creado timestamptz not null default now()
);

-- Índices para claves foráneas y consultas del tablero.
create index miembros_organizacion_id_idx on public.miembros (organizacion_id);
create index aulas_organizacion_id_idx on public.aulas (organizacion_id);
create index aulas_docentes_miembro_id_idx on public.aulas_docentes (miembro_id);
create index alumnos_aula_id_idx on public.alumnos (aula_id);
create index alumnos_organizacion_id_idx on public.alumnos (organizacion_id);
create index materiales_organizacion_id_idx on public.materiales (organizacion_id);
create index textos_organizacion_id_idx on public.textos (organizacion_id);
create index asignaciones_aula_id_idx on public.asignaciones (aula_id);
create index asignaciones_texto_id_idx on public.asignaciones (texto_id);
create index lecturas_alumno_id_inicio_idx on public.lecturas (alumno_id, inicio desc);
create index lecturas_texto_id_idx on public.lecturas (texto_id);
create index audios_lecturas_lectura_id_idx on public.audios_lecturas (lectura_id);
create index audios_lecturas_borrar_en_idx on public.audios_lecturas (borrar_en);
create index materiales_borrar_en_idx on public.materiales (borrar_en) where borrar_en is not null;
create index eventos_auditoria_organizacion_id_idx on public.eventos_auditoria (organizacion_id, creado desc);

-- -----------------------------------------------------------------------------
-- Funciones auxiliares de pertenencia (SECURITY DEFINER, siempre contra auth.uid())
-- -----------------------------------------------------------------------------

create function private.mi_organizacion()
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select m.organizacion_id from public.miembros m where m.id = (select auth.uid());
$$;

create function private.soy_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.miembros m where m.id = (select auth.uid()) and m.rol = 'admin');
$$;

create function private.aula_de_mi_org(p_aula_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.aulas a
    join public.miembros m on m.organizacion_id = a.organizacion_id
    where a.id = p_aula_id and m.id = (select auth.uid())
  );
$$;

-- Un admin ve todas las aulas de su organización; un docente, solo las suyas.
create function private.puedo_ver_aula(p_aula_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.aulas a
    join public.miembros m on m.organizacion_id = a.organizacion_id
    where a.id = p_aula_id
      and m.id = (select auth.uid())
      and (
        m.rol = 'admin'
        or exists (select 1 from public.aulas_docentes ad where ad.aula_id = a.id and ad.miembro_id = m.id)
      )
  );
$$;

create function private.puedo_ver_alumno(p_alumno_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.alumnos al
    where al.id = p_alumno_id and private.puedo_ver_aula(al.aula_id)
  );
$$;

create function private.puedo_ver_lectura(p_lectura_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.lecturas l
    where l.id = p_lectura_id and private.puedo_ver_alumno(l.alumno_id)
  );
$$;

create function private.texto_de_mi_org(p_texto_id uuid, p_solo_aprobado boolean)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.textos t
    where t.id = p_texto_id
      and t.organizacion_id = private.mi_organizacion()
      and (not p_solo_aprobado or t.aprobado_en is not null)
  );
$$;

-- La asignación tiene que ser del aula del alumno (o no haber asignación).
create function private.asignacion_valida(p_asignacion_id uuid, p_alumno_id uuid, p_texto_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select p_asignacion_id is null or exists (
    select 1 from public.asignaciones s
    join public.alumnos al on al.aula_id = s.aula_id
    where s.id = p_asignacion_id and al.id = p_alumno_id and s.texto_id = p_texto_id
  );
$$;

create function private.org_guarda_audio(p_lectura_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.lecturas l
    join public.alumnos al on al.id = l.alumno_id
    join public.organizaciones o on o.id = al.organizacion_id
    where l.id = p_lectura_id and o.guardar_audio
  );
$$;

revoke all on function private.mi_organizacion() from public, anon;
revoke all on function private.soy_admin() from public, anon;
revoke all on function private.aula_de_mi_org(uuid) from public, anon;
revoke all on function private.puedo_ver_aula(uuid) from public, anon;
revoke all on function private.puedo_ver_alumno(uuid) from public, anon;
revoke all on function private.puedo_ver_lectura(uuid) from public, anon;
revoke all on function private.texto_de_mi_org(uuid, boolean) from public, anon;
revoke all on function private.asignacion_valida(uuid, uuid, uuid) from public, anon;
revoke all on function private.org_guarda_audio(uuid) from public, anon;
grant execute on function private.mi_organizacion() to authenticated;
grant execute on function private.soy_admin() to authenticated;
grant execute on function private.aula_de_mi_org(uuid) to authenticated;
grant execute on function private.puedo_ver_aula(uuid) to authenticated;
grant execute on function private.puedo_ver_alumno(uuid) to authenticated;
grant execute on function private.puedo_ver_lectura(uuid) to authenticated;
grant execute on function private.texto_de_mi_org(uuid, boolean) to authenticated;
grant execute on function private.asignacion_valida(uuid, uuid, uuid) to authenticated;
grant execute on function private.org_guarda_audio(uuid) to authenticated;

-- Código de invitación: 10 caracteres sin letras ambiguas.
create function private.codigo_nuevo()
returns text
language sql
volatile
set search_path = ''
as $$
  select string_agg(substr('ABCDEFGHJKLMNPQRSTUVWXYZ23456789', 1 + floor(random() * 32)::int, 1), '')
  from generate_series(1, 10);
$$;
revoke all on function private.codigo_nuevo() from public, anon, authenticated;

-- -----------------------------------------------------------------------------
-- Triggers
-- -----------------------------------------------------------------------------

-- El aula del alumno tiene que ser de la misma organización que el alumno.
create function private.validar_alumno()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not exists (
    select 1 from public.aulas a where a.id = new.aula_id and a.organizacion_id = new.organizacion_id
  ) then
    raise exception 'El aula no pertenece a la organización del alumno' using errcode = '42501';
  end if;
  return new;
end;
$$;
revoke all on function private.validar_alumno() from public, anon, authenticated;

create trigger validar_alumno
  before insert or update of aula_id, organizacion_id on public.alumnos
  for each row execute function private.validar_alumno();

-- -----------------------------------------------------------------------------
-- Métricas de una lectura (las calcula siempre la base)
--
-- Palabras correctas = leídas, repetidas o autocorregidas, salvo las que Nico
-- tuvo que decir entera (pista 3), que cuentan como error, igual que cuando un
-- docente le dice la palabra al chico en una toma de fluidez.
-- -----------------------------------------------------------------------------

create function private.recalcular_lectura(p_lectura_id uuid)
returns void
language sql
security definer
set search_path = ''
as $$
  -- SECURITY DEFINER para escribir las métricas (el docente no puede escribirlas
  -- directo), pero solo sobre lecturas que el usuario puede ver.
  update public.lecturas l set
    palabras_totales = c.totales,
    palabras_correctas = c.correctas,
    pistas_usadas = c.pistas,
    precision = case when c.totales = 0 then 0 else round(100.0 * c.correctas / c.totales, 2) end,
    ppm_correctas = round(c.correctas / (l.segundos_leyendo / 60.0), 1)
  from (
    select
      count(*)::int as totales,
      count(*) filter (
        where p.estado in ('leida', 'repetida', 'autocorregida') and p.pista_usada < 3
      )::int as correctas,
      count(*) filter (where p.pista_usada > 0)::int as pistas
    from public.palabras_leidas p
    where p.lectura_id = p_lectura_id
  ) c
  where l.id = p_lectura_id and private.puedo_ver_lectura(p_lectura_id);
$$;
revoke all on function private.recalcular_lectura(uuid) from public, anon;
grant execute on function private.recalcular_lectura(uuid) to authenticated;

-- -----------------------------------------------------------------------------
-- Funciones RPC (las llama el servidor de Next.js con la sesión del docente)
-- -----------------------------------------------------------------------------

-- Crea una organización y deja a quien la crea como admin. Solo si todavía no
-- pertenece a ninguna. (En el piloto, la organización la damos de alta nosotros
-- con esta misma función.)
create function public.crear_organizacion(p_nombre text, p_nombre_visible text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_org uuid;
begin
  if v_uid is null then
    raise exception 'Hace falta iniciar sesión' using errcode = '42501';
  end if;
  if exists (select 1 from public.miembros where id = v_uid) then
    raise exception 'Ya pertenecés a una organización' using errcode = '23505';
  end if;
  insert into public.organizaciones (nombre) values (btrim(p_nombre)) returning id into v_org;
  insert into public.miembros (id, organizacion_id, rol, nombre_visible)
  values (v_uid, v_org, 'admin', btrim(p_nombre_visible));
  insert into public.codigos_invitacion (organizacion_id, codigo) values (v_org, private.codigo_nuevo());
  return v_org;
end;
$$;

-- Un docente se suma a una organización con el código que le pasó un admin.
create function public.unirme_a_organizacion(p_codigo text, p_nombre_visible text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_org uuid;
begin
  if v_uid is null then
    raise exception 'Hace falta iniciar sesión' using errcode = '42501';
  end if;
  if exists (select 1 from public.miembros where id = v_uid) then
    raise exception 'Ya pertenecés a una organización' using errcode = '23505';
  end if;
  select organizacion_id into v_org from public.codigos_invitacion
  where codigo = upper(btrim(p_codigo));
  if v_org is null then
    raise exception 'Código inválido' using errcode = 'P0002';
  end if;
  insert into public.miembros (id, organizacion_id, rol, nombre_visible)
  values (v_uid, v_org, 'docente', btrim(p_nombre_visible));
  return v_org;
end;
$$;

-- Un admin genera un código nuevo (el anterior deja de servir).
create function public.regenerar_codigo_invitacion()
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_codigo text := private.codigo_nuevo();
begin
  if not private.soy_admin() then
    raise exception 'Solo un admin puede hacer esto' using errcode = '42501';
  end if;
  update public.codigos_invitacion set codigo = v_codigo, creado = now()
  where organizacion_id = private.mi_organizacion();
  return v_codigo;
end;
$$;

-- Crea un aula en mi organización y me deja como su docente (en un solo paso,
-- porque hasta que no soy docente del aula no la puedo ver).
create function public.crear_aula(p_nombre text, p_grado smallint)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_org uuid := private.mi_organizacion();
  v_aula uuid;
begin
  if v_org is null then
    raise exception 'Hace falta pertenecer a una organización' using errcode = '42501';
  end if;
  insert into public.aulas (organizacion_id, nombre, grado)
  values (v_org, btrim(p_nombre), p_grado) returning id into v_aula;
  insert into public.aulas_docentes (aula_id, miembro_id) values (v_aula, v_uid);
  return v_aula;
end;
$$;

-- Guarda una lectura completa (cabecera + palabras) en una sola transacción.
-- SECURITY INVOKER: todo pasa por RLS con la sesión del docente.
create function public.guardar_lectura(p_lectura jsonb, p_palabras jsonb)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_id uuid;
begin
  if jsonb_typeof(p_palabras) <> 'array' or jsonb_array_length(p_palabras) not between 1 and 1000 then
    raise exception 'Palabras inválidas' using errcode = '22023';
  end if;

  insert into public.lecturas (
    alumno_id, texto_id, asignacion_id, inicio, fin, segundos_leyendo, proveedor_stt, dispositivo
  ) values (
    (p_lectura->>'alumno_id')::uuid,
    (p_lectura->>'texto_id')::uuid,
    nullif(p_lectura->>'asignacion_id', '')::uuid,
    (p_lectura->>'inicio')::timestamptz,
    (p_lectura->>'fin')::timestamptz,
    (p_lectura->>'segundos_leyendo')::numeric,
    p_lectura->>'proveedor_stt',
    p_lectura->>'dispositivo'
  ) returning id into v_id;

  insert into public.palabras_leidas (
    lectura_id, posicion, palabra_esperada, palabra_oida, estado, estado_detectado,
    intentos, pista_usada, ms_desde_anterior, confianza
  )
  select
    v_id,
    (p->>'posicion')::int,
    p->>'palabra_esperada',
    nullif(p->>'palabra_oida', ''),
    p->>'estado',
    p->>'estado',
    coalesce((p->>'intentos')::smallint, 0),
    coalesce((p->>'pista_usada')::smallint, 0),
    (p->>'ms_desde_anterior')::int,
    (p->>'confianza')::numeric
  from jsonb_array_elements(p_palabras) p;

  perform private.recalcular_lectura(v_id);
  return v_id;
end;
$$;

-- El docente corrige el estado de una palabra; se recalculan las métricas y
-- queda registrado quién revisó.
create function public.corregir_palabra(p_palabra_id uuid, p_estado text)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_lectura uuid;
begin
  update public.palabras_leidas
  set estado = p_estado, corregida_por_docente = (p_estado is distinct from estado_detectado)
  where id = p_palabra_id
  returning lectura_id into v_lectura;

  if v_lectura is null then
    raise exception 'Palabra no encontrada' using errcode = 'P0002';
  end if;

  update public.lecturas set revisada_por = (select auth.uid()), revisada_en = now() where id = v_lectura;
  perform private.recalcular_lectura(v_lectura);
end;
$$;

revoke all on function public.crear_organizacion(text, text) from public, anon;
revoke all on function public.unirme_a_organizacion(text, text) from public, anon;
revoke all on function public.regenerar_codigo_invitacion() from public, anon;
revoke all on function public.crear_aula(text, smallint) from public, anon;
revoke all on function public.guardar_lectura(jsonb, jsonb) from public, anon;
revoke all on function public.corregir_palabra(uuid, text) from public, anon;
grant execute on function public.crear_organizacion(text, text) to authenticated;
grant execute on function public.unirme_a_organizacion(text, text) to authenticated;
grant execute on function public.regenerar_codigo_invitacion() to authenticated;
grant execute on function public.crear_aula(text, smallint) to authenticated;
grant execute on function public.guardar_lectura(jsonb, jsonb) to authenticated;
grant execute on function public.corregir_palabra(uuid, text) to authenticated;

-- Borrado de datos vencidos (audios a los ≤ 30 días, archivos a los 7 días).
-- En producción se programa con pg_cron (ver README).
create function private.borrar_vencidos()
returns void
language sql
security definer
set search_path = ''
as $$
  delete from public.audios_lecturas where borrar_en <= now();
  update public.materiales set archivo_url = null, borrar_en = null
  where borrar_en is not null and borrar_en <= now();
$$;
revoke all on function private.borrar_vencidos() from public, anon, authenticated;

-- -----------------------------------------------------------------------------
-- Permisos de tabla (defensa en profundidad, además de RLS)
-- -----------------------------------------------------------------------------

revoke all on public.organizaciones, public.miembros, public.codigos_invitacion, public.aulas,
  public.aulas_docentes, public.alumnos, public.materiales, public.textos, public.asignaciones,
  public.lecturas, public.palabras_leidas, public.audios_lecturas, public.eventos_auditoria
  from anon, authenticated;

-- organizaciones: se crean por RPC; el admin cambia solo estos campos.
grant select on public.organizaciones to authenticated;
grant update (nombre, guardar_audio, dias_retencion_audio, consentimiento_version)
  on public.organizaciones to authenticated;

-- miembros: se crean por RPC; cada uno cambia solo su nombre visible.
grant select, delete on public.miembros to authenticated;
grant update (nombre_visible) on public.miembros to authenticated;

grant select on public.codigos_invitacion to authenticated;

grant select, insert, delete on public.aulas_docentes to authenticated;

-- aulas: se crean con crear_aula().
grant select, update, delete on public.aulas to authenticated;

grant select, insert, update, delete on public.alumnos, public.materiales,
  public.textos, public.asignaciones, public.audios_lecturas to authenticated;

-- lecturas y palabras: se crean por guardar_lectura y se corrigen por
-- corregir_palabra; las métricas no se pueden escribir directo.
grant select, insert, delete on public.lecturas to authenticated;
grant update (revisada_por, revisada_en) on public.lecturas to authenticated;
grant select, insert, delete on public.palabras_leidas to authenticated;
grant update (estado, corregida_por_docente) on public.palabras_leidas to authenticated;

grant select, insert on public.eventos_auditoria to authenticated;

-- -----------------------------------------------------------------------------
-- Row Level Security
-- -----------------------------------------------------------------------------

alter table public.organizaciones enable row level security;
alter table public.miembros enable row level security;
alter table public.codigos_invitacion enable row level security;
alter table public.aulas enable row level security;
alter table public.aulas_docentes enable row level security;
alter table public.alumnos enable row level security;
alter table public.materiales enable row level security;
alter table public.textos enable row level security;
alter table public.asignaciones enable row level security;
alter table public.lecturas enable row level security;
alter table public.palabras_leidas enable row level security;
alter table public.audios_lecturas enable row level security;
alter table public.eventos_auditoria enable row level security;

alter table public.organizaciones force row level security;
alter table public.miembros force row level security;
alter table public.codigos_invitacion force row level security;
alter table public.aulas force row level security;
alter table public.aulas_docentes force row level security;
alter table public.alumnos force row level security;
alter table public.materiales force row level security;
alter table public.textos force row level security;
alter table public.asignaciones force row level security;
alter table public.lecturas force row level security;
alter table public.palabras_leidas force row level security;
alter table public.audios_lecturas force row level security;
alter table public.eventos_auditoria force row level security;

-- organizaciones
create policy "organizaciones: ver la mía" on public.organizaciones
  for select to authenticated
  using (id = (select private.mi_organizacion()));

create policy "organizaciones: el admin actualiza la suya" on public.organizaciones
  for update to authenticated
  using (id = (select private.mi_organizacion()) and (select private.soy_admin()))
  with check (id = (select private.mi_organizacion()));

-- miembros
create policy "miembros: ver los de mi organización" on public.miembros
  for select to authenticated
  using (organizacion_id = (select private.mi_organizacion()));

create policy "miembros: actualizar mi nombre" on public.miembros
  for update to authenticated
  using (id = (select auth.uid()))
  with check (id = (select auth.uid()));

create policy "miembros: el admin saca a otros de su organización" on public.miembros
  for delete to authenticated
  using (
    organizacion_id = (select private.mi_organizacion())
    and (select private.soy_admin())
    and id <> (select auth.uid())
  );

-- codigos_invitacion
create policy "codigos: el admin ve el de su organización" on public.codigos_invitacion
  for select to authenticated
  using (organizacion_id = (select private.mi_organizacion()) and (select private.soy_admin()));

-- aulas
create policy "aulas: ver las que me tocan" on public.aulas
  for select to authenticated
  using ((select private.puedo_ver_aula(id)));

create policy "aulas: actualizar las mías" on public.aulas
  for update to authenticated
  using ((select private.puedo_ver_aula(id)))
  with check (organizacion_id = (select private.mi_organizacion()));

create policy "aulas: el admin las borra" on public.aulas
  for delete to authenticated
  using (organizacion_id = (select private.mi_organizacion()) and (select private.soy_admin()));

-- aulas_docentes
create policy "aulas_docentes: ver los de mi organización" on public.aulas_docentes
  for select to authenticated
  using ((select private.aula_de_mi_org(aula_id)));

create policy "aulas_docentes: el admin asigna docentes" on public.aulas_docentes
  for insert to authenticated
  with check (
    (select private.soy_admin())
    and (select private.aula_de_mi_org(aula_id))
    and exists (
      select 1 from public.miembros m
      where m.id = miembro_id and m.organizacion_id = (select private.mi_organizacion())
    )
  );

create policy "aulas_docentes: el admin quita docentes" on public.aulas_docentes
  for delete to authenticated
  using ((select private.soy_admin()) and (select private.aula_de_mi_org(aula_id)));

-- alumnos
create policy "alumnos: ver los de mis aulas" on public.alumnos
  for select to authenticated
  using ((select private.puedo_ver_aula(aula_id)));

create policy "alumnos: crear en mis aulas" on public.alumnos
  for insert to authenticated
  with check (
    organizacion_id = (select private.mi_organizacion()) and (select private.puedo_ver_aula(aula_id))
  );

create policy "alumnos: actualizar los de mis aulas" on public.alumnos
  for update to authenticated
  using ((select private.puedo_ver_aula(aula_id)))
  with check (
    organizacion_id = (select private.mi_organizacion()) and (select private.puedo_ver_aula(aula_id))
  );

create policy "alumnos: borrar los de mis aulas" on public.alumnos
  for delete to authenticated
  using ((select private.puedo_ver_aula(aula_id)));

-- materiales
create policy "materiales: ver los de mi organización" on public.materiales
  for select to authenticated
  using (organizacion_id = (select private.mi_organizacion()));

create policy "materiales: crear en mi organización" on public.materiales
  for insert to authenticated
  with check (organizacion_id = (select private.mi_organizacion()) and creado_por = (select auth.uid()));

create policy "materiales: actualizar los míos o como admin" on public.materiales
  for update to authenticated
  using (
    organizacion_id = (select private.mi_organizacion())
    and (creado_por = (select auth.uid()) or (select private.soy_admin()))
  )
  with check (organizacion_id = (select private.mi_organizacion()));

create policy "materiales: borrar los míos o como admin" on public.materiales
  for delete to authenticated
  using (
    organizacion_id = (select private.mi_organizacion())
    and (creado_por = (select auth.uid()) or (select private.soy_admin()))
  );

-- textos
create policy "textos: ver los de mi organización" on public.textos
  for select to authenticated
  using (organizacion_id = (select private.mi_organizacion()));

create policy "textos: crear en mi organización" on public.textos
  for insert to authenticated
  with check (organizacion_id = (select private.mi_organizacion()) and creado_por = (select auth.uid()));

create policy "textos: actualizar los míos o como admin" on public.textos
  for update to authenticated
  using (
    organizacion_id = (select private.mi_organizacion())
    and (creado_por = (select auth.uid()) or (select private.soy_admin()))
  )
  with check (organizacion_id = (select private.mi_organizacion()));

create policy "textos: borrar los míos o como admin" on public.textos
  for delete to authenticated
  using (
    organizacion_id = (select private.mi_organizacion())
    and (creado_por = (select auth.uid()) or (select private.soy_admin()))
  );

-- asignaciones: solo textos aprobados de mi organización, en aulas que me tocan.
create policy "asignaciones: ver las de mis aulas" on public.asignaciones
  for select to authenticated
  using ((select private.puedo_ver_aula(aula_id)));

create policy "asignaciones: crear en mis aulas" on public.asignaciones
  for insert to authenticated
  with check (
    (select private.puedo_ver_aula(aula_id)) and (select private.texto_de_mi_org(texto_id, true))
  );

create policy "asignaciones: actualizar las de mis aulas" on public.asignaciones
  for update to authenticated
  using ((select private.puedo_ver_aula(aula_id)))
  with check (
    (select private.puedo_ver_aula(aula_id)) and (select private.texto_de_mi_org(texto_id, true))
  );

create policy "asignaciones: borrar las de mis aulas" on public.asignaciones
  for delete to authenticated
  using ((select private.puedo_ver_aula(aula_id)));

-- lecturas
create policy "lecturas: ver las de mis alumnos" on public.lecturas
  for select to authenticated
  using ((select private.puedo_ver_alumno(alumno_id)));

create policy "lecturas: crear para mis alumnos" on public.lecturas
  for insert to authenticated
  with check (
    (select private.puedo_ver_alumno(alumno_id))
    and (select private.texto_de_mi_org(texto_id, true))
    and (select private.asignacion_valida(asignacion_id, alumno_id, texto_id))
  );

create policy "lecturas: revisar las de mis alumnos" on public.lecturas
  for update to authenticated
  using ((select private.puedo_ver_alumno(alumno_id)))
  with check ((select private.puedo_ver_alumno(alumno_id)));

create policy "lecturas: borrar las de mis alumnos" on public.lecturas
  for delete to authenticated
  using ((select private.puedo_ver_alumno(alumno_id)));

-- palabras_leidas
create policy "palabras_leidas: ver las de mis lecturas" on public.palabras_leidas
  for select to authenticated
  using ((select private.puedo_ver_lectura(lectura_id)));

create policy "palabras_leidas: crear en mis lecturas" on public.palabras_leidas
  for insert to authenticated
  with check ((select private.puedo_ver_lectura(lectura_id)));

create policy "palabras_leidas: corregir las de mis lecturas" on public.palabras_leidas
  for update to authenticated
  using ((select private.puedo_ver_lectura(lectura_id)))
  with check ((select private.puedo_ver_lectura(lectura_id)));

create policy "palabras_leidas: borrar las de mis lecturas" on public.palabras_leidas
  for delete to authenticated
  using ((select private.puedo_ver_lectura(lectura_id)));

-- audios_lecturas: solo si la organización activó guardar audio.
create policy "audios_lecturas: ver los de mis lecturas" on public.audios_lecturas
  for select to authenticated
  using ((select private.puedo_ver_lectura(lectura_id)));

create policy "audios_lecturas: crear si la organización lo permite" on public.audios_lecturas
  for insert to authenticated
  with check (
    (select private.puedo_ver_lectura(lectura_id)) and (select private.org_guarda_audio(lectura_id))
  );

create policy "audios_lecturas: actualizar los de mis lecturas" on public.audios_lecturas
  for update to authenticated
  using ((select private.puedo_ver_lectura(lectura_id)))
  with check ((select private.puedo_ver_lectura(lectura_id)));

create policy "audios_lecturas: borrar los de mis lecturas" on public.audios_lecturas
  for delete to authenticated
  using ((select private.puedo_ver_lectura(lectura_id)));

-- eventos_auditoria: cada uno registra lo suyo; solo el admin los lee. Nadie los
-- modifica ni los borra.
create policy "eventos: registrar los míos" on public.eventos_auditoria
  for insert to authenticated
  with check (
    organizacion_id = (select private.mi_organizacion()) and miembro_id = (select auth.uid())
  );

create policy "eventos: el admin ve los de su organización" on public.eventos_auditoria
  for select to authenticated
  using (organizacion_id = (select private.mi_organizacion()) and (select private.soy_admin()));
