-- Relevo · Actualización 6 (incluye la 5). Pegue todo el contenido en Supabase > SQL Editor y toque Run.
-- Se puede ejecutar más de una vez.

-- A) Avisos que enlazan a un reporte
alter table public.avisos add column if not exists ref text;

-- B) Estacionamientos de visita V1 a V60
update public.config
set estacionamientos = (select array_agg('V' || g order by g) from generate_series(1, 60) g)
where id = 1;

-- C) Cargos nuevos

-- 1) Dos cargos nuevos en la lista de roles
alter type public.rol add value if not exists 'conserje';
alter type public.rol add value if not exists 'externo';

-- 2) Datos nuevos del perfil: empresa (para externos) y fecha en que termina el acceso
alter table public.perfiles add column if not exists empresa text;
alter table public.perfiles add column if not exists vence date;

-- 3) Datos nuevos del reporte: empresa y lugar del trabajo (para externos)
alter table public.reportes add column if not exists empresa text;
alter table public.reportes add column if not exists lugar text;

-- 4) Un usuario con acceso vencido queda fuera, igual que uno desactivado
create or replace function public.mi_rol() returns public.rol
language sql stable security definer set search_path = public as $$
  select rol from public.perfiles
  where id = auth.uid() and activo
    and (vence is null or vence >= (now() at time zone 'America/Santiago')::date)
$$;

-- 5) El conserje trabaja igual que el guardia en portería
create or replace function public.es_conserjeria() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce(public.mi_rol()::text in ('admin','jefatura','guardia','conserje'), false)
$$;

-- 6) Avisos: "Conserjes y guardias" llega a ambos cargos; "Todos" no incluye a externos
drop policy if exists avi_ver on public.avisos;
create policy avi_ver on public.avisos for select to authenticated using (
  public.activo() and (
    public.es_jefe() or de = auth.uid()
    or (para = 'todos' and public.mi_rol()::text <> 'externo')
    or (para in ('conserjeria','guardia') and public.mi_rol()::text in ('guardia','conserje'))
    or para = public.mi_rol()::text or para = auth.uid()::text));
