-- =====================================================================
--  BITÁCORA DE CONSERJERÍA · Esquema de base de datos para Supabase
--  Pegue todo el contenido en Supabase > SQL Editor > New query y toque Run.
--  Se puede ejecutar más de una vez sin romper nada.
-- =====================================================================

-- ---------- Roles y perfiles ----------
do $$ begin
  create type public.rol as enum ('admin','jefatura','guardia','personal');
exception when duplicate_object then null; end $$;

create table if not exists public.perfiles (
  id        uuid primary key references auth.users(id) on delete cascade,
  usuario   text not null unique,
  nombre    text not null,
  rol       public.rol not null default 'personal',
  area      text,
  activo    boolean not null default true,
  creado    timestamptz not null default now()
);

-- Funciones de apoyo: preguntan el rol de quien está conectado.
-- "security definer" permite leer perfiles sin caer en un ciclo de permisos.
create or replace function public.mi_rol() returns public.rol
language sql stable security definer set search_path = public as $$
  select rol from public.perfiles where id = auth.uid() and activo
$$;
create or replace function public.es_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce(public.mi_rol() = 'admin', false)
$$;
create or replace function public.es_jefe() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce(public.mi_rol() in ('admin','jefatura'), false)
$$;
create or replace function public.es_conserjeria() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce(public.mi_rol() in ('admin','jefatura','guardia'), false)
$$;
create or replace function public.activo() returns boolean
language sql stable security definer set search_path = public as $$
  select public.mi_rol() is not null
$$;

-- ---------- Configuración del condominio (una sola fila) ----------
create table if not exists public.config (
  id                  int primary key default 1 check (id = 1),
  reglas              jsonb  not null,
  areas               jsonb  not null,
  estacionamientos    text[] not null,
  patentes_residentes text[] not null default '{}'
);
insert into public.config (id, reglas, areas, estacionamientos)
values (1,
  '{"pkgWarn":2,"pkgMax":3,"visitHours":4,"plateRepeat":3,"plateDays":30}',
  '{"Aseo":["Hall y ascensores","Escaleras","Sala de basura","Quincho"],
    "Jardinería":["Riego","Corte de pasto","Poda","Recolección de hojas"],
    "Reciclaje":["Retiro de contenedores","Separación de cartón","Limpieza de sala de reciclaje"],
    "Talleres y mantención":["Revisión de bombas","Reparaciones menores","Cambio de ampolletas"]}',
  '{V1,V2,V3,V4,V5,V6}')
on conflict (id) do nothing;

-- ---------- Libro de conserjería ----------
create table if not exists public.turnos (
  id uuid primary key default gen_random_uuid(),
  ts timestamptz not null default now(),
  recibe text not null, entrega text not null, guardias text, equipos text, obs text,
  por uuid not null default auth.uid() references public.perfiles(id)
);
create table if not exists public.estacionamientos (
  id uuid primary key default gen_random_uuid(),
  patente text not null, lugar text not null, depto text not null,
  entrada timestamptz not null default now(), salida timestamptz,
  por uuid not null default auth.uid() references public.perfiles(id)
);
create table if not exists public.encomiendas (
  id uuid primary key default gen_random_uuid(),
  depto text not null, empresa text, ubicacion text, obs text,
  llegada timestamptz not null default now(), retiro timestamptz, retira text,
  por uuid not null default auth.uid() references public.perfiles(id)
);
create table if not exists public.novedades (
  id uuid primary key default gen_random_uuid(),
  ts timestamptz not null default now(),
  tipo text not null, depto text, descripcion text not null, accion text,
  fotos text[] not null default '{}', abierta boolean not null default false,
  por uuid not null default auth.uid() references public.perfiles(id)
);
create table if not exists public.recados (
  id uuid primary key default gen_random_uuid(),
  ts timestamptz not null default now(),
  para text not null, descripcion text not null, entregado boolean not null default false,
  por uuid not null default auth.uid() references public.perfiles(id)
);

