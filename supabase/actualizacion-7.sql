-- Relevo · Actualización 7. Pegue todo el contenido en Supabase > SQL Editor y toque Run.
-- Va después de 01-esquema.sql y actualizacion-6.sql. Se puede ejecutar más de una vez.
-- Agrega lo que la app ya usa y faltaba en estos archivos.

-- A) Cómo entró la visita: "Con QR de invitación" o "Sin QR"
alter table public.estacionamientos add column if not exists metodo text;

-- B) Registros de estacionamientos de visita (recorridos)
create table if not exists public.rondas (
  id uuid primary key default gen_random_uuid(),
  ts timestamptz not null default now(),
  items jsonb not null default '{"found":[],"missing":[]}',
  obs text,
  por uuid not null default auth.uid() references public.perfiles(id)
);
create index if not exists i_ron_ts on public.rondas (ts desc);

-- C) Seguridad: la ven y crean guardias, conserjes, jefatura y administrador
alter table public.rondas enable row level security;
drop policy if exists ron_ver    on public.rondas;
drop policy if exists ron_crear  on public.rondas;
drop policy if exists ron_borrar on public.rondas;
create policy ron_ver    on public.rondas for select to authenticated using (public.es_conserjeria());
create policy ron_crear  on public.rondas for insert to authenticated with check (public.es_conserjeria() and por = auth.uid());
create policy ron_borrar on public.rondas for delete to authenticated using (public.es_admin());

-- D) Acceso de la app a las tablas (Data API). En proyectos nuevos, Supabase puede
--    no darlo por defecto. Esto abre la tabla solo a quien inició sesión; las reglas
--    RLS siguen decidiendo qué filas ve cada cargo. "anon" (sin sesión) queda fuera.
grant usage on schema public to authenticated, service_role;
grant select, insert, update, delete on
  public.perfiles, public.config, public.turnos, public.estacionamientos, public.encomiendas,
  public.novedades, public.recados, public.reportes, public.avisos, public.lecturas,
  public.permisos, public.rondas
to authenticated;
-- La función gestionar-usuarios crea y edita perfiles con la llave secreta.
grant select, insert, update on public.perfiles to service_role;
