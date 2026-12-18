-- =====================================================================
--  PRIMER ADMINISTRADOR
--  1) En Supabase > Authentication > Users > Add user > Create new user:
--       Email:    admin@bitacora.example.com
--       Password: (tu clave, mínimo 8 caracteres)
--       Marca "Auto Confirm User".
--  2) Cambia el nombre de abajo si quieres y ejecuta este archivo en SQL Editor.
--  Después entras a la app con usuario "admin" y esa clave.
-- =====================================================================
insert into public.perfiles (id, usuario, nombre, rol)
select id, 'admin', 'Camilo Muñoz', 'admin'
from auth.users
where email = 'admin@bitacora.example.com'
on conflict (id) do update set rol = 'admin', activo = true;