-- ---------- Reportes del personal de áreas ----------
create table if not exists public.reportes (
  id uuid primary key default gen_random_uuid(),
  ts timestamptz not null default now(),
  area text, tareas jsonb not null default '[]', extra text, obs text,
  fotos text[] not null default '{}',
  por uuid not null default auth.uid() references public.perfiles(id)
);

-- ---------- Avisos y mensajes internos ----------
-- para: 'todos' | 'guardia' | 'personal' | 'jefatura' | id de una persona
create table if not exists public.avisos (
  id uuid primary key default gen_random_uuid(),
  ts timestamptz not null default now(),
  de uuid not null default auth.uid() references public.perfiles(id) on delete cascade,
  para text not null, titulo text not null, cuerpo text not null,
  importante boolean not null default false
);
create table if not exists public.lecturas (
  aviso   uuid not null references public.avisos(id) on delete cascade,
  usuario uuid not null default auth.uid() references public.perfiles(id) on delete cascade,
  ts timestamptz not null default now(),
  primary key (aviso, usuario)
);

-- ---------- Solicitudes de permiso ----------
create table if not exists public.permisos (
  id uuid primary key default gen_random_uuid(),
  ts timestamptz not null default now(),
  por uuid not null default auth.uid() references public.perfiles(id) on delete cascade,
  tipo text not null, desde date not null, hasta date, hora text, motivo text not null,
  estado text not null default 'pendiente' check (estado in ('pendiente','aprobado','rechazado')),
  respuesta text, resp_por uuid references public.perfiles(id), resp_ts timestamptz
);

-- ---------- Índices para que las consultas vayan rápido ----------
create index if not exists i_est_entrada on public.estacionamientos (entrada desc);
create index if not exists i_est_patente on public.estacionamientos (patente);
create index if not exists i_enc_llegada on public.encomiendas (llegada desc);
create index if not exists i_nov_ts      on public.novedades (ts desc);
create index if not exists i_avi_ts      on public.avisos (ts desc);
create index if not exists i_per_ts      on public.permisos (ts desc);

-- =====================================================================
--  SEGURIDAD (RLS): la propia base de datos decide quién ve qué.
-- =====================================================================
alter table public.perfiles         enable row level security;
alter table public.config           enable row level security;
alter table public.turnos           enable row level security;
alter table public.estacionamientos enable row level security;
alter table public.encomiendas      enable row level security;
alter table public.novedades        enable row level security;
alter table public.recados          enable row level security;
alter table public.reportes         enable row level security;
alter table public.avisos           enable row level security;
alter table public.lecturas         enable row level security;
alter table public.permisos         enable row level security;

-- Borra políticas anteriores para poder volver a ejecutar este archivo.
do $$ declare r record; begin
  for r in select policyname, tablename from pg_policies where schemaname = 'public' loop
    execute format('drop policy %I on public.%I', r.policyname, r.tablename);
  end loop;
end $$;

-- Perfiles: todos los activos ven nombres; solo el administrador cambia.
create policy perfiles_ver    on public.perfiles for select to authenticated using (public.activo() or id = auth.uid());
create policy perfiles_admin  on public.perfiles for all    to authenticated using (public.es_admin()) with check (public.es_admin());

-- Configuración: todos leen; solo el administrador modifica.
create policy config_ver   on public.config for select to authenticated using (public.activo());
create policy config_admin on public.config for update to authenticated using (public.es_admin()) with check (public.es_admin());

-- Libro de conserjería: guardias, jefatura y administrador.
create policy turnos_ver   on public.turnos for select to authenticated using (public.es_conserjeria());
create policy turnos_crear on public.turnos for insert to authenticated with check (public.es_conserjeria() and por = auth.uid());
create policy turnos_borrar on public.turnos for delete to authenticated using (public.es_admin());

