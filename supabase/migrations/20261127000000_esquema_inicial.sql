-- =============================================================================
-- Leé con Nico — esquema inicial (etapa 0)
--
-- Principios:
--   * Mínimo de datos: del chico solo apodo y grado.
--   * Row Level Security ACTIVADO y FORZADO en todas las tablas.
--   * Cada adulto ve solo los datos de su familia. La familia se identifica con
--     el id del usuario de Supabase Auth (familias.id = auth.users.id).
--   * El rol "anon" no tiene ningún permiso sobre estas tablas.
-- =============================================================================

-- Esquema privado para funciones auxiliares. No se expone por la API REST.
create schema if not exists private;
revoke all on schema private from public, anon, authenticated;
grant usage on schema private to authenticated;

-- -----------------------------------------------------------------------------
-- Tablas
-- -----------------------------------------------------------------------------

create table public.familias (
  id uuid primary key references auth.users (id) on delete cascade,
  email_adulto text not null,
  -- ISO 3166-1 alfa-2. Por ahora el producto es para Argentina.
  pais char(2) not null default 'AR' check (pais ~ '^[A-Z]{2}$'),
  -- El consentimiento parental se guarda con versión y fecha (etapa 3).
  -- Las dos columnas van juntas: o están las dos o no está ninguna.
  consentimiento_version text check (char_length(consentimiento_version) between 1 and 20),
  consentimiento_fecha timestamptz,
  creado timestamptz not null default now(),
  constraint consentimiento_completo check (
    (consentimiento_version is null) = (consentimiento_fecha is null)
  )
);
comment on table public.familias is 'Una fila por adulto responsable. id = auth.users.id.';

create table public.chicos (
  id uuid primary key default gen_random_uuid(),
  familia_id uuid not null references public.familias (id) on delete cascade,
  -- Solo apodo, nunca nombre completo ni apellido.
  apodo text not null check (char_length(btrim(apodo)) between 1 and 20),
  grado smallint not null check (grado between 1 and 3),
  creado timestamptz not null default now()
);
comment on table public.chicos is 'Datos mínimos del chico: apodo y grado (1º a 3º).';

create table public.sesiones (
  id uuid primary key default gen_random_uuid(),
  chico_id uuid not null references public.chicos (id) on delete cascade,
  inicio timestamptz not null default now(),
  fin timestamptz,
  minutos numeric(6, 2) check (minutos >= 0),
  dispositivo text check (dispositivo in ('celular', 'tablet', 'computadora', 'otro')),
  constraint fin_despues_de_inicio check (fin is null or fin >= inicio)
);

create table public.paginas (
  id uuid primary key default gen_random_uuid(),
  sesion_id uuid not null references public.sesiones (id) on delete cascade,
  -- JSON por líneas que devuelve el modelo de visión: [{ "linea": 1, "texto": "..." }, ...]
  texto_detectado jsonb not null default '[]'::jsonb check (jsonb_typeof(texto_detectado) = 'array'),
  confirmada_por_adulto boolean not null default false,
  -- Ruta en Storage de la foto recortada de la página (se borra a los 7 días, etapa 3).
  foto_url text,
  creado timestamptz not null default now()
);

create table public.palabras (
  id uuid primary key default gen_random_uuid(),
  pagina_id uuid not null references public.paginas (id) on delete cascade,
  posicion integer not null check (posicion >= 0),
  palabra text not null check (char_length(palabra) between 1 and 60),
  estado text not null default 'pendiente'
    check (estado in ('leida', 'mal_leida', 'salteada', 'pendiente')),
  intentos smallint not null default 0 check (intentos >= 0),
  -- 0 = sin pista; 1, 2, 3 = paso de pista usado (primera sílaba, sílabas, palabra entera).
  pista_usada smallint not null default 0 check (pista_usada between 0 and 3),
  ms_hasta_leer integer check (ms_hasta_leer >= 0),
  unique (pagina_id, posicion)
);

