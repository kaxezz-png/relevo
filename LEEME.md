# Relevo · Guía de instalación

*Bitácora de conserjería para condominios.*

App móvil instalable (PWA) para reemplazar el libro de novedades del condominio. Funciona en Android y iPhone. Todos los datos se guardan en una base de datos compartida en la nube (Supabase), y cada persona entra con su usuario y su clave.

**Lo que necesitas:** un computador, una cuenta de GitHub y unos 40 minutos. Todo es gratis.

---

## Qué hay en esta carpeta

| Archivo | Para qué sirve |
|---|---|
| `index.html`, `app.js` | La app |
| `config.js` | **Aquí pegas los datos de tu Supabase** |
| `manifest.webmanifest`, `sw.js`, `icons/` | Permiten instalarla como app en el celular |
| `vendor/supabase.js` | Librería para conectarse a Supabase |
| `supabase/01-esquema.sql` | Crea las tablas y las reglas de seguridad |
| `supabase/actualizacion-6.sql`, `7`, `8` y `9` | Agregan lo que vino después. Se corren en orden, una vez cada uno |
| `supabase/02-primer-administrador.sql` | Te convierte en administrador |
| `supabase/functions/gestionar-usuarios/index.ts` | Permite crear usuarios desde la app |

---

## Paso 1 · Crear el proyecto en Supabase

1. Entra a **supabase.com** y crea una cuenta (puedes usar tu GitHub).
2. Toca **New project**.
   - Nombre: `bitacora-conserjeria`
   - Database password: inventa una clave y guárdala.
   - Region: **South America (São Paulo)**, que es la más cercana a Chile.
3. Espera uno o dos minutos a que termine de crearse.

## Paso 2 · Crear la base de datos

1. En el menú de la izquierda, entra a **SQL Editor** y toca **New query**.
2. Abre `supabase/01-esquema.sql`, copia todo el contenido, pégalo y toca **Run**.
3. Debe aparecer *Success*.

> 💡 Este archivo crea las tablas y activa **RLS** (Row Level Security). Con RLS, la base de datos revisa el rol de cada persona antes de entregar datos. Así, aunque alguien manipule la app, un trabajador de aseo nunca va a poder leer el libro de los guardias.

## Paso 3 · Cerrar el registro público

1. Entra a **Authentication › Sign In / Providers**.
2. Desactiva **Allow new users to sign up**.

Así nadie puede crearse una cuenta por su cuenta. Solo tú, como administrador, creas los usuarios.

## Paso 4 · Crear tu usuario administrador

1. Entra a **Authentication › Users › Add user › Create new user**.
   - Email: `admin@bitacora.example.com`
   - Password: tu clave (mínimo 8 caracteres)
   - Marca **Auto Confirm User**.
2. Vuelve a **SQL Editor**. Pega `supabase/02-primer-administrador.sql`, cambia el nombre si quieres y toca **Run**.

> El correo no es real. La app transforma cada usuario (por ejemplo, `luis`) en `luis@bitacora.example.com` por dentro, así la gente solo escribe su usuario y su clave.

## Paso 5 · Subir la función para crear usuarios

1. Entra a **Edge Functions** y elige **Deploy a new function › Via Editor**.
2. Ponle de nombre exactamente `gestionar-usuarios`.
3. Borra el código de ejemplo y pega el contenido de `supabase/functions/gestionar-usuarios/index.ts`.
4. Toca **Deploy**.

> 💡 Esta función corre en el servidor y usa la llave maestra (*service role*). Por eso los celulares nunca la ven: solo la función puede crear cuentas, y antes de hacerlo revisa que quien lo pide sea administrador.

## Paso 6 · Conectar la app con Supabase

1. En Supabase entra a **Project Settings › API**, o usa el botón **Connect** de arriba.
2. Copia la **Project URL** y la **anon public key** (en proyectos nuevos se llama *publishable key*).
3. Abre `config.js` con el Bloc de notas o con VS Code, pega ambos datos y cambia el nombre del condominio:

```js
window.BITACORA_CONFIG = {
  url: "https://abcdefgh.supabase.co",
  key: "eyJhbGciOi...",
  condominio: "Condominio Los Robles"
};
```

> La anon key es pública a propósito: lo que protege los datos son las reglas RLS. **Nunca** pegues ahí la *service_role key*.

## Paso 7 · Publicar la app en GitHub Pages

1. Entra a **github.com** y toca **New repository**.
   - Nombre: `bitacora-conserjeria`
   - Público (es necesario para que GitHub Pages sea gratis). No hay datos privados en el código.
