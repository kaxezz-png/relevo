-- Relevo · DEMO · Registros ficticios de los últimos días.
-- Importante: borra los registros anteriores y los vuelve a crear con fechas de hoy.
-- Al ejecutarlo recarga los datos al momento y deja programada una recarga diaria
-- a las 6:15 de Chile (5:15 en invierno, porque el reloj de la tarea usa hora UTC).
-- Se detiene si hay usuarios que no son de la demo. Se puede ejecutar las veces que sea necesario.
-- Necesita actualizacion-8.sql, actualizacion-9.sql, actualizacion-10.sql y actualizacion-11.sql (visitas, equipo, tareas, llaves, encargos y trabajos del día).
-- Para desactivar la recarga diaria: select cron.unschedule('recarga-demo');

create extension if not exists pg_cron with schema pg_catalog;

-- Esquema aparte: así la función no queda disponible desde la app.
create schema if not exists demo;
revoke all on schema demo from public;

create or replace function demo.recargar() returns void language plpgsql as $$
declare
  hoy date := (now() at time zone 'America/Santiago')::date;
  tz text := 'America/Santiago';
  g uuid[]; a uuid[]; j uuid[]; may uuid; com uuid;
  gn text[]; d int; k int; i int; dia int; t timestamptz; av uuid;
  letras text := 'BCDFGHJKLPRSTVWXYZ';
