-- =====================================================================
--  ACTUALIZACIÓN 11 · Trabajos del día, historial de tareas y encargado de equipo
--  Pegue todo el contenido en Supabase > SQL Editor > New query y toque Run.
--  Necesita la actualización 10. Se puede ejecutar más de una vez.
-- =====================================================================

-- A) Cada trabajo guarda cuándo se inició y quién lo inició. El reporte final guarda los trabajos del día.
alter table public.tareas   add column if not exists inicio timestamptz;
alter table public.tareas   add column if not exists inicio_por uuid references public.perfiles(id) on delete set null;
alter table public.reportes add column if not exists trabajos jsonb not null default '[]';
grant update (inicio, inicio_por) on public.tareas to authenticated;

-- B) Encargado de equipo: asigna tareas y ve los reportes de su misma área, o de su misma empresa si es externo.
alter table public.perfiles add column if not exists encargado boolean not null default false;
create or replace function public.de_mi_equipo(p text) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce(public.activo() and exists (
    select 1 from public.perfiles y join public.perfiles x on x.rol = y.rol and x.id <> y.id
    where y.id = auth.uid() and y.encargado and x.id::text = p
      and ((y.rol::text = 'personal' and x.area = y.area)
        or (y.rol::text = 'externo' and lower(x.empresa) = lower(y.empresa)))), false)
$$;
revoke execute on function public.de_mi_equipo(text) from public, anon;
grant execute on function public.de_mi_equipo(text) to authenticated;

drop policy if exists tar_ver    on public.tareas;
drop policy if exists tar_crear  on public.tareas;
drop policy if exists tar_borrar on public.tareas;
create policy tar_ver on public.tareas for select to authenticated
  using (public.es_jefe() or public.tarea_mia(para) or public.de_mi_equipo(para));
create policy tar_crear on public.tareas for insert to authenticated
  with check (de = auth.uid() and estado = 'pendiente' and hecha_por is null and (inicio_por is null or inicio_por = auth.uid())
    and (public.es_jefe() or (public.activo() and para = auth.uid()::text) or public.de_mi_equipo(para)));
-- Cada persona puede quitar lo que ella misma registró y sigue pendiente. Queda en el historial.
create policy tar_borrar on public.tareas for delete to authenticated
  using (public.es_jefe() or (public.activo() and de = auth.uid() and estado = 'pendiente' and (para = auth.uid()::text or public.de_mi_equipo(para))));
drop policy if exists rep_ver on public.reportes;
create policy rep_ver on public.reportes for select to authenticated
  using (por = auth.uid() or public.es_jefe() or public.de_mi_equipo(por::text));

-- El encargado también ve las fotos de los trabajos de su equipo.
create index if not exists i_rep_fotos on public.reportes using gin (fotos);
create index if not exists i_rep_fotos_antes on public.reportes using gin (fotos_antes);
create or replace function public.foto_visible(n text) returns boolean
language sql stable security definer set search_path = '' as $$
  select public.es_jefe()
    or (public.es_conserjeria() and exists (select 1 from public.novedades where fotos @> array[n]))
    or (public.activo() and exists (select 1 from public.tareas
        where (fotos @> array[n] or fotos_antes @> array[n]) and (public.tarea_mia(para) or public.de_mi_equipo(para))))
    or (public.activo() and exists (select 1 from public.reportes
        where (fotos @> array[n] or fotos_antes @> array[n]) and public.de_mi_equipo(por::text)))
$$;

-- C) Historial: la base de datos anota cada paso de una tarea, con su propia hora. Nadie lo puede modificar desde la app.
create table if not exists public.tareas_hist (
  id bigint generated always as identity primary key,
  tarea uuid not null,
  ts timestamptz not null default now(),
  por uuid references public.perfiles(id) on delete set null,
  evento text not null check (evento in ('asignada', 'iniciada', 'realizada', 'no realizada', 'reabierta', 'borrada')),
  para text not null, que text not null, nota text,
  fotos text[] not null default '{}', fotos_antes text[] not null default '{}'
);
create index if not exists i_his_tarea on public.tareas_hist (tarea);
create index if not exists i_his_ts    on public.tareas_hist (ts desc);
alter table public.tareas_hist enable row level security;
drop policy if exists his_ver on public.tareas_hist;
create policy his_ver on public.tareas_hist for select to authenticated
  using (public.es_jefe() or public.tarea_mia(para) or public.de_mi_equipo(para));
revoke all on public.tareas_hist from authenticated, anon;
grant select on public.tareas_hist to authenticated;

create or replace function public.tareas_anotar() returns trigger
language plpgsql security definer set search_path = '' as $$
declare yo uuid := auth.uid();
begin
  if tg_op = 'DELETE' then
    insert into public.tareas_hist (tarea, por, evento, para, que, nota, fotos, fotos_antes)
      values (old.id, yo, 'borrada', old.para, old.que, old.nota, old.fotos, old.fotos_antes);
    return null;
  end if;
  -- Desde la app se usa la hora de la base de datos. Las fechas propias solo valen al cargar datos desde Supabase.
  if tg_op = 'INSERT' then
    insert into public.tareas_hist (tarea, ts, por, evento, para, que)
      values (new.id, case when yo is null then new.ts else now() end, new.de, 'asignada', new.para, new.que);
  end if;
  if new.inicio is not null and (tg_op = 'INSERT' or old.inicio is null) then
    insert into public.tareas_hist (tarea, ts, por, evento, para, que, fotos_antes)
      values (new.id, case when yo is null then new.inicio else now() end, coalesce(yo, new.inicio_por), 'iniciada', new.para, new.que, new.fotos_antes);
  end if;
  if new.estado <> 'pendiente' and (tg_op = 'INSERT' or old.estado = 'pendiente') then
    insert into public.tareas_hist (tarea, ts, por, evento, para, que, nota, fotos, fotos_antes)
      values (new.id, case when yo is null then coalesce(new.hecha_ts, now()) else now() end, coalesce(yo, new.hecha_por),
        case new.estado when 'hecha' then 'realizada' else 'no realizada' end, new.para, new.que, new.nota, new.fotos, new.fotos_antes);
  elsif tg_op = 'UPDATE' and new.estado = 'pendiente' and old.estado <> 'pendiente' then
    insert into public.tareas_hist (tarea, por, evento, para, que) values (new.id, yo, 'reabierta', new.para, new.que);
  end if;
  return null;
end $$;
revoke execute on function public.tareas_anotar() from public, anon, authenticated;
drop trigger if exists tareas_anotar on public.tareas;
create trigger tareas_anotar after insert or update or delete on public.tareas for each row execute function public.tareas_anotar();

-- Las tareas que ya existían parten con lo que se sabe de ellas.
insert into public.tareas_hist (tarea, ts, por, evento, para, que)
  select id, ts, de, 'asignada', para, que from public.tareas t where not exists (select 1 from public.tareas_hist h where h.tarea = t.id);
insert into public.tareas_hist (tarea, ts, por, evento, para, que, nota, fotos, fotos_antes)
  select id, coalesce(hecha_ts, ts), hecha_por, case estado when 'hecha' then 'realizada' else 'no realizada' end, para, que, nota, fotos, fotos_antes
  from public.tareas t where estado <> 'pendiente' and not exists (select 1 from public.tareas_hist h where h.tarea = t.id and h.evento in ('realizada', 'no realizada'));

select evento, count(*) from public.tareas_hist group by 1 order by 1;