create table public.audios (
  id uuid primary key default gen_random_uuid(),
  sesion_id uuid not null references public.sesiones (id) on delete cascade,
  url text not null,
  creado timestamptz not null default now(),
  -- Los audios (opt-in del adulto) se borran como máximo a los 30 días.
  borrar_en timestamptz not null default (now() + interval '30 days'),
  constraint borrar_en_max_30_dias check (borrar_en <= creado + interval '30 days')
);

-- Índices para las claves foráneas (las usan las políticas de RLS y los borrados en cascada).
create index chicos_familia_id_idx on public.chicos (familia_id);
create index sesiones_chico_id_idx on public.sesiones (chico_id);
create index paginas_sesion_id_idx on public.paginas (sesion_id);
create index audios_sesion_id_idx on public.audios (sesion_id);
create index audios_borrar_en_idx on public.audios (borrar_en);

-- -----------------------------------------------------------------------------
-- Alta automática de la familia cuando se crea el usuario en Auth
-- -----------------------------------------------------------------------------

create function private.crear_familia_para_usuario()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.familias (id, email_adulto)
  values (new.id, coalesce(new.email, ''));
  return new;
end;
$$;

create trigger al_crear_usuario_crear_familia
  after insert on auth.users
  for each row execute function private.crear_familia_para_usuario();

-- Si el adulto cambia su email en Auth, se refleja en familias.
create function private.sincronizar_email_familia()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.familias set email_adulto = coalesce(new.email, '') where id = new.id;
  return new;
end;
$$;

create trigger al_cambiar_email_sincronizar_familia
  after update of email on auth.users
  for each row
  when (old.email is distinct from new.email)
  execute function private.sincronizar_email_familia();

revoke all on function private.crear_familia_para_usuario() from public, anon, authenticated;
revoke all on function private.sincronizar_email_familia() from public, anon, authenticated;

-- -----------------------------------------------------------------------------
-- Funciones auxiliares de pertenencia (usadas por las políticas)
--
-- Son SECURITY DEFINER para que cada política haga una sola consulta indexada
-- en vez de encadenar RLS tabla por tabla. Siempre comparan contra auth.uid(),
-- así que no permiten ver nada ajeno.
-- -----------------------------------------------------------------------------

create function private.es_mi_chico(p_chico_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.chicos c
    where c.id = p_chico_id and c.familia_id = (select auth.uid())
  );
$$;

create function private.es_mi_sesion(p_sesion_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.sesiones s
    join public.chicos c on c.id = s.chico_id
    where s.id = p_sesion_id and c.familia_id = (select auth.uid())
  );
$$;

create function private.es_mi_pagina(p_pagina_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.paginas p
    join public.sesiones s on s.id = p.sesion_id
    join public.chicos c on c.id = s.chico_id
    where p.id = p_pagina_id and c.familia_id = (select auth.uid())
  );
$$;

revoke all on function private.es_mi_chico(uuid) from public, anon;
revoke all on function private.es_mi_sesion(uuid) from public, anon;
revoke all on function private.es_mi_pagina(uuid) from public, anon;
grant execute on function private.es_mi_chico(uuid) to authenticated;
grant execute on function private.es_mi_sesion(uuid) to authenticated;
grant execute on function private.es_mi_pagina(uuid) to authenticated;

-- -----------------------------------------------------------------------------
-- Permisos de tabla (defensa en profundidad, además de RLS)
-- -----------------------------------------------------------------------------

revoke all on public.familias, public.chicos, public.sesiones, public.paginas,
  public.palabras, public.audios from anon, authenticated;

-- familias: el adulto puede leer su fila y actualizar solo país y consentimiento.
-- No puede crearla (la crea el trigger), ni cambiar su id o su email, ni borrarla
-- (el "borrar todo" de la etapa 3 se hace del lado del servidor).
grant select on public.familias to authenticated;
grant update (pais, consentimiento_version, consentimiento_fecha) on public.familias to authenticated;

grant select, insert, update, delete on public.chicos, public.sesiones, public.paginas,
  public.palabras, public.audios to authenticated;

-- -----------------------------------------------------------------------------
-- Row Level Security
-- -----------------------------------------------------------------------------