begin
  if (select count(*) from auth.users where raw_user_meta_data->>'demo' = 'si') not in (17, 18)
     or exists (select 1 from public.perfiles p join auth.users u on u.id = p.id
                where p.rol::text <> 'admin' and coalesce(u.raw_user_meta_data->>'demo','') <> 'si') then
    raise exception 'Este no parece el proyecto de la demo. No se borró nada.';
  end if;

  select array_agg(id order by usuario), array_agg(nombre order by usuario) into g, gn from public.perfiles where usuario like 'guardia_';
  select array_agg(id order by usuario) into a from public.perfiles where usuario like 'aseo_';
  select array_agg(id order by usuario) into j from public.perfiles where usuario like 'jardin_';
  select id into may from public.perfiles where usuario = 'mayordomo';
  select id into com from public.perfiles where usuario = 'comite';

  delete from public.lecturas where true;
  delete from public.avisos where true;
  delete from public.permisos where true;
  delete from public.reportes where true;
  delete from public.recados where true;
  delete from public.novedades where true;
  delete from public.revisiones where true;
  delete from public.llaves where true;
  delete from public.encargos where true;
  delete from public.turnos where true;
  delete from public.rondas where true;
  delete from public.estacionamientos where true;
  delete from public.encomiendas where true;
  delete from public.visitas where true;
  delete from public.tareas where true;
  delete from public.tareas_hist where true;

  -- Libro de turno: 3 cambios al día (06:00, 14:00, 22:00)
  k := 0;
  for d in reverse 3..0 loop
    foreach t in array array[(hoy - d + time '06:00') at time zone tz, (hoy - d + time '14:00') at time zone tz, (hoy - d + time '22:00') at time zone tz] loop
      if t < now() then
        insert into public.turnos (ts, recibe, entrega, guardias, equipos, obs, por) values (t,
          gn[(k + 1) % 7 + 1], gn[k % 7 + 1], '2 en conserjería',
          '2 radios y linterna',
          (array['Turno sin novedades.', 'Queda pendiente revisar el portón vehicular.', 'Se entregó la bitácora al día.'])[k % 3 + 1],
          g[(k + 1) % 7 + 1]);
        k := k + 1;
      end if;
    end loop;
  end loop;

  -- Novedades (las fotos se agregan desde la app)
  insert into public.novedades (ts, tipo, depto, descripcion, accion, abierta, por) values
    ((hoy - 3 + time '23:40') at time zone tz, 'Ruido molesto', '304', 'Música alta después de las 23:00.', 'Se contactó por citófono y se redujo el volumen.', false, g[1]),
    ((hoy - 2 + time '09:15') at time zone tz, 'Mantención', null, 'Visita técnica por mantención de ascensores.', 'Se acompañó al técnico. Trabajo terminado.', false, g[2]),
    ((hoy - 1 + time '07:20') at time zone tz, 'Daño o desperfecto', null, 'El portón vehicular cierra más lento de lo normal.', 'Se avisó al mayordomo.', true, g[3]),
    ((hoy - 1 + time '18:05') at time zone tz, 'Seguridad', null, 'Puerta del quincho encontrada sin llave.', 'Se cerró y se revisó el sector.', false, g[4]),
    (now() - interval '3 hours', 'Daño o desperfecto', null, 'Ampolleta quemada en la escalera del piso 2.', 'Se dejó señalizado.', true, g[5]);

  insert into public.recados (ts, para, descripcion, entregado, por) values
    ((hoy - 1 + time '16:30') at time zone tz, 'Mayordomo', 'El técnico del portón confirma visita para esta semana.', true, g[4]),
    (now() - interval '2 hours', 'Depto. 512', 'Las llaves del quincho quedaron en conserjería.', false, g[5]);

  -- Vehículos de visita del último mes: más movimiento de viernes a domingo y en la tarde.
  -- Las patentes empiezan con AE: esa combinación no existe en patentes reales de cuatro letras.
  perform setseed(0.42);
  k := 0;
  for d in reverse 29..0 loop
    dia := extract(isodow from hoy - d);
    for i in 1..((array[9, 8, 10, 11, 16, 21, 18])[dia] + floor(random() * 4)::int) loop
      t := (hoy - d + make_interval(hours => (array[9, 10, 11, 12, 13, 13, 14, 15, 16, 17, 18, 18, 19, 19, 20, 20, 21])[1 + floor(random() * 17)::int],
                                    mins => floor(random() * 60)::int)) at time zone tz;
      k := k + 1;
      if t < now() then
        insert into public.estacionamientos (patente, lugar, depto, entrada, salida, metodo, por)
        select 'AE' || substr(letras, k / 18 % 18 + 1, 1) || substr(letras, k % 18 + 1, 1) || (10 + k * 37 % 90),
          'V' || (k % 60 + 1), ((1 + k * 7 % 9) * 100 + 1 + k * 5 % 12)::text, t, case when s < now() then s end,
          case when k % 3 = 0 then 'Sin QR' else 'Con QR de invitación' end, g[k % 7 + 1]
        from (select t + make_interval(mins => 40 + floor(random() * 180)::int) as s) x;
      end if;
    end loop;
  end loop;
  -- Dos casos para mostrar las alertas: una visita que superó el tiempo máximo y una patente que se repite.
  insert into public.estacionamientos (patente, lugar, depto, entrada, metodo, por)
    values ('AEMO15', 'V59', '702', now() - interval '5 hours', 'Sin QR', g[1]);
  insert into public.estacionamientos (patente, lugar, depto, entrada, salida, metodo, por)
    select 'AEMO47', 'V60', '304', (hoy - x + time '22:10') at time zone tz, (hoy - x + time '23:50') at time zone tz, 'Sin QR', g[2]
    from unnest(array[23, 16, 9, 2]) x;

  -- Encomiendas de la bodega: solo lo que no cabe en los lockers. La del 408 está atrasada y sale en Alertas.
  insert into public.encomiendas (depto, empresa, ubicacion, obs, llegada, retiro, retira, por) values
    ('408', 'Mercado Libre', 'Bodega bicicletero', 'Caja grande, no cabe en el locker.', (hoy - 4 + time '18:20') at time zone tz, null, null, g[4]),
    ('611', 'Starken', 'Bodega bicicletero', '3 cajas, no caben en el locker.', (hoy - 1 + time '17:20') at time zone tz, null, null, g[5]),
    ('203', 'Blue Express', 'Bodega bicicletero', 'Alfombra enrollada.', (hoy - 2 + time '12:10') at time zone tz, (hoy - 1 + time '19:45') at time zone tz, 'Paula Rivas', g[6]),
    ('905', 'Chilexpress', 'Bodega bicicletero', 'Bicicleta en caja.', (hoy - 1 + time '11:30') at time zone tz, (hoy - 1 + time '20:30') at time zone tz, 'Tomás Vera', g[7]);

  -- Visitas y personas externas, con nombres ficticios. Sin RUT, para no usar por error el de una persona real.
  insert into public.visitas (entrada, nombre, depto, por)
    select x.t, x.n, x.d, g[x.p] from (values
      ((hoy - 2 + time '11:20') at time zone tz, 'Marisol Tapia', '304', 2), ((hoy - 2 + time '19:45') at time zone tz, 'Iván Contreras', '702', 4),
      ((hoy - 1 + time '10:05') at time zone tz, 'Marisol Tapia', '304', 3), ((hoy - 1 + time '16:30') at time zone tz, 'Fernanda Olguín', '118', 5),
      ((hoy - 1 + time '20:15') at time zone tz, 'Joaquín Saavedra', '905', 6), (now() - interval '90 minutes', 'Elena Cáceres', '512', 7),
      (now() - interval '25 minutes', 'Bastián Muñiz', '208', 7)) x(t, n, d, p);

  insert into public.visitas (entrada, nombre, motivo, depto, salida, por) values
    ((hoy - 1 + time '09:40') at time zone tz, 'Hernán Sotelo', 'Pintor', 'Escala piso 2', (hoy - 1 + time '17:25') at time zone tz, g[3]),
    (now() - interval '50 minutes', 'Mauricio Lobos', 'Técnico de ascensores', 'Ascensor torre B', null, g[7]);
  -- Persona externa con usuario propio: su acceso se renueva con cada recarga.
  update public.perfiles set vence = hoy + 60 where usuario = 'piscina';
  insert into public.reportes (ts, area, extra, obs, lugar, empresa, por, fotos_antes, fotos)
    select (hoy - 1 + time '11:30') at time zone tz, 'Trabajo externo', 'Retiro de hojas, limpieza de filtro y medición de cloro.', 'Falta cloro para la próxima semana.', 'Piscina', empresa, id,
      array['demo/piscina-antes.webp'], array['demo/piscina-despues.webp']
    from public.perfiles where usuario = 'piscina';

  -- Llaves: las de torre, espacios comunes y salas técnicas se controlan una por una; las copias de departamentos, por el total.
  insert into public.llaves (grupo, nombre, cantidad) values ('Copias torre A', null, 24), ('Copias torre B', null, 24),
    ('Espacios comunes', 'Piscina', 1), ('Espacios comunes', 'Quincho', 1), ('Espacios comunes', 'Gimnasio', 1), ('Espacios comunes', 'Sala multiuso', 1),
    ('Salas técnicas', 'Caldera', 1), ('Salas técnicas', 'Sala de bombas', 1), ('Salas técnicas', 'Tablero eléctrico', 1),
    ('Torre A', 'Acceso principal', 1), ('Torre A', 'Ascensor', 1), ('Torre B', 'Acceso de servicio', 1), ('Torre B', 'Azotea', 1);
  insert into public.llaves_mov (ts, llave, tipo, cual, quien, depto, nota, por, cierre, cierre_por)
    select x.t, l.id, x.tipo, x.cual, x.quien, x.depto, x.nota, g[x.p], x.c, case when x.c is not null then g[x.q] end from (values
      (now() - interval '35 minutes', 'Quincho', 'prestamo', null, 'Tomás Vera', '905', null, 7, null::timestamptz, 7),
      ((hoy - 2 + time '19:10') at time zone tz, 'Copias torre A', 'prestamo', 'Copia depto. 304', 'Carolina Fuentes', '304', 'Olvidó su llave dentro.', 4, null, 4),
      ((hoy - 3 + time '16:40') at time zone tz, 'Azotea', 'extravio', null, null, null, 'No apareció después de la revisión de la antena.', 6, null, 6),
      ((hoy - 1 + time '09:45') at time zone tz, 'Sala de bombas', 'prestamo', null, 'Hernán Sotelo', 'Pintor', null, 3, (hoy - 1 + time '17:20') at time zone tz, 5),
      ((hoy - 2 + time '10:15') at time zone tz, 'Gimnasio', 'prestamo', null, 'Fernanda Olguín', '118', null, 2, (hoy - 2 + time '12:05') at time zone tz, 2)
    ) x(t, llave, tipo, cual, quien, depto, nota, p, c, q) join public.llaves l on coalesce(l.nombre, l.grupo) = x.llave;

  -- Encargos (cargo fijo): uno refrigerado, uno con varios días y uno ya entregado.
  insert into public.encargos (ts, que, deja, para, depto, lugar, retira_el, obs, por, entrega, entregado_a, entrega_por) values
    (now() - interval '2 hours', 'Llave del depto.', 'Lorena Ibáñez', 'Matías Ibáñez', '512', 'Conserjería', hoy, 'Sobre cerrado.', g[7], null, null, null),
    (now() - interval '70 minutes', 'Torta de cumpleaños', 'Andrea Pizarro', 'Sofía Pizarro', '208', 'Refrigerador', hoy, null, g[7], null, null, null),
    ((hoy - 3 + time '18:30') at time zone tz, 'Bolsa con ropa', 'Felipe Araya', 'Rosa Araya', '702', 'Bodega', null, 'Bolsa azul.', g[6], null, null, null),
    ((hoy - 2 + time '11:00') at time zone tz, 'Caja de herramientas', 'Esteban Reyes', 'Iván Contreras', '702', 'Conserjería', null, null, g[2], (hoy - 1 + time '19:20') at time zone tz, 'Iván Contreras', g[6]);

  -- Revisión en cada cambio de turno. En una de ayer faltó una copia de la torre B, que apareció en la siguiente.
  insert into public.revisiones (ts, turno, por, detalle)
    select t.ts + interval '4 minutes', t.id, t.por, d.l || coalesce(e.l, '[]') from public.turnos t,
      lateral (select jsonb_agg(jsonb_build_object('t', 'l', 'id', x.id, 'g', x.grupo, 'n', coalesce(x.nombre, ''), 'e', x.hay,
          'h', x.hay - case when x.grupo = 'Copias torre B' and (t.ts at time zone tz)::date = hoy - 1 and extract(hour from t.ts at time zone tz) = 14 then 1 else 0 end)
          order by x.grupo, x.nombre) l
        from (select l.*, l.cantidad - (select count(*) from public.llaves_mov m where m.llave = l.id and m.ts < t.ts and (m.cierre is null or m.cierre > t.ts))::int hay from public.llaves l) x where x.hay > 0) d,
      lateral (select jsonb_agg(jsonb_build_object('t', 'e', 'id', c.id, 'n', c.que || ' (depto. ' || c.depto || ')', 'e', 1, 'h', 1)) l
        from public.encargos c where c.ts < t.ts and (c.entrega is null or c.entrega > t.ts)) e;

  -- Tareas y trabajos: pendientes, realizados y uno no realizado. Las fotos son dibujos ficticios de la carpeta demo/fotos.
  -- El historial lo escribe la base de datos al insertar cada tarea.
  insert into public.tareas (ts, de, para, que, vence, estado, nota, inicio, inicio_por, hecha_por, hecha_ts, pide_foto, fotos_antes, fotos) values
    ((hoy - 1 + time '10:20') at time zone tz, may, 'conserjeria', 'Revisar que el portón cierre bien en cada turno.', hoy + 2, 'pendiente', null, null, null, null, null, false, '{}'::text[], '{}'::text[]),
    ((hoy - 1 + time '10:25') at time zone tz, may, g[1]::text, 'Cambiar la pila del control del portón.', hoy, 'pendiente', null, null, null, null, null, false, '{}', '{}'),
    ((hoy - 1 + time '10:30') at time zone tz, may, a[1]::text, 'Limpiar los vidrios del hall antes de la reunión del comité.', hoy + 3, 'pendiente', null, null, null, null, null, true, '{}', '{}'),
    ((hoy - 2 + time '12:00') at time zone tz, com, may::text, 'Solicitar dos cotizaciones para pintar la reja.', hoy + 6, 'pendiente', null, null, null, null, null, false, '{}', '{}'),
    ((hoy - 1 + time '15:30') at time zone tz, j[1], j[2]::text, 'Podar los setos del acceso sur.', hoy + 1, 'pendiente', null, null, null, null, null, true, '{}', '{}'),
    ((hoy - 3 + time '09:00') at time zone tz, may, j[1]::text, 'Cortar el pasto del acceso norte.', hoy - 1, 'hecha', null, (hoy - 1 + time '08:40') at time zone tz, j[1], j[1], (hoy - 1 + time '10:30') at time zone tz, true, array['demo/pasto-antes.webp'], array['demo/pasto-despues.webp']),
    ((hoy - 1 + time '10:50') at time zone tz, j[1], j[1]::text, 'Desmalezar los jardines de la entrada.', null, 'hecha', null, (hoy - 1 + time '10:50') at time zone tz, j[1], j[1], (hoy - 1 + time '12:40') at time zone tz, false, array['demo/maleza-antes.webp'], array['demo/maleza-despues.webp']),
    ((hoy - 2 + time '16:10') at time zone tz, j[1], j[2]::text, 'Picar la tierra de las jardineras.', hoy - 1, 'hecha', null, (hoy - 1 + time '13:50') at time zone tz, j[2], j[2], (hoy - 1 + time '15:20') at time zone tz, true, array['demo/tierra-antes.webp'], array['demo/tierra-despues.webp']),
    ((hoy - 3 + time '09:05') at time zone tz, may, a[3]::text, 'Lavar los contenedores de basura.', hoy - 1, 'no', 'No había agua por el corte.', null, null, a[3], (hoy - 1 + time '15:45') at time zone tz, false, '{}', '{}'),
    ((hoy - 17 + time '09:00') at time zone tz, may, j[1]::text, 'Cortar el pasto del acceso norte.', hoy - 15, 'hecha', null, null, null, j[1], (hoy - 15 + time '11:20') at time zone tz, true, '{}', array['demo/pasto-despues.webp']),
    ((hoy - 18 + time '09:05') at time zone tz, may, a[3]::text, 'Lavar los contenedores de basura.', hoy - 16, 'hecha', null, null, null, a[3], (hoy - 16 + time '12:15') at time zone tz, false, '{}', '{}');

  -- Jardinería tiene una persona a cargo: asigna trabajos a su equipo y envía el reporte final.
  update public.perfiles set encargado = (usuario = 'jardin1') where rol::text <> 'admin';

  -- Fecha de ingreso ficticia, para mostrar el tiempo en el condominio en Mi perfil.
  update public.perfiles p set ingreso = date '2020-03-16' + 131 * x.n::int
    from (select id, row_number() over (order by usuario) n from public.perfiles where rol::text <> 'admin') x where x.id = p.id;

  -- Cumpleaños ficticios: uno hoy, otro en 4 días y el resto durante el año. Las fotos que se suban se mantienen.
  insert into public.fichas (usuario, cumple) select p.id, to_char(hoy + case p.usuario when 'aseo2' then 0 when 'guardia3' then 4 else 20 + 19 * n::int end, 'MM-DD')
    from (select id, usuario, row_number() over (order by usuario) n from public.perfiles where rol::text not in ('admin', 'externo')) p
    on conflict (usuario) do update set cumple = excluded.cumple;

  -- Reportes de aseo y jardinería
  for d in reverse 3..1 loop
    for k in 1..6 loop
      insert into public.reportes (ts, area, tareas, extra, obs, por, fotos_antes, fotos) values (
        (hoy - d + time '16:00' + k * interval '6 minutes') at time zone tz, 'Aseo',
        jsonb_build_array(jsonb_build_array('Hall y ascensores', 1), jsonb_build_array('Escaleras', 1),
          case when k = 3 then jsonb_build_array('Sala de basura', 0, 'Faltaron materiales') else jsonb_build_array('Sala de basura', 1) end,
          case when k % 2 = 0 or (k = 1 and d = 1) then jsonb_build_array('Quincho', 1) else jsonb_build_array('Quincho', 0, 'No correspondía hoy') end),
        case when k = 2 then 'Limpieza de vidrios de la entrada.' end,
        case when k = 3 then 'Falta cloro para la sala de basura.' end, a[k],
        case when k = 1 and d = 1 then array['demo/basura-antes.webp'] else '{}' end, case when k = 1 and d = 1 then array['demo/basura-despues.webp'] else '{}' end);
    end loop;
    for k in 1..2 loop
      -- Ayer, el encargado de jardinería entregó los tres trabajos de su equipo con sus fotos.
      insert into public.reportes (ts, area, tareas, extra, obs, por, trabajos) values (
        (hoy - d + time '15:30' + k * interval '10 minutes') at time zone tz, 'Jardinería',
        jsonb_build_array(jsonb_build_array('Riego', 1),
          case when k = 2 or d = 1 then jsonb_build_array('Corte de pasto', 1) else jsonb_build_array('Corte de pasto', 0, 'No correspondía hoy') end,
          case when k = 1 then jsonb_build_array('Poda', 1) else jsonb_build_array('Poda', 0, 'Faltó tiempo') end, jsonb_build_array('Recolección de hojas', 1)),
        null, case when k = 1 and d = 1 then 'Un aspersor del jardín norte pierde agua.' end, j[k],
        case when k = 1 and d = 1 then (select jsonb_agg(jsonb_strip_nulls(jsonb_build_object('id', x.id, 'que', x.que, 'est', x.estado, 'ini', x.inicio, 'fin', x.hecha_ts,
            'por', case when x.hecha_por <> j[1] then x.hecha_por end, 'antes', x.fotos_antes, 'fotos', x.fotos)) order by x.hecha_ts)
          from public.tareas x where x.hecha_por = any(j) and x.hecha_ts >= (hoy - 1)::timestamp at time zone tz) else '[]' end);
    end loop;
  end loop;

  -- Avisos de jefatura, algunos ya leídos
  insert into public.avisos (ts, de, para, titulo, cuerpo, importante)
    values ((hoy - 2 + time '10:00') at time zone tz, may, 'todos', 'Corte de agua programado',
      'Mañana de 10:00 a 12:00 habrá corte de agua por mantención de bombas.', true) returning id into av;
  insert into public.lecturas (aviso, usuario, ts)
    select av, x, (hoy - 2 + time '15:00') at time zone tz from unnest(g[1:5] || a[1:4] || j[1:1]) x;
  insert into public.avisos (ts, de, para, titulo, cuerpo)
    values ((hoy - 1 + time '11:00') at time zone tz, may, 'conserjeria', 'Técnico del portón',
      'El técnico del portón realizará una visita esta semana. Se solicita permitir su ingreso y registrar la hora de llegada.') returning id into av;
  insert into public.lecturas (aviso, usuario, ts)
    select av, x, (hoy - 1 + time '15:00') at time zone tz from unnest(g[1:3]) x;
  insert into public.avisos (ts, de, para, titulo, cuerpo)
    values ((hoy - 1 + time '12:00') at time zone tz, com, 'personal', 'Reconocimiento al personal',
      'El comité agradece el trabajo realizado en el quincho y los jardines.');

  -- Permisos: uno aprobado, uno rechazado y dos pendientes
  insert into public.permisos (ts, por, tipo, desde, hasta, hora, motivo, estado, respuesta, resp_por, resp_ts) values
    ((hoy - 3 + time '12:00') at time zone tz, a[1], 'Hora médica', hoy + 2, null, '10:30', 'Control médico anual.', 'aprobado', 'Aprobado. Coordine con Gladys.', may, (hoy - 2 + time '09:00') at time zone tz),
    ((hoy - 2 + time '13:00') at time zone tz, g[6], 'Cambio de turno', hoy, null, null, 'Cambio con un compañero.', 'rechazado', 'Ese día no hay cobertura para el turno de noche.', may, (hoy - 1 + time '09:00') at time zone tz),
    ((hoy - 1 + time '17:00') at time zone tz, j[2], 'Día libre', hoy + 7, hoy + 8, null, 'Trámite familiar.', 'pendiente', null, null, null),
    (now() - interval '4 hours', g[2], 'Salir antes del turno', hoy + 3, null, '20:00', 'Reunión de apoderados.', 'pendiente', null, null, null);
