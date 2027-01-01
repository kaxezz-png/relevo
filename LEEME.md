# Relevo · Guía de instalación

*Bitácora digital para el personal del condominio: conserjería, aseo, jardinería y personal externo.*

Aplicación móvil instalable (PWA) que reemplaza el libro de novedades del condominio. Funciona en Android y iPhone. Los datos se almacenan en una base de datos compartida en la nube (Supabase), y cada persona ingresa con su usuario y su clave.

**Lo que se necesita:** un computador, una cuenta de GitHub y aproximadamente 40 minutos. No tiene costo.

---

## Contenido de la carpeta

| Archivo | Función |
|---|---|
| `index.html`, `app.js` | Aplicación |
| `config.js` | **Datos del proyecto de Supabase** |
| `manifest.webmanifest`, `sw.js`, `icons/` | Permiten instalarla en el celular |
| `vendor/supabase.js` | Librería para conectarse a Supabase |
| `supabase/01-esquema.sql` | Crea las tablas y las reglas de seguridad |
| `supabase/actualizacion-6.sql`, `7`, `8`, `9`, `10` y `11` | Agregan las funciones posteriores. Se ejecutan en orden, una vez cada uno |
| `supabase/02-primer-administrador.sql` | Crea el primer administrador |
| `supabase/functions/gestionar-usuarios/index.ts` | Permite crear usuarios desde la aplicación |

---

## Paso 1 · Crear el proyecto en Supabase

1. Entre a **supabase.com** y cree una cuenta (puede usar la de GitHub).
2. Toque **New project**.
   - Nombre: `bitacora-conserjeria`
   - Database password: defina una clave y guárdela.
   - Region: **South America (São Paulo)**, que es la más cercana a Chile.
3. Espere uno o dos minutos a que termine de crearse.

## Paso 2 · Crear la base de datos

1. En el menú de la izquierda, entre a **SQL Editor** y toque **New query**.
2. Abra `supabase/01-esquema.sql`, copie todo el contenido, péguelo y toque **Run**.
3. Debe aparecer *Success*.

> 💡 Este archivo crea las tablas y activa **RLS** (Row Level Security). Con RLS, la base de datos revisa el rol de cada persona antes de entregar datos. Así, aunque alguien manipule la aplicación, el personal de aseo no puede leer el libro de los guardias.

## Paso 3 · Cerrar el registro público

1. Entre a **Authentication › Sign In / Providers**.
2. Desactive **Allow new users to sign up**.

De esta forma, nadie puede crear una cuenta sin autorización. Solo el administrador crea los usuarios.

## Paso 4 · Crear el usuario administrador

1. Entre a **Authentication › Users › Add user › Create new user**.
   - Email: `admin@bitacora.example.com`
   - Password: una clave propia (mínimo 8 caracteres)
   - Marque **Auto Confirm User**.
2. Vuelva a **SQL Editor**. Pegue `supabase/02-primer-administrador.sql`, cambie el nombre si corresponde y toque **Run**.

> El correo no es real. La aplicación transforma internamente cada usuario (por ejemplo, `luis`) en `luis@bitacora.example.com`, por lo que cada persona ingresa solo su usuario y su clave.

## Paso 5 · Subir la función para crear usuarios

1. Entre a **Edge Functions** y elija **Deploy a new function › Via Editor**.
2. Asigne exactamente el nombre `gestionar-usuarios`.
3. Borre el código de ejemplo y pegue el contenido de `supabase/functions/gestionar-usuarios/index.ts`.
4. Toque **Deploy**.

> 💡 Esta función corre en el servidor y usa la llave maestra (*service role*). Por eso, los celulares no tienen acceso a ella: solo la función puede crear cuentas, y antes verifica que la solicitud provenga de un administrador.

## Paso 6 · Conectar la aplicación con Supabase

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

> La anon key es pública por diseño: los datos se protegen con las reglas RLS. **Nunca** pegue ahí la *service_role key*.

## Paso 7 · Publicar la aplicación en GitHub Pages

1. Entre a **github.com** y toque **New repository**.
   - Nombre: `bitacora-conserjeria`
   - Público (requisito para usar GitHub Pages sin costo). No hay datos privados en el código.
2. Toque **uploading an existing file**, arrastre **todo el contenido** de esta carpeta (no la carpeta misma) y toque **Commit changes**.
3. Entre a **Settings › Pages**. En *Branch*, elija `main` y `/ (root)`, y toque **Save**.
4. Espere uno o dos minutos. La aplicación quedará disponible en:
   **https://kaxezz-png.github.io/bitacora-conserjeria/**

