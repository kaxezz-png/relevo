# Relevo · Guía de instalación

*Bitácora de conserjería para condominios.*

App móvil instalable (PWA) para reemplazar el libro de novedades del condominio. Funciona en Android y iPhone. Todos los datos se guardan en una base de datos compartida en la nube (Supabase), y cada persona entra con su usuario y su clave.

**Lo que se necesita:** un computador, una cuenta de GitHub y unos 40 minutos. Todo es gratis.

---

## Qué hay en esta carpeta

| Archivo | Para qué sirve |
|---|---|
| `index.html`, `app.js` | La app |
| `config.js` | **Aquí van los datos del proyecto de Supabase** |
| `manifest.webmanifest`, `sw.js`, `icons/` | Permiten instalarla como app en el celular |
| `vendor/supabase.js` | Librería para conectarse a Supabase |
| `supabase/01-esquema.sql` | Crea las tablas y las reglas de seguridad |
| `supabase/actualizacion-6.sql`, `7`, `8` y `9` | Agregan lo que vino después. Se ejecutan en orden, una vez cada uno |
| `supabase/02-primer-administrador.sql` | Crea el primer administrador |
| `supabase/functions/gestionar-usuarios/index.ts` | Permite crear usuarios desde la app |

---

## Paso 1 · Crear el proyecto en Supabase

1. Entre a **supabase.com** y cree una cuenta (puede usar la de GitHub).
2. Toque **New project**.
   - Nombre: `bitacora-conserjeria`
   - Database password: invente una clave y guárdela.
   - Region: **South America (São Paulo)**, que es la más cercana a Chile.
3. Espere uno o dos minutos a que termine de crearse.

## Paso 2 · Crear la base de datos

1. En el menú de la izquierda, entre a **SQL Editor** y toque **New query**.
2. Abra `supabase/01-esquema.sql`, copie todo el contenido, péguelo y toque **Run**.
3. Debe aparecer *Success*.

> 💡 Este archivo crea las tablas y activa **RLS** (Row Level Security). Con RLS, la base de datos revisa el rol de cada persona antes de entregar datos. Así, aunque alguien manipule la app, un trabajador de aseo nunca podrá leer el libro de los guardias.

## Paso 3 · Cerrar el registro público

1. Entre a **Authentication › Sign In / Providers**.
2. Desactive **Allow new users to sign up**.

Así nadie puede crearse una cuenta sin permiso. Solo el administrador crea los usuarios.

## Paso 4 · Crear el usuario administrador

1. Entre a **Authentication › Users › Add user › Create new user**.
   - Email: `admin@bitacora.example.com`
   - Password: una clave propia (mínimo 8 caracteres)
   - Marque **Auto Confirm User**.
2. Vuelva a **SQL Editor**. Pegue `supabase/02-primer-administrador.sql`, cambie el nombre si quiere y toque **Run**.

> El correo no es real. La app transforma cada usuario (por ejemplo, `luis`) en `luis@bitacora.example.com` por dentro, así la gente solo escribe su usuario y su clave.

## Paso 5 · Subir la función para crear usuarios

1. Entre a **Edge Functions** y elija **Deploy a new function › Via Editor**.
2. Póngale de nombre exactamente `gestionar-usuarios`.
3. Borre el código de ejemplo y pegue el contenido de `supabase/functions/gestionar-usuarios/index.ts`.
4. Toque **Deploy**.

> 💡 Esta función corre en el servidor y usa la llave maestra (*service role*). Por eso los celulares nunca la ven: solo la función puede crear cuentas, y antes de hacerlo revisa que quien lo pide sea administrador.

## Paso 6 · Conectar la app con Supabase

1. En Supabase, entre a **Project Settings › API**, o use el botón **Connect** de arriba.
2. Copie la **Project URL** y la **anon public key** (en proyectos nuevos se llama *publishable key*).
3. Abra `config.js` con el Bloc de notas o con VS Code, pegue ambos datos y cambie el nombre del condominio:

```js
window.BITACORA_CONFIG = {
  url: "https://abcdefgh.supabase.co",
  key: "eyJhbGciOi...",
  condominio: "Condominio Los Robles"
};
```

> La anon key es pública a propósito: lo que protege los datos son las reglas RLS. **Nunca** pegue ahí la *service_role key*.

## Paso 7 · Publicar la app en GitHub Pages

1. Entre a **github.com** y toque **New repository**.
   - Nombre: `bitacora-conserjeria`
   - Público (es necesario para que GitHub Pages sea gratis). No hay datos privados en el código.
2. Toque **uploading an existing file**, arrastre **todo el contenido** de esta carpeta (no la carpeta misma) y toque **Commit changes**.
3. Entre a **Settings › Pages**. En *Branch*, elija `main` y `/ (root)`, y toque **Save**.
4. Espere uno o dos minutos. La app quedará en:
   **https://kaxezz-png.github.io/bitacora-conserjeria/**

## Paso 8 · Crear los usuarios del equipo

1. Abra el enlace y entre con el usuario `admin` y su clave.
2. Vaya a **Usuarios › Agregar usuario** y cree a cada persona con su rol:
   - **Jefatura:** ve todo, envía avisos y responde permisos.
   - **Conserje / guardia:** libro de turno completo.
   - **Personal:** aseo, jardinería, reciclaje o talleres. Solo ve su reporte, sus avisos y sus permisos.
3. En **Reglas**, ajuste los días de los paquetes, las horas de visita, los estacionamientos, las patentes de residentes y las tareas de cada área.