end $$;
revoke all on function demo.recargar() from public;

-- Usuario "piscina" (personal externo) para la demo. Usa la misma clave que los demás usuarios de la demo.
do $$
declare uid uuid := gen_random_uuid(); correo text := 'piscina@bitacora.example.com'; clave text;
begin
  select encrypted_password into clave from auth.users where email = 'guardia1@bitacora.example.com' and raw_user_meta_data->>'demo' = 'si';
  if clave is null or exists (select 1 from auth.users where email = correo) then return; end if;
  insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at, raw_app_meta_data, raw_user_meta_data,
    created_at, updated_at, confirmation_token, recovery_token, email_change, email_change_token_new)
  values ('00000000-0000-0000-0000-000000000000', uid, 'authenticated', 'authenticated', correo, clave, now(),
    '{"provider":"email","providers":["email"]}', '{"demo":"si"}', now(), now(), '', '', '', '');
  insert into auth.identities (id, user_id, provider_id, provider, identity_data, last_sign_in_at, created_at, updated_at)
  values (gen_random_uuid(), uid, uid::text, 'email', jsonb_build_object('sub', uid::text, 'email', correo, 'email_verified', true), now(), now(), now());
  insert into public.perfiles (id, usuario, nombre, rol, empresa, vence) values (uid, 'piscina', 'Andrés Olate', 'externo', 'Piscinas Sur', current_date + 60);
end $$;

-- La demo muestra las visitas, las tareas, las llaves, los encargos, las fotos y los cumpleaños. Los cambios posteriores en Funciones se conservan.
update public.config set reglas = reglas || jsonb_build_object('mod', coalesce(reglas->'mod', '{}') || '{"vis": true, "foto": true, "cumple": true, "tar": true, "llav": true, "enc": true}') where id = 1;

select demo.recargar();
select cron.schedule('recarga-demo', '15 9 * * *', 'select demo.recargar()');

select 'turnos' as tabla, count(*) from public.turnos
union all select 'novedades', count(*) from public.novedades
union all select 'reportes', count(*) from public.reportes
union all select 'avisos', count(*) from public.avisos
union all select 'permisos', count(*) from public.permisos
union all select 'vehículos de visita', count(*) from public.estacionamientos
union all select 'encomiendas', count(*) from public.encomiendas
union all select 'llaves', count(*) from public.llaves
union all select 'encargos', count(*) from public.encargos
union all select 'recarga diaria activa', count(*) from cron.job where jobname = 'recarga-demo' and active;
