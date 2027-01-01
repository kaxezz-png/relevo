-- Relevo · Actualización 9. Pegue todo el contenido en Supabase > SQL Editor y toque Run.
-- Va después de actualizacion-8.sql. Se puede ejecutar más de una vez.
-- Agrega tareas y la fecha de ingreso de cada persona. Las tareas parten apagadas: se agregan en Funciones, con el usuario administrador.

-- A) Desde cuándo trabaja cada persona en el condominio. Solo el administrador la cambia; cada uno la ve en Mi perfil.
alter table public.perfiles add column if not exists ingreso date;

-- B) Tareas. "para" es el id de una persona, o un equipo: 'conserjeria' o 'personal'.
--    Si es para un equipo, basta con que una persona la responda.
create table if not exists public.tareas (
  id uuid primary key default gen_random_uuid(),
  ts timestamptz not null default now(),
  de uuid not null default auth.uid() references public.perfiles(id) on delete cascade,
  para text not null,
  que text not null,
  vence date,
  estado text not null default 'pendiente' check (estado in ('pendiente', 'hecha', 'no')),
  nota text,
  hecha_por uuid references public.perfiles(id),
  hecha_ts timestamptz
);
create index if not exists i_tar_ts on public.tareas (ts desc);

-- ¿La tarea es para quien está conectado?
create or replace function public.tarea_mia(para text) returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce(public.activo() and (para = auth.uid()::text
    or (para = 'conserjeria' and public.mi_rol()::text in ('guardia', 'conserje'))
    or (para = 'personal' and public.mi_rol()::text = 'personal')), false)
$$;

-- C) Seguridad: la jefatura encarga y ve todas. Cada persona ve las suyas, puede anotarse una propia y dice si la hizo.
alter table public.tareas enable row level security;
drop policy if exists tar_ver       on public.tareas;
drop policy if exists tar_crear     on public.tareas;
drop policy if exists tar_responder on public.tareas;
drop policy if exists tar_borrar    on public.tareas;
create policy tar_ver on public.tareas for select to authenticated using (public.es_jefe() or public.tarea_mia(para));
create policy tar_crear on public.tareas for insert to authenticated
  with check (de = auth.uid() and estado = 'pendiente' and hecha_por is null and (public.es_jefe() or (public.activo() and para = auth.uid()::text)));
-- Quien respondió puede deshacer. Lo que respondió otra persona solo lo reabre la jefatura.
create policy tar_responder on public.tareas for update to authenticated
  using (public.es_jefe() or (public.tarea_mia(para) and (estado = 'pendiente' or hecha_por = auth.uid())))
  with check ((public.es_jefe() or public.tarea_mia(para))
    and ((estado = 'pendiente' and hecha_por is null) or (estado <> 'pendiente' and hecha_por = auth.uid())));
create policy tar_borrar on public.tareas for delete to authenticated using (public.es_jefe());
revoke update on public.tareas from authenticated, anon;
grant select, insert, delete, update (estado, nota, hecha_por, hecha_ts) on public.tareas to authenticated;