## Paso 9 · Instalarla en cada celular

Comparta el enlace por WhatsApp. Al abrirlo:

- **Android:** en Chrome, toque el botón **Instalar app**, o los tres puntos › **Instalar app**.
- **iPhone:** en **Safari**, toque Compartir (el cuadrado con la flecha) › **Agregar a inicio**.

Queda con su ícono en la pantalla, igual que cualquier app.

---

## Cómo actualizar la app

Cambie el archivo en GitHub (*Add file › Upload files* para reemplazarlo). Los celulares toman la nueva versión la próxima vez que abren la app con internet.

## Si algo falla

| Problema | Solución |
|---|---|
| "Falta configurar la app" | Revise `config.js` (Paso 6). |
| "Usuario o clave incorrectos" con el admin | Revise que el correo del Paso 4 sea exactamente `admin@bitacora.example.com` y que marcó *Auto Confirm User*. |
| "Su usuario no tiene perfil" | No se ejecutó el Paso 4.2. |
| No se pueden crear usuarios | Revise que la función se llame exactamente `gestionar-usuarios`. Si da error de autorización, entre a la función y desactive **Verify JWT** (la función ya revisa por su cuenta que sea un administrador). |
| Proyecto pausado | En el plan gratis, Supabase pausa los proyectos tras una semana sin uso. Si la app se usa a diario, no pasa. Si pasa, entre a Supabase y toque **Restore**. |

## Funciones que se agregan o quitan

El administrador entra a **Funciones** y elige qué usa su condominio: autos de visita, visitas y externos, encomiendas, recados, permisos, tareas, reportes del personal, fotos del equipo y cumpleaños. Al quitar una, deja de verse para todos, pero lo anotado se guarda. Turno, novedades, alertas, avisos e informe diario están siempre.

Las visitas y externos, las fotos y los cumpleaños vienen quitados, porque guardan datos personales. Necesitan `supabase/actualizacion-8.sql`. Las tareas también vienen quitadas y necesitan `supabase/actualizacion-9.sql`.

- **Visitas y externos:** nombre, departamento y hora. Si alguien viene a trabajar (pintor, piscina, gasfíter), se anota su empresa u oficio, el lugar y la salida. El RUT puede ser opcional, obligatorio o no pedirse. Se borran solas a los 30 días, o en el plazo que se elija.
- **Fotos y cumpleaños:** cada persona pone los suyos en **Mi perfil**, si quiere. Se abre tocando su nombre, arriba. Del cumpleaños se guarda el día y el mes, sin el año.

- **Tareas:** la jefatura encarga algo a una persona o a un equipo, con plazo si quiere. La persona responde **Ya la hice** o **No se pudo hacer**, y queda quién y cuándo. Cada uno también puede anotarse tareas propias.
- **Mi perfil** está siempre: foto, cargo, turno, tiempo en el condominio y tareas pendientes. La fecha de ingreso la pone el administrador en **Usuarios**.

## Quién puede hacer qué

| Cargo | Agrega o quita personas | Cambia reglas y funciones | Ve informes y visitas | Anota en el libro |
|---|---|---|---|---|
| Administrador | Sí | Sí | Sí | Sí |
| Jefatura (comité, mayordomo) | No | No | Sí | No |
| Conserje y guardia | No | No | Visitas de los últimos 3 días | Sí |
| Personal de áreas | No | No | No | Solo su reporte |
| Personal externo | No | No | No | Solo su trabajo |

Cuando alguien se va, el administrador toca **Quitar acceso**: no puede entrar más, pero lo que anotó se mantiene con su nombre. Su foto y su cumpleaños se borran.

**Personas externas.** Si viene una sola vez, portería anota su entrada en **Visitas y externos** y no necesita usuario. Si viene seguido, como quien limpia la piscina, el administrador le crea un usuario con el cargo **Personal externo**, su empresa y una fecha de término. Solo puede reportar su trabajo.

## Pantalla de Ayuda

Se abre desde **Menú** > **Ayuda** o desde **Inicio**. Cada cargo ve solo las preguntas de sus pantallas, y si se abre desde una pantalla, comienza con las de esa pantalla.

- **Cambiar o agregar preguntas:** lista `AYUDA` en `app.js`. Si cambia el nombre de un botón, cámbielo también ahí.
- **Horario y WhatsApp de soporte:** `soporte` en `config.js`. Ese archivo es público, así que use un número de trabajo. Si deja el número vacío, el botón no aparece.

## Vigilante automático

`.github/workflows/vigilante.yml` revisa la demo una vez por hora desde GitHub Actions. Si algo no responde, abre un aviso (Issue) asignado al dueño del repositorio, y GitHub le envía un correo. Cuando todo vuelve a responder, cierra el aviso.

- **Probarlo:** pestaña **Actions** > **Vigilante** > **Run workflow** > marque **Simulacro**. Después ejecútelo de nuevo sin marcarlo para que el aviso se cierre.
- **Vigilar la app real:** cambie `PAGINA`, `BASE` y `CLAVE_PUBLICA` en ese archivo. Nunca ponga ahí la clave `sb_secret_`.
- Si el repositorio pasa 60 días sin cambios, GitHub apaga el horario. Se vuelve a encender en **Actions** > **Vigilante** > **Enable workflow**.

## Límites del plan gratis de Supabase

500 MB de base de datos y 1 GB para fotos. La app comprime cada foto a unos 100–200 KB, así que caben miles.
