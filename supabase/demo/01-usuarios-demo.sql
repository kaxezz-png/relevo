-- Relevo · DEMO · 17 usuarios ficticios. SOLO para el proyecto de Supabase de la demo.
-- Antes de ejecutar: reemplace CAMBIA-ESTA-CLAVE por una clave de 8 o más caracteres.
-- No guarde la clave en GitHub: el repositorio es público.
-- Si se ejecuta de nuevo, solo cambia la clave de los usuarios de la demo.
do $$
declare
  clave text := 'CAMBIA-ESTA-CLAVE';
  r record; uid uuid; correo text;
begin
  if clave like 'CAMBIA%' or length(clave) < 8 then
    raise exception 'Primero cambie la clave de la línea 7 (mínimo 8 caracteres)';
  end if;
  if exists (select 1 from public.perfiles p join auth.users u on u.id = p.id
             where p.rol::text <> 'admin' and coalesce(u.raw_user_meta_data->>'demo','') <> 'si') then
    raise exception 'Este proyecto tiene usuarios que no son de la demo. No se cambió nada.';
  end if;
  if not exists (select 1 from auth.users where raw_user_meta_data->>'demo' = 'si')
     and (exists (select 1 from public.turnos) or exists (select 1 from public.novedades)
          or exists (select 1 from public.estacionamientos) or exists (select 1 from public.encomiendas)) then
    raise exception 'Este proyecto ya tiene registros. Revise que sea el de la demo. No se cambió nada.';
  end if;

  for r in select * from (values
    ('guardia1','Rodrigo Salinas','guardia',null),
    ('guardia2','Marcela Fuentes','guardia',null),
    ('guardia3','Héctor Valdivia','guardia',null),
    ('guardia4','Patricio Leiva','guardia',null),
    ('guardia5','Yasna Carrasco','guardia',null),
    ('guardia6','Ismael Bravo','guardia',null),
    ('guardia7','Nelson Araya','guardia',null),
    ('aseo1','Rosa Quintana','personal','Aseo'),
    ('aseo2','Gladys Merino','personal','Aseo'),
    ('aseo3','Jorge Paredes','personal','Aseo'),
    ('aseo4','Elena Cifuentes','personal','Aseo'),
    ('aseo5','Miriam Toledo','personal','Aseo'),
    ('aseo6','Óscar Benítez','personal','Aseo'),
    ('jardin1','Segundo Painemal','personal','Jardinería'),
    ('jardin2','Luis Albornoz','personal','Jardinería'),
    ('mayordomo','Ramón Escobar','jefatura',null),
    ('comite','Verónica Lagos','jefatura',null)
  ) as t(usuario, nombre, rol, area) loop
    correo := r.usuario || '@bitacora.example.com';
    select id into uid from auth.users where email = correo;
    if uid is null then
      uid := gen_random_uuid();
      insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
        raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
        confirmation_token, recovery_token, email_change, email_change_token_new)
      values ('00000000-0000-0000-0000-000000000000', uid, 'authenticated', 'authenticated', correo,
        extensions.crypt(clave, extensions.gen_salt('bf')), now(),
        '{"provider":"email","providers":["email"]}', '{"demo":"si"}', now(), now(), '', '', '', '');
      insert into auth.identities (id, user_id, provider_id, provider, identity_data, last_sign_in_at, created_at, updated_at)
      values (gen_random_uuid(), uid, uid::text, 'email',
        jsonb_build_object('sub', uid::text, 'email', correo, 'email_verified', true), now(), now(), now());
    else
      update auth.users set encrypted_password = extensions.crypt(clave, extensions.gen_salt('bf')) where id = uid;
    end if;
    insert into public.perfiles (id, usuario, nombre, rol, area)
    values (uid, r.usuario, r.nombre, r.rol::public.rol, r.area)
    on conflict (id) do nothing;
  end loop;
end $$;

select rol, coalesce(area, '—') as area, count(*) as personas from public.perfiles group by 1, 2 order by 1, 2;
