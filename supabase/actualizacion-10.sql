-- Relevo · Actualización 10. Pegue todo el contenido en Supabase > SQL Editor y toque Run.
-- Va después de actualizacion-9.sql. Se puede ejecutar más de una vez.
-- Agrega llaves y encargos (cargo fijo), que parten apagados: se agregan en Funciones, con el usuario administrador.
-- Agrega también las fotos de antes y después en los reportes y en las tareas.

-- A) Inventario de llaves. Con nombre, se controla cada llave. Sin nombre, solo la cantidad total de esa torre o espacio.
create table if not exists public.llaves (
  id uuid primary key default gen_random_uuid(),
  grupo text not null,
  nombre text,
  cantidad int not null default 1 check (cantidad between 1 and 999),
  activa boolean not null default true
);
create unique index if not exists u_llaves on public.llaves (lower(grupo), lower(coalesce(nombre, ''))) where activa;

-- B) Préstamos y extravíos. Siguen abiertos hasta que la llave se devuelve, aparece o se repone.
create table if not exists public.llaves_mov (
  id uuid primary key default gen_random_uuid(),
  ts timestamptz not null default now(),
  llave uuid not null references public.llaves(id) on delete cascade,
  tipo text not null check (tipo in ('prestamo', 'extravio')),
  cantidad int not null default 1 check (cantidad between 1 and 999),
  cual text, quien text, depto text, nota text,
  por uuid not null default auth.uid() references public.perfiles(id),
  cierre timestamptz,
  cierre_por uuid references public.perfiles(id),
  perdida boolean not null default false,
  check (tipo = 'extravio' or quien is not null)
);
create index if not exists i_llm_ts on public.llaves_mov (ts desc);

-- C) Encargos: objetos que una persona deja en conserjería para que otra los retire.
create table if not exists public.encargos (
  id uuid primary key default gen_random_uuid(),
  ts timestamptz not null default now(),
  que text not null, deja text not null, para text not null,
  depto text, lugar text, retira_el date, obs text,
  por uuid not null default auth.uid() references public.perfiles(id),
  entrega timestamptz,
  entregado_a text,
  entrega_por uuid references public.perfiles(id)
);
create index if not exists i_enc_ts on public.encargos (ts desc);

-- D) Revisión de llaves y encargos en cada cambio de turno.
create table if not exists public.revisiones (
  id uuid primary key default gen_random_uuid(),
  ts timestamptz not null default now(),
  turno uuid references public.turnos(id) on delete cascade,
  detalle jsonb not null,
  por uuid not null default auth.uid() references public.perfiles(id)
);
create index if not exists i_rev_ts on public.revisiones (ts desc);

-- E) Seguridad: las ven y registran guardias, conserjes, jefatura y administrador. El inventario lo cambia la jefatura.
--    Lo registrado no se modifica: solo se puede cerrar un préstamo, un extravío o un encargo, una vez. Solo el administrador puede borrar.
alter table public.llaves     enable row level security;
alter table public.llaves_mov enable row level security;
alter table public.encargos   enable row level security;
alter table public.revisiones enable row level security;
do $$
declare p record;
begin
  for p in select policyname, tablename from pg_policies
           where schemaname = 'public' and tablename in ('llaves', 'llaves_mov', 'encargos', 'revisiones') loop
    execute format('drop policy %I on public.%I', p.policyname, p.tablename);
  end loop;
end $$;
create policy lla_ver     on public.llaves for select to authenticated using (public.es_conserjeria());
create policy lla_crear   on public.llaves for insert to authenticated with check (public.es_jefe());
create policy lla_cambiar on public.llaves for update to authenticated using (public.es_jefe()) with check (public.es_jefe());
create policy lla_borrar  on public.llaves for delete to authenticated using (public.es_admin());

create policy llm_ver    on public.llaves_mov for select to authenticated using (public.es_conserjeria());
create policy llm_crear  on public.llaves_mov for insert to authenticated
  with check (public.es_conserjeria() and por = auth.uid() and cierre is null and cierre_por is null and not perdida);
create policy llm_cerrar on public.llaves_mov for update to authenticated
  using (public.es_conserjeria() and cierre is null) with check (public.es_conserjeria() and cierre is not null and cierre_por = auth.uid());