## Paso 8 · Crear los usuarios del equipo

1. Abra el enlace e ingrese con el usuario `admin` y su clave.
2. Vaya a **Usuarios › Agregar usuario** y cree un usuario para cada persona, con su cargo:
   - **Jefatura:** consulta toda la información, envía avisos y responde permisos.
   - **Conserje / guardia:** libro de turno completo.
   - **Personal:** aseo, jardinería, reciclaje o talleres. Accede solo a sus trabajos, su reporte, sus avisos y sus permisos.
   - **A cargo del equipo:** en **Cambiar cargo**, una persona de un área o de una empresa externa puede quedar a cargo de su equipo. Asigna tareas a esas personas y ve sus reportes, no los de otras áreas.
3. En **Reglas**, ajuste los días de los paquetes, las horas máximas de visita, los estacionamientos, las patentes de residentes y las tareas de cada área.

## Paso 9 · Instalarla en cada celular

Comparta el enlace por WhatsApp. Al abrirlo:

- **Android:** en Chrome, toque el botón **Instalar aplicación**, o los tres puntos › **Instalar app**.
- **iPhone:** en **Safari**, toque Compartir (el cuadrado con la flecha) › **Agregar a inicio**.

El ícono queda en la pantalla principal del celular.

---

## Cómo actualizar la aplicación

Cambie el archivo en GitHub (*Add file › Upload files* para reemplazarlo). Los celulares reciben la nueva versión al cerrar y volver a abrir la aplicación con conexión a internet.

## Solución de problemas

| Problema | Solución |
|---|---|
| "Falta configurar la aplicación" | Revise `config.js` (Paso 6). |
| "Usuario o clave incorrectos" con el admin | Revise que el correo del Paso 4 sea exactamente `admin@bitacora.example.com` y que se haya marcado *Auto Confirm User*. |
| "Su usuario no tiene perfil" | No se ejecutó el Paso 4.2. |
| No se pueden crear usuarios | Revise que la función se llame exactamente `gestionar-usuarios`. Si da error de autorización, entre a la función y desactive **Verify JWT** (la función verifica por sí misma que la solicitud provenga de un administrador). |
| Proyecto pausado | En el plan gratuito, Supabase pausa los proyectos tras una semana sin uso. Con uso diario no ocurre. Para reactivarlo, entre a Supabase y toque **Restore**. |

## Funciones que se agregan o quitan

En **Funciones**, el administrador define qué utiliza el condominio: vehículos de visita, visitas y personal externo, encomiendas, encargos, llaves, recados, permisos, tareas, reportes del personal, fotos del equipo y cumpleaños. Al quitar una función, deja de mostrarse para todos y sus registros se conservan. Turno, novedades, alertas, avisos e informe diario están siempre incluidos.

Las visitas, las fotos y los cumpleaños vienen desactivados, porque contienen datos personales. Requieren `supabase/actualizacion-8.sql`. Las tareas también vienen desactivadas y requieren `supabase/actualizacion-9.sql`. Las llaves, los encargos y las fotos de antes y después requieren `supabase/actualizacion-10.sql`. Los trabajos del día, el historial de tareas y las personas a cargo de un equipo requieren `supabase/actualizacion-11.sql`.