2. Toca **uploading an existing file**, arrastra **todo el contenido** de esta carpeta (no la carpeta misma) y toca **Commit changes**.
3. Entra a **Settings › Pages**. En *Branch* elige `main` y `/ (root)`, y toca **Save**.
4. Espera uno o dos minutos. Tu app va a quedar en:
   **https://kaxezz-png.github.io/bitacora-conserjeria/**

## Paso 8 · Crear a tus compañeros

1. Abre el link y entra con usuario `admin` y tu clave.
2. Ve a **Usuarios › Agregar usuario** y crea a cada persona con su rol:
   - **Jefatura:** ve todo, envía avisos y responde permisos.
   - **Conserje / guardia:** libro de turno completo.
   - **Personal:** aseo, jardinería, reciclaje o talleres. Solo ve su reporte, sus avisos y sus permisos.
3. En **Reglas**, ajusta los días de los paquetes, las horas de visita, los estacionamientos, las patentes de residentes y las tareas de cada área.

## Paso 9 · Instalarla en cada celular

Comparte el link por WhatsApp. Al abrirlo:

- **Android:** en Chrome, toca el botón **Instalar app**, o los tres puntos › **Instalar app**.
- **iPhone:** en **Safari**, toca Compartir (el cuadrado con la flecha) › **Agregar a inicio**.

Queda con su ícono en la pantalla, igual que cualquier app.

---

## Cómo actualizar la app

Cambia el archivo en GitHub (*Add file › Upload files* para reemplazarlo). Los celulares toman la nueva versión la próxima vez que abren la app con internet.

## Si algo falla

| Problema | Solución |
|---|---|
| "Falta configurar la app" | Revisa `config.js` (Paso 6). |
| "Usuario o clave incorrectos" con el admin | Revisa que el correo del Paso 4 sea exactamente `admin@bitacora.example.com` y que marcaste *Auto Confirm User*. |
| "Tu usuario no tiene perfil" | No se ejecutó el Paso 4.2. |
| No se pueden crear usuarios | Revisa que la función se llame exactamente `gestionar-usuarios`. Si da error de autorización, entra a la función y desactiva **Verify JWT** (la función ya revisa por su cuenta que seas administrador). |
| Proyecto pausado | En el plan gratis, Supabase pausa los proyectos tras una semana sin uso. Si la usan a diario no pasa. Si pasa, entra a Supabase y toca **Restore**. |

## Funciones que se agregan o quitan

El administrador entra a **Funciones** y elige qué usa su condominio: autos de visita, visitas y externos, encomiendas, recados, permisos, tareas, reportes del personal, fotos del equipo y cumpleaños. Al quitar una, deja de verse para todos, pero lo anotado se guarda. Turno, novedades, alertas, avisos e informe diario están siempre.

Las visitas y externos, las fotos y los cumpleaños parten quitados, porque guardan datos personales. Necesitan `supabase/actualizacion-8.sql`. Las tareas también parten quitadas y necesitan `supabase/actualizacion-9.sql`.

- **Visitas y externos:** nombre, depto y hora. Si alguien viene a trabajar (pintor, piscina, gasfíter), se anota su empresa u oficio, el lugar y la salida. El RUT puede ser opcional, obligatorio o no pedirse. Se borran solas a los 30 días, o en el plazo que se elija.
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

Se abre desde **Menú** > **Ayuda** o desde **Inicio**. Cada cargo ve solo las preguntas de sus pantallas, y si la abres desde una pantalla, parte con las de esa pantalla.

- **Cambiar o agregar preguntas:** lista `AYUDA` en `app.js`. Si cambias el nombre de un botón, cámbialo también ahí.
- **Horario y WhatsApp de soporte:** `soporte` en `config.js`. Ese archivo es público, así que usa un número de trabajo. Si dejas el número vacío, el botón no aparece.

## Vigilante automático

`.github/workflows/vigilante.yml` revisa la demo una vez por hora desde GitHub Actions. Si algo no responde, abre un aviso (Issue) asignado al dueño del repositorio, y GitHub le manda un correo. Cuando todo vuelve a responder, cierra el aviso.

- **Probarlo:** pestaña **Actions** > **Vigilante** > **Run workflow** > marca **Simulacro**. Después córrelo de nuevo sin marcarlo para que el aviso se cierre.
- **Vigilar la app real:** cambia `PAGINA`, `BASE` y `CLAVE_PUBLICA` en ese archivo. Nunca pongas ahí la clave `sb_secret_`.
- Si el repositorio pasa 60 días sin cambios, GitHub apaga el horario. Se vuelve a encender en **Actions** > **Vigilante** > **Enable workflow**.

## Límites del plan gratis de Supabase

500 MB de base de datos y 1 GB para fotos. La app comprime cada foto a unos 100–200 KB, así que caben miles.