alter table public.familias enable row level security;
alter table public.chicos enable row level security;
alter table public.sesiones enable row level security;
alter table public.paginas enable row level security;
alter table public.palabras enable row level security;
alter table public.audios enable row level security;

-- FORCE hace que RLS aplique incluso al dueño de la tabla.
alter table public.familias force row level security;
alter table public.chicos force row level security;
alter table public.sesiones force row level security;
alter table public.paginas force row level security;
alter table public.palabras force row level security;
alter table public.audios force row level security;

-- familias
create policy "familias: ver la propia" on public.familias
  for select to authenticated
  using (id = (select auth.uid()));

create policy "familias: actualizar la propia" on public.familias
  for update to authenticated
  using (id = (select auth.uid()))
  with check (id = (select auth.uid()));

-- chicos
create policy "chicos: ver los de mi familia" on public.chicos
  for select to authenticated
  using (familia_id = (select auth.uid()));

create policy "chicos: crear en mi familia" on public.chicos
  for insert to authenticated
  with check (familia_id = (select auth.uid()));

create policy "chicos: actualizar los de mi familia" on public.chicos
  for update to authenticated
  using (familia_id = (select auth.uid()))
  with check (familia_id = (select auth.uid()));

create policy "chicos: borrar los de mi familia" on public.chicos
  for delete to authenticated
  using (familia_id = (select auth.uid()));

-- sesiones
create policy "sesiones: ver las de mis chicos" on public.sesiones
  for select to authenticated
  using ((select private.es_mi_chico(chico_id)));

create policy "sesiones: crear para mis chicos" on public.sesiones
  for insert to authenticated
  with check ((select private.es_mi_chico(chico_id)));

create policy "sesiones: actualizar las de mis chicos" on public.sesiones
  for update to authenticated
  using ((select private.es_mi_chico(chico_id)))
  with check ((select private.es_mi_chico(chico_id)));

create policy "sesiones: borrar las de mis chicos" on public.sesiones
  for delete to authenticated
  using ((select private.es_mi_chico(chico_id)));

-- paginas
create policy "paginas: ver las de mis sesiones" on public.paginas
  for select to authenticated
  using ((select private.es_mi_sesion(sesion_id)));

create policy "paginas: crear en mis sesiones" on public.paginas
  for insert to authenticated
  with check ((select private.es_mi_sesion(sesion_id)));

create policy "paginas: actualizar las de mis sesiones" on public.paginas
  for update to authenticated
  using ((select private.es_mi_sesion(sesion_id)))
  with check ((select private.es_mi_sesion(sesion_id)));

create policy "paginas: borrar las de mis sesiones" on public.paginas
  for delete to authenticated
  using ((select private.es_mi_sesion(sesion_id)));

-- palabras
create policy "palabras: ver las de mis paginas" on public.palabras
  for select to authenticated
  using ((select private.es_mi_pagina(pagina_id)));

create policy "palabras: crear en mis paginas" on public.palabras
  for insert to authenticated
  with check ((select private.es_mi_pagina(pagina_id)));

create policy "palabras: actualizar las de mis paginas" on public.palabras
  for update to authenticated
  using ((select private.es_mi_pagina(pagina_id)))
  with check ((select private.es_mi_pagina(pagina_id)));

create policy "palabras: borrar las de mis paginas" on public.palabras
  for delete to authenticated
  using ((select private.es_mi_pagina(pagina_id)));

-- audios
create policy "audios: ver los de mis sesiones" on public.audios
  for select to authenticated
  using ((select private.es_mi_sesion(sesion_id)));

create policy "audios: crear en mis sesiones" on public.audios
  for insert to authenticated
  with check ((select private.es_mi_sesion(sesion_id)));

create policy "audios: actualizar los de mis sesiones" on public.audios
  for update to authenticated
  using ((select private.es_mi_sesion(sesion_id)))
  with check ((select private.es_mi_sesion(sesion_id)));

create policy "audios: borrar los de mis sesiones" on public.audios
  for delete to authenticated
  using ((select private.es_mi_sesion(sesion_id)));