- **Visitas y personal externo:** nombre, departamento y hora. Para un trabajo externo (pintura, piscina, gasfitería) se registran la empresa u oficio, el lugar y la hora de salida. El RUT puede ser opcional, obligatorio o no solicitarse. Los registros se eliminan automáticamente a los 30 días, o en el plazo definido.
- **Fotos y cumpleaños:** cada persona los agrega en **Mi perfil**, de forma voluntaria. Se abre al tocar su nombre, en la parte superior. Del cumpleaños se guardan el día y el mes, sin el año.
- **Tareas:** la jefatura asigna tareas a una persona o a un equipo, con plazo opcional. El responsable toca **Marcar realizada** o **No se pudo realizar**, y quedan registrados su nombre y la hora. Cada persona también puede crear tareas propias. Al asignarla, la jefatura puede **solicitar una foto del resultado**: la tarea no se marca realizada sin ella. Las tareas que se repiten se eligen en **Usar una tarea anterior**, sin escribirlas de nuevo.
- **Historial de tareas:** la base de datos registra quién asignó cada tarea, a quién, cuándo se inició y cómo terminó. No se puede modificar desde la aplicación y se conserva aunque la tarea se borre. Sirve como antecedente de que un trabajo fue asignado; no reemplaza la denuncia de un accidente laboral.
- **Trabajos del día y reporte final:** aseo, jardinería y personal externo tocan **Iniciar un trabajo** y fotografían cómo está el lugar. Al terminar, agregan la foto del resultado. Cada trabajo guarda su horario y sus dos fotos, y puede terminar horas más tarde. Al final de la jornada, el reporte reúne los trabajos propios y los asignados, realizados o no, con el motivo, y la rutina del área. Si una persona está a cargo del equipo, su reporte incluye también los trabajos de su equipo. La jefatura ve las dos fotos juntas y puede ampliarlas. Solo acceden a las fotos la jefatura y el personal a cargo de ese registro.
- **Llaves:** la jefatura registra el inventario por torre o espacio. Cada llave puede controlarse por su nombre (caldera, piscina, azotea) o solo por la cantidad total. Conserjería registra los préstamos, las devoluciones y los extravíos.
- **Encargos (cargo fijo):** objetos que una persona deja en conserjería para que otra los retire, con el lugar donde quedan guardados, incluido el refrigerador.
- **Revisión del cambio de turno:** quien recibe marca las llaves y los encargos presentes. Lo que falta queda como alerta, y el reporte de turno indica cuántas llaves se entregan y si se usó alguna. Los préstamos cerrados se eliminan al año y los encargos entregados, a los 90 días.
- **Mi perfil** está siempre incluido: foto, cargo, turno, tiempo en el condominio y tareas pendientes. El administrador registra la fecha de ingreso en **Usuarios**.

## Permisos por cargo

| Cargo | Agrega o quita usuarios | Modifica reglas y funciones | Consulta informes y visitas | Registra en el libro |
|---|---|---|---|---|
| Administrador | Sí | Sí | Sí | Sí |
| Jefatura (comité, mayordomo) | No | No | Sí | No |
| Conserje y guardia | No | No | Visitas de los últimos 3 días | Sí |
| Personal de áreas | No | No | No | Solo su reporte, o los de su equipo si está a cargo |
| Personal externo | No | No | No | Solo su trabajo, o el de su empresa si está a cargo |

Cuando una persona deja de trabajar en el condominio, el administrador toca **Quitar acceso**. La persona no puede volver a ingresar, y sus registros se conservan con su nombre. Su foto y su cumpleaños se eliminan.

**Personal externo.** Para una visita única, conserjería registra el ingreso en **Visitas y externos**, sin necesidad de usuario. Para un servicio periódico, como la mantención de la piscina, el administrador crea un usuario con el cargo **Personal externo**, su empresa y una fecha de término. Ese usuario solo puede reportar su trabajo.

## Pantalla de Ayuda

Se abre desde **Menú** > **Ayuda** o desde **Inicio**. Cada cargo accede solo a las preguntas de sus pantallas. Al abrirla desde una pantalla, comienza con las preguntas correspondientes.

- **Cambiar o agregar preguntas:** lista `AYUDA` en `app.js`. Si cambia el nombre de un botón, actualícelo también en esa lista.
- **Horario y WhatsApp de soporte:** `soporte` en `config.js`. Ese archivo es público, por lo que debe usarse un número de trabajo. Si deja el número vacío, el botón no aparece.

## Vigilante automático

`.github/workflows/vigilante.yml` revisa la demo una vez por hora desde GitHub Actions. Si algo no responde, abre un aviso (Issue) asignado al dueño del repositorio, y GitHub le envía un correo. Cuando todo vuelve a responder, cierra el aviso.

- **Probarlo:** pestaña **Actions** > **Vigilante** > **Run workflow** > marque **Simulacro**. Luego ejecútelo nuevamente sin marcarlo, para que el aviso se cierre.
- **Vigilar la app real:** cambie `PAGINA`, `BASE` y `CLAVE_PUBLICA` en ese archivo. No incluya en él la clave `sb_secret_`.
- Si el repositorio pasa 60 días sin cambios, GitHub desactiva la revisión programada. Se reactiva en **Actions** > **Vigilante** > **Enable workflow**.

## Límites del plan gratuito de Supabase

500 MB de base de datos y 1 GB para fotos. La aplicación comprime cada foto a 100–200 KB, lo que permite almacenar miles.
