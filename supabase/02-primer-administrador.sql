-- =====================================================================
--  PRIMER ADMINISTRADOR
--  1) En Supabase > Authentication > Users > Add user > Create new user:
--       Email:    admin@bitacora.example.com
--       Password: (clave propia, mínimo 8 caracteres)
--       Marque "Auto Confirm User".
--  2) Cambie el nombre indicado abajo, si corresponde, y ejecute este archivo en SQL Editor.
--  Luego ingrese a la aplicación con el usuario "admin" y esa clave.
-- =====================================================================
insert into public.perfiles (id, usuario, nombre, rol)
select id, 'admin', 'Camilo Muñoz', 'admin'
from auth.users
where email = 'admin@bitacora.example.com'
on conflict (id) do update set rol = 'admin', activo = true;