create policy est_ver    on public.estacionamientos for select to authenticated using (public.es_conserjeria());
create policy est_crear  on public.estacionamientos for insert to authenticated with check (public.es_conserjeria() and por = auth.uid());
create policy est_editar on public.estacionamientos for update to authenticated using (public.es_conserjeria()) with check (public.es_conserjeria());
create policy est_borrar on public.estacionamientos for delete to authenticated using (public.es_admin());

create policy enc_ver    on public.encomiendas for select to authenticated using (public.es_conserjeria());
create policy enc_crear  on public.encomiendas for insert to authenticated with check (public.es_conserjeria() and por = auth.uid());
create policy enc_editar on public.encomiendas for update to authenticated using (public.es_conserjeria()) with check (public.es_conserjeria());
create policy enc_borrar on public.encomiendas for delete to authenticated using (public.es_admin());

create policy nov_ver    on public.novedades for select to authenticated using (public.es_conserjeria());
create policy nov_crear  on public.novedades for insert to authenticated with check (public.es_conserjeria() and por = auth.uid());
create policy nov_editar on public.novedades for update to authenticated using (public.es_conserjeria()) with check (public.es_conserjeria());
create policy nov_borrar on public.novedades for delete to authenticated using (public.es_admin());

create policy rec_ver    on public.recados for select to authenticated using (public.es_conserjeria());
create policy rec_crear  on public.recados for insert to authenticated with check (public.es_conserjeria() and por = auth.uid());
create policy rec_editar on public.recados for update to authenticated using (public.es_conserjeria()) with check (public.es_conserjeria());
create policy rec_borrar on public.recados for delete to authenticated using (public.es_admin());

-- Reportes: cada persona envía y ve los suyos; jefatura ve todos.
create policy rep_ver   on public.reportes for select to authenticated using (por = auth.uid() or public.es_jefe());
create policy rep_crear on public.reportes for insert to authenticated with check (public.activo() and por = auth.uid());

-- Avisos: jefatura escribe a quien quiera; el resto solo a jefatura.
create policy avi_ver on public.avisos for select to authenticated using (
  public.activo() and (
    public.es_jefe() or de = auth.uid() or para = 'todos'
    or para = public.mi_rol()::text or para = auth.uid()::text));
create policy avi_crear on public.avisos for insert to authenticated with check (
  de = auth.uid() and (public.es_jefe() or (public.activo() and para = 'jefatura')));
create policy avi_borrar on public.avisos for delete to authenticated using (public.es_jefe());

-- Lecturas: cada uno marca las suyas; jefatura y quien envió ven quién leyó.
create policy lec_crear on public.lecturas for insert to authenticated with check (usuario = auth.uid() and public.activo());
create policy lec_ver on public.lecturas for select to authenticated using (
  usuario = auth.uid() or public.es_jefe()
  or exists (select 1 from public.avisos a where a.id = aviso and a.de = auth.uid()));

-- Permisos: cada uno pide y ve los suyos; solo jefatura responde.
create policy per_ver   on public.permisos for select to authenticated using (por = auth.uid() or public.es_jefe());
create policy per_crear on public.permisos for insert to authenticated with check (
  public.activo() and por = auth.uid() and estado = 'pendiente' and resp_por is null);
create policy per_responder on public.permisos for update to authenticated using (public.es_jefe()) with check (public.es_jefe());

-- =====================================================================
--  FOTOS: carpeta privada "fotos" en Supabase Storage
-- =====================================================================
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('fotos', 'fotos', false, 5242880, array['image/jpeg','image/png','image/webp'])
on conflict (id) do nothing;

drop policy if exists fotos_subir on storage.objects;
drop policy if exists fotos_ver   on storage.objects;
create policy fotos_subir on storage.objects for insert to authenticated
  with check (bucket_id = 'fotos' and public.activo() and (storage.foldername(name))[1] = auth.uid()::text);
create policy fotos_ver on storage.objects for select to authenticated
  using (bucket_id = 'fotos' and public.activo());
