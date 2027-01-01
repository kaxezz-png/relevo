-- Relevo · Actualización 8. Pegue todo el contenido en Supabase > SQL Editor y toque Run.
-- Va después de actualizacion-7.sql. Se puede ejecutar más de una vez.
-- Agrega visitas y personas externas, fotos del equipo y cumpleaños. En la app parten apagadas: se agregan en Funciones, con el usuario administrador.

-- A) Visitas y externos: quién entró, a qué depto y a qué hora. El RUT puede quedar vacío.
--    Si viene a trabajar (pintor, piscina), "motivo" guarda su empresa u oficio, "depto" el lugar y "salida" cuándo se fue.
create table if not exists public.visitas (
  id uuid primary key default gen_random_uuid(),
  entrada timestamptz not null default now(),
  nombre text not null, rut text, depto text not null,
  por uuid not null default auth.uid() references public.perfiles(id)
);
alter table public.visitas add column if not exists motivo text;
alter table public.visitas add column if not exists salida timestamptz;
create index if not exists i_vis_entrada on public.visitas (entrada desc);

-- B) Seguridad: la ven y crean guardias, conserjes, jefatura y administrador.
--    Lo único que se puede cambiar es marcar la salida, una vez. Solo el administrador puede borrar.
alter table public.visitas enable row level security;
drop policy if exists vis_ver    on public.visitas;
drop policy if exists vis_crear  on public.visitas;
drop policy if exists vis_salida on public.visitas;
drop policy if exists vis_borrar on public.visitas;
create policy vis_ver    on public.visitas for select to authenticated using (public.es_conserjeria());
create policy vis_crear  on public.visitas for insert to authenticated with check (public.es_conserjeria() and por = auth.uid());
create policy vis_salida on public.visitas for update to authenticated using (public.es_conserjeria() and salida is null) with check (public.es_conserjeria());
create policy vis_borrar on public.visitas for delete to authenticated using (public.es_admin());
revoke update on public.visitas from authenticated, anon;
grant select, insert, delete, update (salida) on public.visitas to authenticated;

-- C) Son datos personales: cada día se borran las que pasaron el plazo elegido en Funciones (30 días si no se cambia).
create extension if not exists pg_cron with schema pg_catalog;
select cron.schedule('limpiar-visitas', '40 9 * * *', $$
  delete from public.visitas where entrada < now() - make_interval(days =>
    coalesce((select (reglas->>'visDays')::int from public.config where id = 1), 30))
$$);

-- D) Ficha de cada persona: foto y cumpleaños (mes-día, sin el año). Es voluntaria.
create table if not exists public.fichas (
  usuario uuid primary key default auth.uid() references public.perfiles(id) on delete cascade,
  foto text,
  cumple text check (cumple ~ '^(0[1-9]|1[0-2])-(0[1-9]|[12][0-9]|3[01])$')
);
-- La ve el equipo, no el personal externo. Cada persona cambia la suya; el administrador, todas.
alter table public.fichas enable row level security;
drop policy if exists fic_ver    on public.fichas;
drop policy if exists fic_crear  on public.fichas;
drop policy if exists fic_editar on public.fichas;
drop policy if exists fic_borrar on public.fichas;
create policy fic_ver    on public.fichas for select to authenticated using (public.activo() and public.mi_rol()::text <> 'externo');
create policy fic_crear  on public.fichas for insert to authenticated with check (public.es_admin() or (usuario = auth.uid() and public.activo() and public.mi_rol()::text <> 'externo'));
create policy fic_editar on public.fichas for update to authenticated
  using (public.es_admin() or (usuario = auth.uid() and public.activo())) with check (public.es_admin() or (usuario = auth.uid() and public.activo()));
create policy fic_borrar on public.fichas for delete to authenticated using (public.es_admin() or (usuario = auth.uid() and public.activo()));
grant select, insert, update, delete on public.fichas to authenticated;

-- E) Fotos de perfil: van en la carpeta "perfil" de cada persona. Solo esas se pueden borrar;
--    las fotos de novedades y reportes quedan como respaldo.
drop policy if exists fotos_ver           on storage.objects;
drop policy if exists fotos_perfil_subir  on storage.objects;
drop policy if exists fotos_perfil_borrar on storage.objects;
create policy fotos_ver on storage.objects for select to authenticated
  using (bucket_id = 'fotos' and public.activo()
    and (coalesce((storage.foldername(name))[2], '') <> 'perfil' or public.mi_rol()::text <> 'externo'));
create policy fotos_perfil_subir on storage.objects for insert to authenticated
  with check (bucket_id = 'fotos' and public.es_admin() and (storage.foldername(name))[2] = 'perfil');
create policy fotos_perfil_borrar on storage.objects for delete to authenticated
  using (bucket_id = 'fotos' and public.activo() and (storage.foldername(name))[2] = 'perfil'
    and ((storage.foldername(name))[1] = auth.uid()::text or public.es_admin()));