create policy llm_borrar on public.llaves_mov for delete to authenticated using (public.es_admin());

create policy enc_ver      on public.encargos for select to authenticated using (public.es_conserjeria());
create policy enc_crear    on public.encargos for insert to authenticated
  with check (public.es_conserjeria() and por = auth.uid() and entrega is null and entregado_a is null and entrega_por is null);
create policy enc_entregar on public.encargos for update to authenticated
  using (public.es_conserjeria() and entrega is null) with check (public.es_conserjeria() and entrega is not null and entrega_por = auth.uid());
create policy enc_borrar   on public.encargos for delete to authenticated using (public.es_admin());

create policy rev_ver    on public.revisiones for select to authenticated using (public.es_conserjeria());
create policy rev_crear  on public.revisiones for insert to authenticated with check (public.es_conserjeria() and por = auth.uid());
create policy rev_borrar on public.revisiones for delete to authenticated using (public.es_admin());

revoke update on public.llaves, public.llaves_mov, public.encargos, public.revisiones from authenticated, anon;
grant select, insert, delete on public.llaves, public.llaves_mov, public.encargos, public.revisiones to authenticated;
grant update (cantidad, activa) on public.llaves to authenticated;
grant update (cierre, cierre_por, perdida) on public.llaves_mov to authenticated;
grant update (entrega, entregado_a, entrega_por) on public.encargos to authenticated;

-- F) Fotos de antes y después. En "fotos" queda el resultado. Si la jefatura solicita una foto, la tarea no se puede marcar realizada sin ella.
alter table public.reportes add column if not exists fotos_antes text[] not null default '{}';
alter table public.tareas add column if not exists fotos text[] not null default '{}';
alter table public.tareas add column if not exists fotos_antes text[] not null default '{}';
alter table public.tareas add column if not exists pide_foto boolean not null default false;
grant update (fotos, fotos_antes) on public.tareas to authenticated;
drop policy if exists tar_responder on public.tareas;
create policy tar_responder on public.tareas for update to authenticated
  using (public.es_jefe() or (public.tarea_mia(para) and (estado = 'pendiente' or hecha_por = auth.uid())))
  with check ((public.es_jefe() or public.tarea_mia(para))
    and ((estado = 'pendiente' and hecha_por is null) or (estado <> 'pendiente' and hecha_por = auth.uid()))
    and (estado <> 'hecha' or not pide_foto or cardinality(fotos) > 0));

-- Cada foto la ven quien la subió, la jefatura y las personas que tienen acceso al registro donde aparece.
create index if not exists i_nov_fotos on public.novedades using gin (fotos);
create index if not exists i_tar_fotos on public.tareas using gin (fotos);
create index if not exists i_tar_fotos_antes on public.tareas using gin (fotos_antes);
create or replace function public.foto_visible(n text) returns boolean
language sql stable security definer set search_path = '' as $$
  select public.es_jefe()
    or (public.es_conserjeria() and exists (select 1 from public.novedades where fotos @> array[n]))
    or (public.activo() and exists (select 1 from public.tareas where (fotos @> array[n] or fotos_antes @> array[n]) and public.tarea_mia(para)))
$$;
revoke execute on function public.foto_visible(text) from public, anon;
grant execute on function public.foto_visible(text) to authenticated;
drop policy if exists fotos_ver on storage.objects;
create policy fotos_ver on storage.objects for select to authenticated
  using (bucket_id = 'fotos' and public.activo()
    and ((storage.foldername(name))[1] = auth.uid()::text
      or (coalesce((storage.foldername(name))[2], '') = 'perfil' and public.mi_rol()::text <> 'externo')
      or public.foto_visible(name)));

-- G) Son datos personales: los préstamos cerrados se borran al año y los encargos entregados, a los 90 días.
create extension if not exists pg_cron with schema pg_catalog;
select cron.schedule('limpiar-llaves-encargos', '45 9 * * *', $$
  delete from public.llaves_mov where cierre < now() - interval '1 year';
  delete from public.encargos where entrega < now() - interval '90 days'
$$);
