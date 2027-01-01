// =====================================================================
//  BITÁCORA DE CONSERJERÍA · Lógica de la app
//  Datos compartidos en Supabase. Cada pantalla se arma desde el objeto S.
// =====================================================================
(() => {
"use strict";
const CFG = window.BITACORA_CONFIG || {};
const DOMINIO = "@bitacora.example.com";
const $ = (s) => document.querySelector(s);
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const H = 3600e3, D = 24 * H, now = () => Date.now();
const p2 = (n) => String(n).padStart(2, "0");
const ymd = (t) => { const d = new Date(t); return d.getFullYear() + "-" + p2(d.getMonth() + 1) + "-" + p2(d.getDate()); };
const hm = (t) => new Date(t).toLocaleTimeString("es-CL", { hour: "2-digit", minute: "2-digit" });
const dt = (t) => new Date(t).toLocaleDateString("es-CL", { day: "numeric", month: "short" }) + " " + hm(t);
const fmtH = (h) => h < 1 ? Math.round(h * 60) + " min" : Math.floor(h) + " h " + Math.round((h % 1) * 60) + " min";
const ms = (t) => (t ? Date.parse(t) : null);
const iso = (t) => new Date(t).toISOString();
const dateMs = (s) => { const [y, m, d] = s.split("-"); return +new Date(+y, m - 1, +d); };
const pl = (n, uno, varios) => `${n} ${n === 1 ? uno : varios}`;
const fdate = (s) => new Date(dateMs(s)).toLocaleDateString("es-CL", { weekday: "short", day: "numeric", month: "short" });

const ROLES = { admin: "Administrador", jefatura: "Jefatura", conserje: "Conserje", guardia: "Guardia", personal: "Personal de áreas", externo: "Personal externo" };
const TABS = {
  guardia: [["inicio", "Inicio"], ["perfil", "Mi perfil"], ["turno", "Turno"], ["nov", "Novedades"], ["al", "Alertas"], ["tar", "Tareas"], ["avisos", "Avisos y mensajes"], ["est", "Estacionamientos"], ["vis", "Visitas y externos"], ["paq", "Encomiendas"], ["enc", "Encargos"], ["llav", "Llaves"], ["rec", "Recados"], ["perm", "Permisos"], ["eq", "Equipo"], ["ayuda", "Ayuda"]],
  personal: [["inicio", "Inicio"], ["perfil", "Mi perfil"], ["rep", "Mi reporte"], ["tar", "Tareas"], ["avisos", "Avisos y mensajes"], ["perm", "Permisos"], ["hist", "Mis envíos"], ["eq", "Equipo"], ["ayuda", "Ayuda"]],
  externo: [["inicio", "Inicio"], ["perfil", "Mi perfil"], ["trab", "Reportar trabajo"], ["tar", "Tareas"], ["hist", "Mis envíos"], ["ayuda", "Ayuda"]],
  jefatura: [["inicio", "Inicio"], ["perfil", "Mi perfil"], ["perm", "Permisos"], ["al", "Alertas"], ["inf", "Informe diario"], ["tar", "Tareas"], ["per", "Reportes del personal"], ["avisos", "Avisos y mensajes"], ["rondas", "Flujo de estacionamientos"], ["llav", "Llaves"], ["eq", "Equipo"], ["ayuda", "Ayuda"]],
  admin: [["inicio", "Inicio"], ["perfil", "Mi perfil"], ["usr", "Usuarios"], ["reg", "Reglas"], ["fun", "Funciones"], ["tar", "Tareas"], ["avisos", "Avisos y mensajes"], ["perm", "Permisos"], ["al", "Alertas"], ["inf", "Informe diario"], ["rondas", "Flujo de estacionamientos"], ["per", "Reportes del personal"], ["turno", "Turno"], ["est", "Estacionamientos"], ["vis", "Visitas y externos"], ["paq", "Encomiendas"], ["enc", "Encargos"], ["llav", "Llaves"], ["nov", "Novedades"], ["rec", "Recados"], ["eq", "Equipo"], ["ayuda", "Ayuda"]]
};
TABS.conserje = TABS.guardia;
// Funciones que el administrador agrega o quita en cada condominio: [clave, nombre, para qué sirve, pantallas].
// Turno, novedades, alertas, avisos e informe diario están siempre.
const MODS = [
  ["est", "Vehículos de visita", "Patentes, estacionamientos, registros y gráfico de vehículos.", ["est", "rondas"]],
  ["vis", "Visitas y externos", "Registro de ingresos: quién, a qué hora y con qué motivo.", ["vis"]],
  ["paq", "Encomiendas", "Paquetes recibidos en conserjería o bodega.", ["paq"]],
  ["enc", "Encargos (cargo fijo)", "Objetos que una persona deja en conserjería para que otra los retire.", ["enc"]],
  ["llav", "Llaves", "Inventario por torre o espacio, préstamos y revisión en cada cambio de turno.", ["llav"]],
  ["rec", "Recados", "Mensajes para residentes o proveedores.", ["rec"]],
  ["perm", "Permisos", "Solicitudes del personal y respuesta de la jefatura.", ["perm"]],
  ["tar", "Tareas", "Tareas asignadas y trabajos del día, con fotos, horario e historial.", ["tar"]],
  ["per", "Reportes del personal", "Trabajo diario de aseo, jardinería, otras áreas y personal externo, con fotos de antes y después.", ["per", "rep", "trab", "hist"]],
  ["foto", "Fotos del equipo", "Fotografía de cada persona junto a su nombre.", []],
  ["cumple", "Cumpleaños", "Muestra en Inicio los cumpleaños del día.", []]
];
const MODDE = Object.fromEntries(MODS.flatMap(([k, , , l]) => l.map((t) => [t, k])));
// Plazos propios de una función: [regla, texto, valor inicial].
const PLAZO = { llav: ["llavDays", "Avisar si un préstamo supera (días)", 1], enc: ["encDays", "Avisar si no se retira en (días)", 2] };
const RUTS = { opcional: "Opcional", si: "Obligatorio", no: "No se pide" };
// Si no se ha elegido nada, están todas menos estas.
const APAGADAS = ["vis", "foto", "cumple", "tar", "llav", "enc"];
const activa = (k, r = S.rules) => { const m = r.mod || {}; return k in m ? !!m[k] : !APAGADAS.includes(k); };
const conFichas = (r) => activa("foto", r) || activa("cumple", r);
const tabsDe = (u) => TABS[u.role].filter(([k]) => (k === "eq" ? conFichas() : !MODDE[k] || activa(MODDE[k])));
// Botones de la barra de abajo en el celular. El resto se abre desde Inicio.
const BARRA = { guardia: ["inicio", "turno", "nov", "al"], conserje: ["inicio", "turno", "nov", "al"], personal: ["inicio", "rep", "avisos", "perm"], externo: ["inicio", "trab", "hist"], jefatura: ["inicio", "perm", "al", "inf"], admin: ["inicio", "usr", "perm", "al"] };
const CORTO = { avisos: "Avisos", inf: "Informe", trab: "Reportar" };
const EN_INICIO = { est: "Vehículos de visita", rondas: "Flujo de vehículos" };
const ICO = { inicio: "M3 11 12 4l9 7v9h-6v-6H9v6H3z", turno: "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 7v5l3 2", nov: "M5 3h10l4 4v14H5zM9 11h6M9 15h6", al: "M6 17v-6a6 6 0 0 1 12 0v6l2 2H4zM10 22h4", avisos: "M4 5h16v11H10l-5 4v-4H4z",
  est: "M4 17v-5l2-6h12l2 6v5zM4 12h16M7 17v2M17 17v2", ronda: "M3 7h18v10H3zM7 12h10", paq: "M3 8l9-5 9 5v8l-9 5-9-5zM3 8l9 5 9-5M12 13v8", rec: "M6 3h12v18l-6-4-6 4z", perm: "M4 6h16v15H4zM4 11h16M8 3v5M16 3v5", rep: "M4 7l2 2 3-4M4 16l2 2 3-4M13 7h7M13 16h7",
  hist: "M4 4h16v5H4zM6 9v11h12V9M10 13h4", inf: "M4 20h16M7 16v-5M12 16V6M17 16v-8", per: "M9 5a3 3 0 1 0 0 6 3 3 0 0 0 0-6zM3 20c0-4 3-6 6-6s6 2 6 6M16 5a3 3 0 0 1 0 6M18 14c2 1 3 3 3 6", reg: "M4 7h9M17 7h3M4 17h3M11 17h9M15 5v4M9 15v4" };
ICO.vis = "M12 3a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5zM12 8v7M7.5 12.5l4.5-2.5 4.5 2.5M9 21l3-6 3 6"; ICO.fun = "M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM16.5 13v7M13 16.5h7";
ICO.ayuda = "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM9.5 9.5a2.5 2.5 0 1 1 3.6 2.2c-.7.4-1.1.9-1.1 1.8M12 16.9v.1"; ICO.eq = "M12 4a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM4 21c0-4.5 3.5-7 8-7s8 2.5 8 7"; ICO.perfil = ICO.eq; ICO.eq = ICO.per; ICO.tar = "M6 4h12v17H6zM9 2h6v4H9zM9 13l2 2 4-4"; ICO.llav = "M8 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM12 12h9M17 12v4M20.5 12v3"; ICO.enc = "M5 8h14l1 13H4zM9 8V6a3 3 0 0 1 6 0v2M9 14l2 2 4-4"; ICO.trab = ICO.rep; ICO.usr = ICO.per; ICO.rondas = ICO.est;
const ico = (k) => `<svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><path d="${ICO[k]}"/></svg>`;
const DESC = { turno: "Recibir o entregar el turno", est: "Registrar llegada y salida", vis: "Registrar visitas y personal externo", paq: "Recibir y entregar paquetes", llav: "Prestar, recibir y revisar llaves", enc: "Objetos por entregar a otra persona", nov: "Registrar lo ocurrido", rec: "Registrar y entregar recados", avisos: "Mensajes de jefatura", perm: "Solicitar un permiso", al: "Asuntos por revisar", rep: "Trabajos de hoy y reporte final", hist: "Mis reportes enviados", trab: "Trabajos de hoy y reporte final", tar: "Mis tareas pendientes", eq: "Personal del condominio", ayuda: "Guía de uso y soporte" };
const DESCJ = { perm: "Aprobar o rechazar solicitudes", al: "Asuntos pendientes", inf: "Resumen del día para revisar o enviar", per: "Trabajo realizado por persona", avisos: "Enviar y leer mensajes", rondas: "Días y horas de mayor uso", tar: "Asignar y revisar tareas", llav: "Inventario, préstamos y extravíos", usr: "Agregar o quitar personas", reg: "Plazos, tareas y estacionamientos", fun: "Agregar o quitar funciones" };
const PTIPOS = ["Día libre", "Salir antes del turno", "Llegar más tarde", "Cambio de turno", "Hora médica", "Trámite personal", "Otro"];
const ST = { pendiente: ["y", "Esperando respuesta"], aprobado: ["g", "Aprobado"], rechazado: ["r", "Rechazado"] };
const EMPRESAS = ["Chilexpress", "Starken", "Correos de Chile", "Mercado Libre", "Blue Express", "Otra"];
const TIPOS_NOV = ["Ruido molesto", "Daño o desperfecto", "Seguridad", "Mantención", "Emergencia", "Proveedor o visita", "Llegada o salida", "Otro"];

// ---------- Conexión ----------
const listo = CFG.url && !CFG.url.includes("TU-PROYECTO") && CFG.key && !CFG.key.includes("PEGA-AQUI");
// Con mala señal una petición puede quedar colgada: se corta a los 20 segundos (las fotos, a los 60).
const conPlazo = (u, o = {}) => {
  const c = new AbortController(), s = o.signal; setTimeout(() => c.abort(), String(u).includes("/storage/") ? 60000 : 20000);
  if (s) { if (s.aborted) c.abort(); else s.addEventListener("abort", () => c.abort()); }
  return fetch(u, { ...o, signal: c.signal });
};
const sb = listo ? window.supabase.createClient(CFG.url, CFG.key, { global: { fetch: conPlazo } }) : null;
const lenta = (e) => /abort/i.test(e.message || e), sinRed = (e) => !navigator.onLine || /fetch|network|load failed|edge function/i.test(e.message || e);

let S = null, gente = [], cur = null, tab = null, idate = null, DAY = null, big = false, busy = false;
let visTrab = false, llExt = false, estVista = "llegadas", rondaVer = null, ronda = null, flDias = 7, ayDe = "";
const RK = () => "relevo-ronda-" + cur;
const guardaRonda = () => { try { ronda ? localStorage.setItem(RK(), JSON.stringify(ronda)) : localStorage.removeItem(RK()); } catch (e) {} };
const cargaRonda = () => { try { ronda = JSON.parse(localStorage.getItem(RK()) || "null"); } catch (e) { ronda = null; } };
const pend = {}, urls = {};
let borr = {}, envio = null; // borradores por campo y formulario que se está enviando
let instalar = null;

const isBoss = (u) => u.role === "jefatura" || u.role === "admin";
const isCons = (u) => ["admin", "jefatura", "guardia", "conserje"].includes(u.role);
const isTurno = (u) => u.role === "guardia" || u.role === "conserje";
const me = () => S && S.users.find((u) => u.id === cur);
const nm = (id) => (gente.find((u) => u.id === id) || {}).name || "—";
const toLabel = (t) => ({ todos: "Todos", conserjeria: "Conserjes y guardias", guardia: "Conserjes y guardias", personal: "Personal de áreas", externo: "Personal externo", jefatura: "Jefatura" })[t] || nm(t);
const recipients = (a) => S.users.filter((x) => x.activo && x.id !== a.from && ((a.to === "todos" && x.role !== "externo") || a.to === x.role || a.to === x.id || (a.to === "jefatura" && isBoss(x)) || ((a.to === "conserjeria" || a.to === "guardia") && isTurno(x))));
const canSee = (a, u) => isBoss(u) || a.from === u.id || recipients(a).some((x) => x.id === u.id);
const unread = (u) => S.avisos.filter((a) => a.from !== u.id && recipients(a).some((x) => x.id === u.id) && !a.reads[u.id]);
const spotNum = (sp) => parseInt(String(sp).replace(/\D/g, "")) || 0;
const normSpot = (x) => { const t = String(x || "").trim().toUpperCase().replace(/\s/g, ""); return /^\d+$/.test(t) ? "V" + parseInt(t) : t; };
const pendPerm = () => S.permisos.filter((p) => p.estado === "pendiente");

function toast(m, seg = 3.2) { const t = $("#toast"); t.textContent = m; t.hidden = false; clearTimeout(toast.t); toast.t = setTimeout(() => (t.hidden = true), seg * 1000); }
async function q(p) { const { data, error } = await p; if (error) throw error; return data; }
// Cada envío lleva su propio id. Si se reintenta algo que sí había llegado, la base lo rechaza por repetido y no queda doble.
// El mismo contenido usa el mismo id hasta que se confirma. "k" lo identifica cuando el contenido incluye la hora.
let envios = {};
const unaVez = async (p) => { const { error } = await p; if (error && !(error.code === "23505" && /_pkey/.test(error.message))) throw error; };
async function nuevo(tabla, fila, k = JSON.stringify(fila)) {
  const x = envios[tabla + k], v = x && now() - x.t < 15 * 60e3 ? x : (envios[tabla + k] = { id: crypto.randomUUID(), t: now() });
  await unaVez(sb.from(tabla).insert({ id: v.id, ...fila }));
  return v.id;
}
// Varias filas de una vez, con la misma protección: entran todas o ninguna.
async function nuevos(tabla, filas) {
  const k = tabla + JSON.stringify(filas), v = (envios[k] = envios[k] || filas.map(() => crypto.randomUUID()));
  await unaVez(sb.from(tabla).insert(filas.map((f, i) => ({ id: v[i], ...f }))));
}

// ---------- Traducción de filas de la base de datos al formato de la app ----------
const mShift = (r) => ({ id: r.id, userId: r.por, start: ms(r.ts), recibe: r.recibe, entrega: r.entrega, guards: r.guardias || "", equipos: r.equipos || "", obs: r.obs || "" });
const mPark = (r) => ({ id: r.id, plate: r.patente, spot: r.lugar, depto: r.depto, metodo: r.metodo || "", in: ms(r.entrada), out: ms(r.salida), by: nm(r.por) });
const mPkg = (r) => ({ id: r.id, depto: r.depto, empresa: r.empresa || "", loc: r.ubicacion || "", obs: r.obs || "", in: ms(r.llegada), out: ms(r.retiro), who: r.retira || "", by: nm(r.por) });
const mNews = (r) => ({ id: r.id, userId: r.por, ts: ms(r.ts), type: r.tipo, depto: r.depto || "", desc: r.descripcion, accion: r.accion || "", photos: r.fotos || [], open: r.abierta, by: nm(r.por) });
const mRec = (r) => ({ id: r.id, ts: ms(r.ts), para: r.para, desc: r.descripcion, done: r.entregado, by: nm(r.por) });
const mJob = (j) => ({ id: j.id, que: j.que, est: j.est, nota: j.nota || "", ini: ms(j.ini), fin: ms(j.fin), por: j.por || "", photos: j.fotos || [], antes: j.antes || [] });
const mRep = (r) => ({ id: r.id, ts: ms(r.ts), userId: r.por, name: nm(r.por), area: r.area || "", tasks: r.tareas || [], extra: r.extra || "", obs: r.obs || "", photos: r.fotos || [], antes: r.fotos_antes || [], empresa: r.empresa || "", lugar: r.lugar || "", jobs: (r.trabajos || []).map(mJob) });
const mRonda = (r) => ({ id: r.id, ts: ms(r.ts), userId: r.por, by: nm(r.por), found: (r.items && r.items.found) || [], missing: (r.items && r.items.missing) || [], obs: r.obs || "" });
const mTar = (r) => ({ id: r.id, ts: ms(r.ts), from: r.de, to: r.para, que: r.que, vence: r.vence || "", estado: r.estado, nota: r.nota || "", byId: r.hecha_por, by: r.hecha_por ? nm(r.hecha_por) : "", byTs: ms(r.hecha_ts), photos: r.fotos || [], antes: r.fotos_antes || [], pide: !!r.pide_foto, ini: ms(r.inicio), iniBy: r.inicio_por || "" });
const mKey = (r) => ({ id: r.id, g: r.grupo, n: r.nombre || "", cant: r.cantidad, on: r.activa });
const mMov = (r) => ({ id: r.id, ts: ms(r.ts), key: r.llave, ext: r.tipo === "extravio", cant: r.cantidad, cual: r.cual || "", who: r.quien || "", dep: r.depto || "", nota: r.nota || "", by: nm(r.por), end: ms(r.cierre), endBy: r.cierre_por ? nm(r.cierre_por) : "", perd: !!r.perdida });
// Revisión del cambio de turno. Cada línea: t ("l" llave o "e" encargo), id, g grupo, n nombre, e esperadas, h las que hay.
const mRev = (r) => ({ id: r.id, ts: ms(r.ts), by: nm(r.por), turno: r.turno || "", det: r.detalle || [] });
const mEnc = (r) => ({ id: r.id, in: ms(r.ts), que: r.que, deja: r.deja, dep: r.depto || "", para: r.para, loc: r.lugar || "", fec: r.retira_el || "", obs: r.obs || "", by: nm(r.por), out: ms(r.entrega), who: r.entregado_a || "", outBy: r.entrega_por ? nm(r.entrega_por) : "" });
const mVis = (r) => ({ id: r.id, in: ms(r.entrada), name: r.nombre, rut: r.rut || "", depto: r.depto, trab: r.motivo || "", out: ms(r.salida), by: nm(r.por) });
const mPerm = (r) => ({ id: r.id, ts: ms(r.ts), userId: r.por, name: nm(r.por), tipo: r.tipo, desde: r.desde, hasta: r.hasta || "", hora: r.hora || "", motivo: r.motivo, estado: r.estado, resp: r.respuesta || "", respBy: r.resp_por ? nm(r.resp_por) : "", respTs: ms(r.resp_ts) });

// Supabase entrega hasta 1000 filas por consulta: se piden por partes hasta tenerlas todas.
async function todas(consulta) {
  const out = [];
  for (let i = 0; ; i += 1000) { const r = await q(consulta().range(i, i + 999)); out.push(...r); if (r.length < 1000) return out; }
}
// Si falta correr alguna actualización en Supabase, la app sigue funcionando y la pantalla lo avisa.
const sinTabla = (e) => { if (e.code === "PGRST205" || e.code === "42P01") return null; throw e; };
async function load() {
  const perfiles = await q(sb.from("perfiles").select("*").order("nombre"));
  // Se arma en N y recién al final reemplaza a S: así se puede tocar la app mientras recarga,
  // y si se corta internet a la mitad quedan los datos anteriores.
  const N = { users: perfiles.map((p) => ({ id: p.id, user: p.usuario, name: p.nombre, role: p.rol, area: p.area || "", activo: p.activo, vence: p.vence || "", empresa: p.empresa || "", ingreso: p.ingreso || "", enc: !!p.encargado && (p.rol === "personal" || p.rol === "externo") })), conIngreso: perfiles.some((p) => "ingreso" in p), conEnc: perfiles.some((p) => "encargado" in p) };
  gente = N.users;
  const yo = gente.find((x) => x.id === cur);
  if (!yo) throw new Error("Su usuario no tiene perfil. Comuníquese con el administrador.");
  if (!yo.activo) throw new Error("Su usuario está desactivado. Comuníquese con el administrador.");
  if (yo.vence && yo.vence < ymd(now())) throw new Error(`Su acceso terminó el ${fdate(yo.vence)}. Si necesita renovarlo, comuníquese con la administración.`);
  const config = await q(sb.from("config").select("*").eq("id", 1).single());
  Object.assign(N, { rules: config.reglas, areas: config.areas, spots: config.estacionamientos, residentPlates: config.patentes_residentes || [] });
  const cons = isCons(yo);
  const hace = (d) => `"${iso(now() - d * D)}"`;
  const pd = Math.max(N.rules.plateDays || 30, 7);
  // Lo que está quitado en Funciones no se pide: así desaparece también de alertas, conteos y reportes.
  const nada = Promise.resolve([]), on = (k) => activa(k, N.rules);
  const [tu, es, en, no, re, rp, av, le, pe, ro, vi, fi, ta, lk, lm, ec, lr] = await Promise.all([
    cons ? q(sb.from("turnos").select("*").gte("ts", iso(now() - 14 * D)).order("ts")) : nada,
    cons && on("est") ? todas(() => sb.from("estacionamientos").select("*").or(`salida.is.null,entrada.gte.${hace(pd)}`).order("entrada").order("id")) : nada,
    cons && on("paq") ? q(sb.from("encomiendas").select("*").or(`retiro.is.null,llegada.gte.${hace(14)}`)) : nada,
    cons ? q(sb.from("novedades").select("*").or(`abierta.eq.true,ts.gte.${hace(14)}`)) : nada,
    cons && on("rec") ? q(sb.from("recados").select("*").or(`entregado.eq.false,ts.gte.${hace(14)}`)) : nada,
    on("per") ? q(sb.from("reportes").select("*").gte("ts", iso(now() - 30 * D))) : nada,
    q(sb.from("avisos").select("*").gte("ts", iso(now() - 60 * D))),
    q(sb.from("lecturas").select("*").gte("ts", iso(now() - 60 * D))),
    on("perm") ? q(sb.from("permisos").select("*").gte("ts", iso(now() - 90 * D))) : nada,
    cons && on("est") ? q(sb.from("rondas").select("*").gte("ts", iso(now() - pd * D)).order("ts")) : nada,
    cons && on("vis") ? todas(() => sb.from("visitas").select("*").gte("entrada", iso(dateMs(ymd(now())) - 2 * D)).order("entrada").order("id")).catch(sinTabla) : nada,
    conFichas(N.rules) && yo.role !== "externo" ? q(sb.from("fichas").select("*")).catch(sinTabla) : nada,
    on("tar") ? q(sb.from("tareas").select("*").or(`estado.eq.pendiente,ts.gte.${hace(60)}`)).catch(sinTabla) : nada,
    cons && on("llav") ? q(sb.from("llaves").select("*").order("grupo").order("nombre")).catch(sinTabla) : nada,
    cons && on("llav") ? q(sb.from("llaves_mov").select("*").or(`cierre.is.null,ts.gte.${hace(60)}`).order("ts")).catch(sinTabla) : nada,
    cons && on("enc") ? q(sb.from("encargos").select("*").or(`entrega.is.null,ts.gte.${hace(30)}`).order("ts")).catch(sinTabla) : nada,
    cons && (on("llav") || on("enc")) ? q(sb.from("revisiones").select("*").gte("ts", iso(now() - 14 * D)).order("ts")).catch(sinTabla) : nada
  ]);
  const reads = {};
  le.forEach((l) => ((reads[l.aviso] = reads[l.aviso] || {})[l.usuario] = ms(l.ts)));
  Object.assign(N, {
    shifts: tu.map(mShift), parking: es.map(mPark), packages: en.map(mPkg), news: no.map(mNews), recados: re.map(mRec),
    reports: rp.map(mRep), permisos: pe.map(mPerm), rondas: ro.map(mRonda), visits: vi && vi.map(mVis), tareas: ta && ta.map(mTar), llaves: lk && lm && lr && lk.map(mKey), llmov: (lm || []).map(mMov), encargos: ec && lr && ec.map(mEnc), revs: (lr || []).map(mRev), fichas: fi && Object.fromEntries(fi.map((f) => [f.usuario, { foto: f.foto || "", cumple: f.cumple || "" }])),
    avisos: av.map((r) => ({ id: r.id, ts: ms(r.ts), from: r.de, fromName: nm(r.de), to: r.para, title: r.titulo, body: r.cuerpo, important: r.importante, ref: r.ref || "", reads: reads[r.id] || {} }))
  });
  S = N; DAY = null;
}

async function loadDay(d) {
  const a = iso(dateMs(d)), b = iso(dateMs(d) + D);
  const rng = (t, c, k) => k && !activa(k) ? [] : q(sb.from(t).select("*").gte(c, a).lt(c, b));
  const [tu, es, e1, e2, no, re, rp, p1, p2_, ro, vi, lr, tt, l1, l2, c1, c2] = await Promise.all([
    rng("turnos", "ts"), rng("estacionamientos", "entrada", "est"), rng("encomiendas", "llegada", "paq"), rng("encomiendas", "retiro", "paq"),
    rng("novedades", "ts"), rng("recados", "ts", "rec"), rng("reportes", "ts", "per"), rng("permisos", "ts", "perm"), rng("permisos", "resp_ts", "perm"), rng("rondas", "ts", "est"),
    activa("vis") ? rng("visitas", "entrada").catch(sinTabla) : [], S.revs.length ? rng("revisiones", "ts") : [], activa("tar") && S.tareas ? rng("tareas", "hecha_ts") : [],
    ...["ts", "cierre"].map((c) => (activa("llav") && S.llaves ? rng("llaves_mov", c) : [])), ...["ts", "entrega"].map((c) => (activa("enc") && S.encargos ? rng("encargos", c) : []))
  ]);
  const uniq = (l) => [...new Map(l.map((r) => [r.id, r])).values()];
  DAY = { d, shifts: tu.map(mShift), park: es.map(mPark).sort((x, y) => x.in - y.in), pkgs: uniq([...e1, ...e2]).map(mPkg), news: no.map(mNews).sort((x, y) => x.ts - y.ts), rec: re.map(mRec), reps: rp.map(mRep), perm: uniq([...p1, ...p2_]).map(mPerm), rondas: ro.map(mRonda).sort((x, y) => x.ts - y.ts), vis: (vi || []).map(mVis).sort((x, y) => x.in - y.in), revs: lr.map(mRev).sort((x, y) => x.ts - y.ts), encs: uniq([...c1, ...c2]).map(mEnc).sort((x, y) => x.in - y.in), lmov: uniq([...l1, ...l2]).map(mMov).filter((m) => llav(m.key)).sort((x, y) => x.ts - y.ts) };
  // Las tareas que ya van dentro de un reporte no se repiten en el informe.
  const ya = new Set(DAY.reps.flatMap((x) => x.jobs.filter((j) => j.est !== "pendiente").map((j) => j.id)));
  DAY.tar = tt.map(mTar).filter((x) => x.estado !== "pendiente" && !ya.has(x.id)).sort((x, y) => x.byTs - y.byTs);
}

// ---------- Alertas automáticas ----------
function alerts() {
  const a = [], n = now(), r = S.rules;
  S.packages.filter((p) => !p.out).forEach((p) => {
    const d = Math.floor((n - p.in) / D);
    if (d >= r.pkgWarn) { const red = d >= r.pkgMax; a.push({ lv: red ? "r" : "y", cat: "Encomienda", t: `Depto. ${p.depto}: paquete de ${p.empresa} lleva ${pl(d, "día", "días")} en ${p.loc}`, s: red ? `Supera el máximo de ${pl(r.pkgMax, "día", "días")}. Avisar a administración y al residente.` : "Recordar al residente que lo retire." }); }
  });
  S.parking.filter((v) => !v.out).forEach((v) => {
    const h = (n - v.in) / H;
    if (h >= r.visitHours) a.push({ lv: "r", cat: "Estacionamiento", t: `${v.plate} lleva ${fmtH(h)} en ${v.spot} (visita al ${v.depto})`, s: `El máximo permitido es ${r.visitHours} h.` });
    if (S.residentPlates.includes(v.plate)) a.push({ lv: "r", cat: "Estacionamiento", t: `${v.plate} es de un residente y está en el estacionamiento de visitas ${v.spot}`, s: "Los residentes no pueden usar estacionamientos de visita." });
  });
  const since = n - r.plateDays * D, c = {};
  S.parking.filter((v) => v.in >= since).forEach((v) => (c[v.plate] = (c[v.plate] || 0) + 1));
  Object.entries(c).forEach(([p, k]) => { if (k >= r.plateRepeat) a.push({ lv: "y", cat: "Estacionamiento", t: `${p} usó estacionamientos de visita ${k} veces en ${r.plateDays} días`, s: "Posible uso como estacionamiento propio. Revisar con administración." }); });
  S.news.filter((x) => x.open).forEach((x) => a.push({ lv: "y", cat: "Novedad abierta", t: `${x.type}${x.depto ? " · depto. " + x.depto : ""}: ${x.desc}`, s: `Registrada el ${dt(x.ts)} y sigue pendiente.` }));
  const vr = {}; (S.rondas || []).filter((x) => x.ts >= since).forEach((x) => new Set(x.found.map((i) => i.p)).forEach((pl) => (vr[pl] = (vr[pl] || 0) + 1)));
  Object.entries(vr).forEach(([pl, k]) => { if (k >= r.plateRepeat) a.push({ lv: "y", cat: "Registro de estacionamientos de visita", t: `${pl} apareció en ${k} registros de estacionamiento en ${r.plateDays} días`, s: "Uso habitual. Revisar con administración." }); });
  S.recados.filter((x) => !x.done && n - x.ts > D).forEach((x) => a.push({ lv: "y", cat: "Recado", t: `Recado para ${x.para} sin entregar hace más de un día`, s: x.desc }));
  llAb(true).forEach((m) => a.push({ lv: "r", cat: "Llaves", t: `Llave extraviada: ${llMovNom(m)}`, s: `Registrada el ${dt(m.ts)}. Evaluar una copia o el cambio de cerradura.` }));
  const lf = revFaltan(); if (lf.length) a.push({ lv: "r", cat: "Revisión de turno", t: `No se encontró en la última revisión: ${lf.join(", ")}`, s: `Revisión del ${dt(revUlt().ts)}, realizada por ${revUlt().by}.` });
  llAb().forEach((m) => { const d = Math.floor((n - m.ts) / D); if (d >= (r.llavDays || 1)) a.push({ lv: "y", cat: "Llaves", t: `${llMovNom(m)}: ${pl(d, "día", "días")} en préstamo${m.dep ? " · " + llDep(m.dep) : ""}`, s: "Solicitar la devolución." }); });
  encPen().forEach((x) => { const d = Math.floor((n - x.in) / D), fr = x.loc === FRIO && d >= 1, ve = x.fec && x.fec < ymd(n); if (fr || ve || d >= (r.encDays || 2)) a.push({ lv: fr ? "r" : "y", cat: "Encargo", t: `${x.que}${x.dep ? " · " + llDep(x.dep) : ""}: ${d < 1 ? "pendiente de retiro" : pl(d, "día", "días") + " sin retirar"}${fr ? " y requiere refrigeración" : ""}`, s: ve ? `El retiro estaba previsto para el ${fdate(x.fec)}. Avisar a la persona.` : "Avisar a la persona que lo retira o a quien lo dejó." }); });
  return a.sort((x, y) => (x.lv === "r" ? 0 : 1) - (y.lv === "r" ? 0 : 1));
}
function plateCheck(p) {
  p = p.toUpperCase().replace(/[^A-Z0-9]/g, ""); if (p.length < 4) return "";
  const r = S.rules, out = [];
  if (S.residentPlates.includes(p)) out.push(["r", "Esta patente es de un residente: no puede usar estacionamiento de visitas."]);
  if (S.parking.some((v) => !v.out && v.plate === p)) out.push(["r", "Esta patente ya figura dentro del estacionamiento."]);
  const k = S.parking.filter((v) => v.plate === p && v.in >= now() - r.plateDays * D).length;
  if (k + 1 >= r.plateRepeat) out.push(["y", `Con este ingreso suma ${k + 1} usos en ${r.plateDays} días (límite ${r.plateRepeat}). Quedará como alerta.`]);
  return out.map(([l, t]) => `<div class="warn ${l}">${esc(t)}</div>`).join("");
}

// ---------- Sugerencias al escribir (patente, depto, recados, quién retira) ----------
function sugList(id) {
  const up = (s) => String(s || "").trim().toUpperCase(), cnt = (arr) => { const m = {}; arr.forEach((k) => { if (k) m[k] = (m[k] || 0) + 1; }); return Object.entries(m).map(([v, n]) => ({ v, n })); };
  if (id === "e-pat" || id === "rd-pat") {
    const m = {};
    S.parking.forEach((v) => { const k = up(v.plate), o = (m[k] = m[k] || { n: 0, last: 0, depto: "" }); o.n++; if (v.in > o.last) { o.last = v.in; o.depto = v.depto; } });
    return Object.entries(m).map(([v, o]) => ({ v, n: o.n, info: "depto. " + o.depto, fill: id === "e-pat" ? { "e-dep": o.depto } : {} }));
  }
  if (id === "v-nom") {
    const m = {}; (S.visits || []).forEach((v) => { const o = (m[v.name] = m[v.name] || { n: 0 }); if (!!v.trab === visTrab) { o.n++; o.v = v; } });
    return Object.entries(m).filter(([, o]) => o.v).map(([v, o]) => ({ v, n: o.n, info: visTrab ? o.v.trab : "depto. " + o.v.depto, fill: visTrab ? { "v-mot": o.v.trab, "v-lug": o.v.depto } : { "v-dep": o.v.depto } }));
  }
  if (id === "e-dep" || id === "p-dep" || id === "n-dep" || id === "v-dep" || id === "c-dep") return cnt([...S.parking.map((v) => v.depto), ...(S.visits || []).filter((v) => !v.trab).map((v) => v.depto), ...S.packages.map((p) => p.depto), ...S.news.map((x) => x.depto)].map(up));
  if (id === "lm-quien") { const m = {}; S.llmov.forEach((v) => { if (v.who) { const o = (m[v.who] = m[v.who] || { n: 0 }); o.n++; o.d = v.dep; } }); return Object.entries(m).map(([v, o]) => ({ v, n: o.n, info: o.d ? llDep(o.d) : "", fill: { "lm-dep": o.d } })); }
  if (id === "c-que") return cnt((S.encargos || []).map((x) => x.que));
  if (id === "c-deja" || id === "c-ret") return cnt((S.encargos || []).flatMap((x) => [x.deja, x.para]));
  if (id === "li-g") return cnt((S.llaves || []).filter((k) => k.on).map((k) => k.g));
  if (id === "r-para") return cnt(S.recados.map((x) => String(x.para || "").trim()));
  if (id.startsWith("w-")) { const p = S.packages.find((p) => "w-" + p.id === id); return p ? cnt(S.packages.filter((q) => up(q.depto) === up(p.depto)).map((q) => String(q.who || "").trim())) : []; }
  return null;
}
function suggest(t) {
  const l = t.id && sugList(t.id); if (!l) return;
  let box = document.getElementById(t.id + "-sug");
  if (!box) { box = document.createElement("div"); box.className = "sug"; box.id = t.id + "-sug"; t.after(box); }
  const v = t.value.trim().toUpperCase(), U = (o) => o.v.toUpperCase();
  const r = v || t.id.startsWith("w-") ? l.filter((o) => U(o).includes(v) && U(o) !== v).sort((a, b) => (U(b).startsWith(v) - U(a).startsWith(v)) || b.n - a.n).slice(0, 5) : [];
  box.innerHTML = r.length ? "<small>Sugerencias. Toque una para completar:</small>" + r.map((o) => `<button type="button" data-a="sug" data-f="${t.id}" data-v="${esc(o.v)}" data-fill="${esc(JSON.stringify(o.fill || {}))}">${esc(o.v)} <small>${o.info ? esc(o.info) + " · " : ""}${o.n} ${o.n > 1 ? "veces" : "vez"}</small></button>`).join("") : "";
}
function pickSug(b) {
  const f = document.getElementById(b.dataset.f); if (!f) return;
  f.value = b.dataset.v;
  Object.entries(JSON.parse(b.dataset.fill || "{}")).forEach(([k, v]) => { const e = document.getElementById(k); if (e && !e.value) e.value = v; });
  const box = document.getElementById(f.id + "-sug"); if (box) box.innerHTML = "";
  if (f.id === "e-pat") $("#e-warn").innerHTML = plateCheck(f.value);
}
function onFocus(e) { const t = e.target; if (t.id && sugList(t.id)) { t.setAttribute("autocomplete", "off"); if (t.id.startsWith("w-")) suggest(t); } }

// ---------- Fotos ----------
const photoField = (id, t = "Fotos") => `<div class="phf" role="group" aria-label="${t}"><b>${t}</b><div class="btns"><label class="bfile">Tomar foto<input type="file" id="${id}" accept="image/*" capture="environment" data-ph="${id}"></label><label class="bfile">Abrir galería<input type="file" id="${id}-g" accept="image/*" multiple data-ph="${id}"></label></div><div class="thumbs" id="${id}-prev"></div></div>`;
const antesDespues = (a, d) => `${photoField(a, "Antes (opcional)")}${photoField(d, "Después")}<p class="mut" style="margin:-4px 0 14px">Fotografíe el lugar de trabajo, sin personas. La foto de antes se guarda al elegirla: puede cerrar la aplicación y continuar más tarde.</p>`;
const thumbs = (a, alt = "Foto adjunta") => (a && a.length ? `<div class="thumbs">${a.map((p) => `<button type="button" class="th" data-a="ver" aria-label="Ampliar: ${alt}"><img data-path="${esc(p)}"${urls[p] ? ` src="${esc(urls[p])}"` : ""} alt="${alt}"></button>`).join("")}</div>` : "");
// Con fotos de antes, se muestran las dos columnas para comparar.
const comparaFotos = (x) => (x.antes.length ? `<div class="ad"><div><small>Antes</small>${thumbs(x.antes, "Foto de antes")}</div><div><small>Después</small>${thumbs(x.photos, "Foto de después") || '<p class="mut">Sin foto</p>'}</div></div>` : thumbs(x.photos));
const nFotos = (x) => x.photos.length + (x.antes || []).length + (x.jobs || []).reduce((n, j) => n + nFotos(j), 0);
function verFoto(im) {
  const d = document.createElement("dialog"); d.className = "visor"; d.setAttribute("aria-label", im.alt);
  d.innerHTML = `<img src="${esc(im.src)}" alt="${esc(im.alt)}"><button type="button">Cerrar</button>`;
  document.body.append(d); d.addEventListener("click", () => d.close()); d.addEventListener("close", () => d.remove()); d.showModal();
}
// La foto de "antes" se sube al elegirla y el celular recuerda su ruta: la de "después" puede tomarse horas más tarde.
const esAntes = (k) => ["r-antes", "t-antes", "j-antes"].includes(k) || k.startsWith("ka-"), AK = () => "relevo-antes-" + cur;
function cargaAntes() {
  try { Object.entries(JSON.parse(localStorage.getItem(AK()) || "{}")).forEach(([k, l]) => { pend[k] = l.filter((f) => now() - f.ts < (k.startsWith("ka-") ? 60 : 3) * D); }); } catch (e) {}
}
function guardaAntes() {
  try { const o = {}; Object.keys(pend).filter(esAntes).forEach((k) => { const l = pend[k].filter((f) => f.path).map((f) => ({ path: f.path, ts: f.ts || now() })); if (l.length) o[k] = l; }); localStorage.setItem(AK(), JSON.stringify(o)); } catch (e) {}
}
function compress(file) {
  return new Promise((res) => {
    const im = new Image(), u = URL.createObjectURL(file);
    im.onload = () => {
      const m = 1000, k = Math.min(1, m / Math.max(im.width, im.height)), c = document.createElement("canvas");
      c.width = Math.round(im.width * k); c.height = Math.round(im.height * k);
      c.getContext("2d").drawImage(im, 0, 0, c.width, c.height); URL.revokeObjectURL(u);
      c.toBlob((b) => res(b ? { blob: b, url: URL.createObjectURL(b) } : null), "image/jpeg", 0.6);
    };
    im.onerror = () => res(null); im.src = u;
  });
}
async function upload(k) {
  const out = [];
  for (const f of pend[k] || []) {
    // Si un intento falla a la mitad, las fotos que ya subieron no se suben de nuevo.
    if (!f.path) { f.sube = f.sube || (async () => { const path = `${cur}/${crypto.randomUUID()}.jpg`; try { await q(sb.storage.from("fotos").upload(path, f.blob, { contentType: "image/jpeg" })); f.path = path; } finally { f.sube = null; } })(); await f.sube; }
    out.push(f.path);
  }
  return out;
}
function verPend(k) {
  const pv = $("#" + k + "-prev"), l = pend[k] || []; if (!pv) return;
  pv.innerHTML = l.map((s) => `<img ${s.url ? `src="${esc(s.url)}"` : `data-path="${esc(s.path)}"`} alt="Foto por adjuntar">`).join("") + (l.length ? `<button type="button" class="ghost" data-a="phq" data-k="${k}">Quitar ${l.length > 1 ? "fotos" : "foto"}</button>` : "");
}
async function fillPhotos() {
  const imgs = [...document.querySelectorAll("img[data-path]")];
  if (CFG.demo) imgs.forEach((i) => { const p = i.dataset.path; if (p.startsWith("demo/")) urls[p] = "fotos/" + p.slice(5); }); // imágenes ficticias incluidas en la demostración
  const falta = [...new Set(imgs.map((i) => i.dataset.path).filter((p) => !urls[p]))];
  if (falta.length) {
    try { const r = await q(sb.storage.from("fotos").createSignedUrls(falta, 3600)); r.forEach((x) => x.signedUrl && (urls[x.path] = x.signedUrl)); } catch (e) {}
  }
  imgs.forEach((i) => { if (urls[i.dataset.path]) i.src = urls[i.dataset.path]; });
}

// ---------- Equipo: fotos y cumpleaños ----------
const ficha = (id) => (S.fichas || {})[id] || {};
// Foto de la persona, o sus iniciales si no puso. Si la función está quitada, nada.
function ava(id, grande) {
  const p = S.users.find((x) => x.id === id); if (!p || !S.fichas || !activa("foto")) return "";
  const f = ficha(id).foto, ini = p.name.trim().split(/\s+/).slice(0, 2).map((x) => x[0]).join("").toUpperCase();
  return `<span class="ava${grande ? (grande === 2 ? " gr xl" : " gr") : ""}" aria-hidden="true">${esc(ini)}${f ? `<img data-path="${esc(f)}"${urls[f] ? ` src="${esc(urls[f])}"` : ""} alt="">` : ""}</span>`;
}
// Recorta al centro, un poco hacia arriba, donde suele estar la cara.
function cuadra(file) {
  return new Promise((res) => {
    const im = new Image(), u = URL.createObjectURL(file);
    im.onload = () => {
      const l = Math.min(im.width, im.height), c = document.createElement("canvas"); c.width = c.height = 320;
      c.getContext("2d").drawImage(im, (im.width - l) / 2, (im.height - l) * 0.35, l, l, 0, 0, 320, 320); URL.revokeObjectURL(u);
      c.toBlob(res, "image/jpeg", 0.8);
    };
    im.onerror = () => { URL.revokeObjectURL(u); res(null); }; im.src = u;
  });
}
const MESES = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];
const cumTxt = (c) => { const [m, d] = c.split("-"); return `${+d} de ${MESES[m - 1]}`; };
// Días que faltan: 0 es hoy. El 29 de febrero se saluda el 28 cuando el año no lo tiene.
function faltan(c) {
  const [m, d] = c.split("-").map(Number), h = new Date(); h.setHours(0, 0, 0, 0);
  const en = (y) => new Date(y, m - 1, Math.min(d, new Date(y, m, 0).getDate())), a = en(h.getFullYear());
  return Math.round(((a >= h ? a : en(h.getFullYear() + 1)) - h) / D);
}
function cumHTML() {
  const u = me(); if (!S.fichas || !activa("cumple") || u.role === "externo") return "";
  const l = S.users.filter((x) => x.activo && ficha(x.id).cumple).map((x) => ({ x, n: faltan(ficha(x.id).cumple) })).sort((a, b) => a.n - b.n);
  const prox = isBoss(u) ? l.filter((o) => o.n > 0 && o.n <= 7) : [];
  return l.filter((o) => !o.n).map(({ x }) => `<div class="card pers">${ava(x.id, 1)}<div><b>${x.id === u.id ? `¡Feliz cumpleaños, ${esc(x.name.split(" ")[0])}!` : `Hoy está de cumpleaños ${esc(x.name)}`}</b><br><small>${x.id === u.id ? "Que tenga un buen día." : ROLES[x.role] + (x.area ? " · " + esc(x.area) : "")}</small></div></div>`).join("")
    + (prox.length ? `<div class="card"><small>Próximos cumpleaños</small>${prox.map(({ x }) => `<p style="margin:6px 0 0"><b>${esc(x.name)}</b> · ${cumTxt(ficha(x.id).cumple)}</p>`).join("")}</div>` : "");
}
function fichaForm(p) {
  const f = ficha(p.id), mia = p.id === cur, [m, d] = (f.cumple || "-").split("-"), op = (v, l, s) => `<option value="${v}"${v === s ? " selected" : ""}>${l}</option>`;
  return `${activa("foto") ? `<label style="margin:0">${f.foto ? "Cambiar foto" : mia ? "Mi foto" : "Foto"}<input type="file" id="fo-${p.id}" accept="image/*" data-fo="${p.id}"></label>${f.foto ? `<button type="button" class="ghost" data-a="foq" data-id="${p.id}" style="margin-top:10px">Quitar foto</button>` : ""}` : ""}
  ${activa("cumple") ? `<form class="cumf" data-id="${p.id}"${activa("foto") ? ' style="margin-top:14px"' : ""}><div class="row"><label>${mia ? "Mi cumpleaños" : "Cumpleaños"}: día<select name="d" id="cd-${p.id}">${op("", "Sin dato", d)}${Array.from({ length: 31 }, (_, i) => op(p2(i + 1), i + 1, d)).join("")}</select></label><label>Mes<select name="m" id="cm-${p.id}">${op("", "Sin dato", m)}${MESES.map((x, i) => op(p2(i + 1), x, m)).join("")}</select></label></div><button>Guardar cumpleaños</button></form>` : ""}`;
}

// Reportes que la jefatura aún no ha abierto en este celular. La primera vez cuenta el último día.
const VK = () => "relevo-rep-" + cur;
const repNuevos = (u) => { if (!isBoss(u)) return 0; let v = 0; try { v = +localStorage.getItem(VK()) || 0; } catch (e) {} return S.reports.filter((r) => r.ts > (v || now() - D) && r.userId !== cur).length; };

// ---------- Tareas y Mi perfil ----------
const esMia = (x, u) => x.to === u.id || (x.to === "conserjeria" && isTurno(u)) || (x.to === "personal" && u.role === "personal");
const misTar = (u) => (S.tareas || []).filter((x) => x.estado === "pendiente" && esMia(x, u)).sort((a, b) => (a.vence || "9").localeCompare(b.vence || "9") || a.ts - b.ts);
// Equipo de quien está a cargo: las personas de su área o, si es externo, de su empresa.
const equipo = (u) => (u.enc ? S.users.filter((x) => x.activo && x.id !== u.id && x.role === u.role && (u.role === "personal" ? u.area && x.area === u.area : u.empresa && x.empresa.toLowerCase() === u.empresa.toLowerCase())) : []);
const areaTxt = (u) => (u.area ? " · " + esc(u.area) : "") + (u.enc ? " · A cargo del equipo" : "");
const cuando = (d) => (d === ymd(now()) ? "hoy" : d === ymd(now() + D) ? "mañana" : "el " + fdate(d));
const atrasada = (x) => x.estado === "pendiente" && x.vence && x.vence < ymd(now());
const tarBadge = (x) => { const [c, l] = x.estado === "hecha" ? ["g", "Realizada"] : x.estado === "no" ? ["r", "No realizada"] : atrasada(x) ? ["r", "Atrasada"] : ["y", "Pendiente"]; return `<span class="badge ${c}">${l}</span>`; };
const propia = (x) => x.from === x.to;
const desde = (t) => (ymd(t) === ymd(now()) ? "a las " + hm(t) : "el " + dt(t));
function tarCard(x) {
  const u = me(), kA = "ka-" + x.id, kD = "kd-" + x.id, hay = (k) => (pend[k] || []).length;
  const de = [propia(x) ? (x.ini ? "" : "Registrada por usted") : "De " + esc(nm(x.from)), x.to !== u.id ? "para " + esc(toLabel(x.to)) : "", x.vence ? "para " + cuando(x.vence) : "", x.ini ? `Inicio ${desde(x.ini)}${x.iniBy && x.iniBy !== u.id ? ", " + esc(nm(x.iniBy)) : ""}` : ""].filter(Boolean).join(" · ");
  return `<div class="card"><b>${esc(x.que)}</b>${atrasada(x) ? " " + tarBadge(x) : x.ini ? ' <span class="badge">En curso</span>' : ""}<br><small>${propia(x) ? "" : ava(x.from)}${de}</small>
  <details class="pwd fot"${x.pide || x.ini || hay(kA) || hay(kD) ? " open" : ""}><summary>${x.pide ? "<b>Requiere una foto del resultado</b>" : x.ini ? "Fotos" : "Agregar fotos"}</summary><div style="margin-top:8px">${x.antes.length ? `<div class="phf"><b>Antes</b><div style="display:flex;flex-wrap:wrap;align-items:center;gap:12px">${thumbs(x.antes, "Foto de antes")}<button type="button" class="ghost" style="flex:none;white-space:nowrap" data-a="antq" data-id="${x.id}">Quitar ${x.antes.length > 1 ? "fotos" : "foto"}</button></div></div>${photoField(kD, "Después")}` : antesDespues(kA, kD)}</div></details>
  <div class="btns" style="margin-top:12px"><button type="button" class="ok" data-a="tok" data-id="${x.id}">Marcar realizada</button></div>
  <details class="pwd"><summary>No se pudo realizar</summary><form class="tnof ret" data-id="${x.id}"><input name="nota" id="tn-${x.id}" placeholder="¿Por qué?" required autocomplete="off"><button>Enviar</button></form>${propia(x) ? `<button type="button" class="ghost" data-a="tdel" data-id="${x.id}" style="margin-top:10px">Quitar: se registró por error</button>` : ""}</details></div>`;
}
function tarTabla(l) {
  const u = me(), boss = isBoss(u), bt = (a, t, x) => `<button type="button" class="ghost" data-a="${a}" data-id="${x.id}">${t}</button>`;
  return `<table class="stack"><thead><tr><th>Tarea</th><th>Para</th><th>Estado</th></tr></thead><tbody>${l.map((x) => { const p = x.estado === "pendiente"; return `<tr><td><b>${esc(x.que)}</b>${x.vence ? `<br><small>Para ${cuando(x.vence)}</small>` : ""}${p && x.pide ? "<br><small>Requiere una foto</small>" : ""}${p ? (x.antes.length ? thumbs(x.antes, "Foto de antes") : "") : comparaFotos(x)}</td><td>${esc(toLabel(x.to))}</td><td>${p && x.ini && !atrasada(x) ? `<span class="badge">En curso</span><br><small>Inicio ${desde(x.ini)}</small>` : tarBadge(x)}${p ? "" : `<br><small>${esc(x.by)} · ${horario(x.ini, x.byTs)}${x.nota ? "<br>" + esc(x.nota) : ""}</small>`}
  <div class="bts">${p ? (boss || x.from === u.id ? bt("tdel", "Borrar", x) : "") : x.byId === u.id ? bt("tre", "Deshacer", x) : boss ? bt("tre", "Reasignar", x) : ""}${bt("this", "Historial", x)}</div></td></tr>`; }).join("")}</tbody></table>`;
}
// "31 dic 09:10 a 11:40" si se sabe cuándo empezó; si no, solo la hora de término.
const horario = (a, b) => (a && b ? `${dt(a)} a ${ymd(a) === ymd(b) ? hm(b) : dt(b)}` : b ? dt(b) : a ? "Inicio " + dt(a) : "");

// Tareas frecuentes: las mismas palabras, de las últimas semanas. Ahorra escribirlas de nuevo.
function frecuentes(ids) {
  const m = {};
  (S.tareas || []).filter((x) => !ids || ids.includes(x.to) || ids.includes(x.byId)).forEach((x) => { const k = x.que.trim().toLowerCase().replace(/[.\s]+$/, ""), o = (m[k] = m[k] || { n: 0, ts: 0 }); o.n++; if (x.ts > o.ts) Object.assign(o, { ts: x.ts, que: x.que, to: x.to, pide: x.pide }); });
  return Object.values(m).sort((a, b) => b.n - a.n || b.ts - a.ts).slice(0, 15);
}
const frecSel = (id, l) => (l.length ? `<label>Usar una tarea anterior (opcional)<select id="${id}" data-frec="${id}"><option value="">Escribir una nueva</option>${l.map((o) => `<option data-to="${esc(o.to)}" data-pide="${o.pide ? 1 : ""}" value="${esc(o.que)}">${esc(o.que)}${o.n > 1 ? ` (${o.n} veces)` : ""}</option>`).join("")}</select></label>` : "");
function usaFrec(t) {
  const o = t.selectedOptions[0], job = t.id === "j-frec", c = $(job ? "#j-que" : "#ta-que"); c.value = t.value;
  if (job || !t.value) return;
  const p = $("#ta-para"), f = $("#ta-foto"); if (p && [...p.options].some((x) => x.value === o.dataset.to)) p.value = o.dataset.to; if (f) f.checked = !!o.dataset.pide;
}

// Historial: lo escribe la base de datos y no se puede modificar.
async function verHist(id) {
  let c = sb.from("tareas_hist").select("*"); c = id ? c.eq("tarea", id) : c.limit(120);
  const l = await q(c.order("ts", { ascending: !!id }).order("id", { ascending: !!id })), x = l[l.length - 1];
  const TXT = { asignada: (h) => (h.por === h.para ? `Registrada por ${nm(h.por)}` : `Asignada por ${nm(h.por)} a ${toLabel(h.para)}`), iniciada: (h) => `Iniciada por ${nm(h.por)}`, realizada: (h) => `Realizada por ${nm(h.por)}`, "no realizada": (h) => `No realizada, según ${nm(h.por)}`, reabierta: (h) => `Vuelta a pendiente por ${nm(h.por)}`, borrada: (h) => `Borrada por ${nm(h.por)}` };
  hoja(id ? "Historial de la tarea" : "Historial de tareas", `${id && x ? `<p><b>${esc(x.que)}</b></p>` : ""}<ol class="hist">${l.map((h) => `<li><small>${dt(ms(h.ts))}</small><br>${id ? "" : `<b>${esc(h.que)}</b><br>`}${esc(TXT[h.evento](h))}${h.nota ? `<br>Motivo: ${esc(h.nota)}` : ""}${h.evento === "realizada" || h.evento === "no realizada" ? comparaFotos({ antes: h.fotos_antes, photos: h.fotos }) : h.evento === "iniciada" ? thumbs(h.fotos_antes, "Foto de antes") : ""}</li>`).join("") || "<li>Sin registros.</li>"}</ol><p class="mut">Cada paso queda registrado con su hora y no se puede modificar.</p>`);
  fillPhotos();
}
function hoja(t, h) {
  const d = document.createElement("dialog"); d.className = "hoja"; d.setAttribute("aria-label", t);
  d.innerHTML = `<h3>${t}</h3>${h}<button type="button" class="pk" data-cierra style="width:100%">Cerrar</button>`;
  document.body.append(d); d.addEventListener("click", (e) => { if (e.target === d || e.target.closest("[data-cierra]")) d.close(); }); d.addEventListener("close", () => d.remove()); d.showModal();
}

// ---------- Trabajos del día y reporte final ----------
// Al enviar el reporte final se incluyen los trabajos respondidos hoy que no se han informado, y los que siguen en curso o vencen hoy.
const MOTIVOS = ["No correspondía hoy", "Faltó tiempo", "Faltaron materiales", "Por el clima", "Otro motivo, en Observaciones"];
const delDia = (t) => t && (ymd(t) === ymd(now()) || now() - t < 12 * H);
function delReporte(u) {
  const hoy = ymd(now()), g = [u.id, ...equipo(u).map((x) => x.id)], ya = (x) => S.reports.some((r) => r.jobs.some((j) => j.id === x.id && j.est !== "pendiente" && j.fin === x.byTs));
  const t = (activa("tar") && S.tareas) || [];
  return [...t.filter((x) => x.estado !== "pendiente" && g.includes(x.byId) && delDia(x.byTs) && !ya(x)).sort((a, b) => a.byTs - b.byTs),
    ...t.filter((x) => x.estado === "pendiente" && (g.includes(x.to) || g.includes(x.iniBy)) && (x.ini || (x.vence && x.vence <= hoy)))];
}
const deTarea = (x) => { const quien = x.estado === "pendiente" ? x.iniBy || x.to : x.byId; return { id: x.id, que: x.que, est: x.estado, ...(x.nota ? { nota: x.nota } : {}), ...(x.ini ? { ini: iso(x.ini) } : {}), ...(x.byTs ? { fin: iso(x.byTs) } : {}), ...(quien !== cur ? { por: quien } : {}), antes: x.antes, fotos: x.photos }; };
const jobHTML = (j) => `<div class="job"><b>${j.est === "hecha" ? "✔" : j.est === "no" ? "✗" : "○"} ${esc(j.que)}</b>${j.est === "pendiente" ? ' <span class="badge y">Pendiente</span>' : j.est === "no" ? ' <span class="badge r">No realizado</span>' : ""}<br><small>${[j.por ? esc(nm(j.por)) : "", horario(j.ini, j.fin)].filter(Boolean).join(" · ")}</small>${j.nota ? `<p><b>Motivo:</b> ${esc(j.nota)}</p>` : ""}${comparaFotos(j)}</div>`;
const jobTxt = (j) => `${j.que.replace(/[.\s]+$/, "")} (${j.est === "hecha" ? "realizado" : j.est === "no" ? "no realizado" + (j.nota ? ": " + j.nota.replace(/[.\s]+$/, "") : "") : "pendiente"}${j.ini && j.fin ? `, ${hm(j.ini)} a ${hm(j.fin)}` : j.fin ? `, ${hm(j.fin)}` : ""}${j.por ? ", " + nm(j.por) : ""})`;
function jornada(u) {
  if (!S.tareas || !activa("tar")) return "";
  const pen = misTar(u).sort((a, b) => (b.ini ? 1 : 0) - (a.ini ? 1 : 0)), ya = delReporte(u).filter((x) => x.estado !== "pendiente"), g = equipo(u);
  return `<h2>Trabajos de hoy${u.area ? " · " + esc(u.area) : u.empresa ? " · " + esc(u.empresa) : ""}</h2>
  <details class="card fila"${pen.length || ya.length ? "" : " open"}><summary><span><b>Iniciar un trabajo</b><small>Con una foto de cómo está el lugar</small></span></summary><form id="f-job">
  ${frecSel("j-frec", frecuentes([u.id, ...g.map((x) => x.id)]))}
  <label>Trabajo<input id="j-que" name="que" required maxlength="400" placeholder="Ej.: desmalezar la entrada" autocomplete="off"></label>
  ${photoField("j-antes", "Antes (opcional)")}<p class="mut" style="margin:-4px 0 14px">Fotografíe el lugar de trabajo, sin personas. Al terminar se agrega la foto de Después.</p>
  <button class="pk" style="width:100%">Iniciar trabajo</button></form></details>
  ${pen.map(tarCard).join("")}
  ${ya.length ? `<div class="card"><b>Listos para el reporte final (${ya.length})</b>${ya.map((x) => jobHTML(mJob(deTarea(x)))).join("")}</div>` : ""}`;
}
const incluye = (l) => { const h = l.filter((x) => x.estado !== "pendiente").length, p = l.length - h; return l.length ? `<p class="warn g">Se ${l.length > 1 ? "incluyen" : "incluye"} automáticamente: ${[h ? pl(h, "trabajo terminado", "trabajos terminados") : "", p ? pl(p, "pendiente", "pendientes") : ""].filter(Boolean).join(" y ")}.</p>` : ""; };
const fotosRep = (a, d) => `<details class="pwd fot"${(pend[a] || []).length || (pend[d] || []).length ? " open" : ""}><summary>Agregar fotos generales</summary><div style="margin-top:8px">${antesDespues(a, d)}</div></details>`;
// Muestra el motivo solo en lo que no se marcó, y recién al enviar o si ya se había elegido uno.
function motivos(todos) {
  let falta = null;
  document.querySelectorAll("#f-rep .mot").forEach((m) => { const c = $("#rt-" + m.dataset.i); m.hidden = c.checked || !(todos || m.value); m.disabled = c.checked; if (!c.checked && !m.value && !falta) falta = m; });
  return falta;
}

// Cuánto tiempo lleva desde una fecha: "2 años y 9 meses".
function tiempoTxt(s) {
  const a = new Date(dateMs(s)), h = new Date(); let m = (h.getFullYear() - a.getFullYear()) * 12 + h.getMonth() - a.getMonth(); if (h.getDate() < a.getDate()) m--;
  if (m < 1) return "Menos de un mes";
  const y = Math.floor(m / 12), r = m % 12; return [y ? pl(y, "año", "años") : "", r ? pl(r, "mes", "meses") : ""].filter(Boolean).join(" y ");
}
const fLarga = (s) => new Date(dateMs(s)).toLocaleDateString("es-CL", { day: "numeric", month: "long", year: "numeric" });

// ---------- Instalación ----------
const esIOS = /iphone|ipad|ipod/i.test(navigator.userAgent);
const instalada = () => matchMedia("(display-mode: standalone)").matches || navigator.standalone;
function instHTML() {
  if (instalada()) return "";
  if (instalar) return `<div class="card" id="inst"><p><b>Instale Relevo en su celular</b> para abrirlo desde la pantalla principal.</p><button type="button" class="pk" data-a="install" style="width:100%">Instalar aplicación</button></div>`;
  if (esIOS) return `<div class="card" id="inst"><p><b>Para instalarla en iPhone:</b> abra esta página en Safari, toque el botón Compartir (el cuadrado con la flecha hacia arriba) y elija <b>"Agregar a inicio"</b>.</p></div>`;
  return `<div class="card" id="inst"><p><b>Para instalarla en Android:</b> abra esta página en Chrome, toque los tres puntos de arriba y elija <b>"Instalar app"</b> o <b>"Agregar a la pantalla principal"</b>.</p></div>`;
}

// ---------- Tarjetas reutilizables ----------
function avisoCard(a) {
  const u = me(), rc = recipients(a), isTo = rc.some((x) => x.id === u.id), read = a.reads[u.id], nr = rc.filter((x) => a.reads[x.id]).length;
  return `<div class="card ${a.important ? "al r" : ""}">${a.important ? '<span class="badge r">Importante</span> ' : ""}<small>${ava(a.from)}De ${esc(a.fromName)} para ${esc(toLabel(a.to))} · ${dt(a.ts)}</small>
  <h3 style="margin:8px 0 0">${esc(a.title)}</h3><p class="msg">${esc(a.body)}</p>
  ${(a.from === u.id || isBoss(u)) && rc.length ? `<small>Leído por ${nr} de ${rc.length}: ${rc.map((x) => (a.reads[x.id] ? "✔ " : "○ ") + esc(x.name)).join(" · ")}</small>` : ""}
  ${isTo && !read ? `<button type="button" class="pk" style="width:100%;margin-top:10px" data-a="aread" data-id="${a.id}">Confirmar lectura</button>` : ""}
  ${isTo && read ? `<small>✔ Leído por usted el ${dt(read)}</small>` : ""}
  ${a.ref === "turno" ? `<button type="button" class="ghost" style="width:100%;margin-top:8px" data-a="acopy" data-id="${a.id}">Copiar reporte</button><textarea id="ac-${a.id}" hidden readonly></textarea>` : ""}
  ${a.ref.startsWith("ronda:") && activa("est") ? `<button type="button" class="ghost" style="width:100%;margin-top:8px" data-a="vref" data-id="${esc(a.ref.slice(6))}">Ver reporte completo</button>` : ""}</div>`;
}
function permCard(p, act) {
  const [c, l] = ST[p.estado], ant = Math.floor((dateMs(p.desde) - p.ts) / D) + 1;
  return `<div class="card"><span class="badge ${c}">${l}</span> <b>${esc(p.tipo)}</b>
  <p style="margin:6px 0">${ava(p.userId)}<b>${esc(p.name)}</b> · ${fdate(p.desde)}${p.hasta && p.hasta !== p.desde ? " al " + fdate(p.hasta) : ""}${p.hora ? " · " + esc(p.hora) : ""}</p>
  <p class="msg">${esc(p.motivo)}</p>
  <small>Solicitado el ${dt(p.ts)} · ${ant < 2 ? '<b style="color:var(--pkt)">Con poca anticipación</b>' : ant + " días de anticipación"}</small>
  ${p.estado !== "pendiente" ? `<p style="margin:8px 0 0"><small>${l} por ${esc(p.respBy)} el ${dt(p.respTs)}${p.resp ? " · Comentario: " + esc(p.resp) : ""}</small></p>` : ""}
  ${act ? `<label style="margin-top:12px">Comentario para ${esc(p.name.split(" ")[0])} (opcional)<input id="pc-${p.id}"></label><div class="btns"><button type="button" class="ok" data-a="papr" data-id="${p.id}">Aprobar</button><button type="button" class="ghost" data-a="prech" data-id="${p.id}">Rechazar</button></div>` : ""}</div>`;
}
const repCuerpo = (r) => `${r.lugar ? `<p><b>Dónde:</b> ${esc(r.lugar)}</p>` : ""}${r.jobs.map(jobHTML).join("")}${r.tasks.length ? `<div class="chk">${r.tasks.map(([t, d, m]) => `<label>${d ? "✔" : "✗"} <span>${esc(t)}${m ? `<br><small>${esc(m)}</small>` : ""}</span></label>`).join("")}</div>` : ""}
  ${r.extra ? `<p><b>${r.empresa || r.lugar ? "Trabajo realizado" : "Otras"}:</b> ${esc(r.extra)}</p>` : ""}${r.obs ? `<p><b>${r.empresa || r.lugar ? "Queda pendiente" : "Obs."}:</b> ${esc(r.obs)}</p>` : ""}${comparaFotos(r)}`;
const repCard = (r) => `<div class="card"><b>${esc(r.name)}</b> · ${r.empresa || r.lugar ? `${esc(r.empresa || "Personal externo")} <span class="tag">Trabajo externo</span>` : esc(r.area)} <small>${dt(r.ts)}</small>${repCuerpo(r)}</div>`;

// Reporte en una línea: se abre al tocarlo.
function repFila(r) {
  const ext = r.empresa || r.lugar, nj = r.jobs.length, ok = r.tasks.filter((x) => x[1]).length + r.jobs.filter((j) => j.est === "hecha").length, n = r.tasks.length + nj;
  const extra = [nj ? pl(nj, "trabajo", "trabajos") : "", r.obs ? (ext ? "queda pendiente" : "con observación") : "", nFotos(r) ? pl(nFotos(r), "foto", "fotos") : ""].filter(Boolean).join(" · ");
  return `<details class="card fila"><summary>${ava(r.userId)}<span><b>${esc(r.name)}</b><small>${esc(ext ? r.empresa || "Personal externo" : r.area)} · ${hm(r.ts)}${extra ? " · " + extra : ""}</small></span>${ext ? '<span class="badge">Externo</span>' : n ? `<span class="badge ${ok < n ? "y" : "g"}">${ok} de ${n}</span>` : ""}</summary>
  ${repCuerpo(r)}</details>`;
}
const tile = (k, l, d, n, at) => `<button type="button" class="${n ? "hot" : ""}" ${at || `data-a="tab" data-t="${k}"`}><span>${ico(k)}${n ? `<span class="cnt">${n}</span>` : ""}</span><b>${EN_INICIO[k] || l}</b><small>${d}</small></button>`;
const letraBtn = () => `<button type="button" class="ghost" data-a="big" style="width:100%;margin:12px 0">${big ? "Letra normal" : "Letra grande"}</button>`;

// ---------- Pantallas ----------

// ---------- Ronda de estacionamientos ----------
const segEst = () => `<div class="seg">${[["llegadas", "Llegadas"], ["ronda", ronda ? "Registro en curso" : "Registro de estacionamiento"], ["rondas", "Reportes"]].map(([k, l]) => `<button type="button" data-a="estv" data-v="${k}" aria-current="${estVista === k}">${l}</button>`).join("")}</div>`;
function clasif(s, p) {
  const r = S.rules, reg = S.parking.find((v) => !v.out && v.plate === p), out = [];
  if (S.residentPlates.includes(p)) out.push(["r", "Patente de residente"]);
  if (!reg) out.push(["y", "Sin registro de llegada"]);
  else if (reg.spot !== s) out.push(["y", `Registrada en ${reg.spot}`]);
  if (reg && (now() - reg.in) / H >= r.visitHours) out.push(["r", `Lleva ${fmtH((now() - reg.in) / H)}`]);
  const k = (S.rondas || []).filter((x) => x.ts >= now() - r.plateDays * D && x.found.some((i) => i.p === p)).length + 1;
  if (k >= r.plateRepeat) out.push(["y", `Visto en ${k} registros en ${r.plateDays} días`]);
  if (!out.length) out.push(["g", "Coincide con el registro"]);
  return out;
}
const badges = (e) => e.map((x) => `<span class="badge ${x[0]}">${esc(x[1])}</span>`).join(" ");
function vRonda() {
  if (!ronda) return `<div class="card"><h2 style="margin-top:0">Registro de estacionamientos de visita</h2><p>Recorra los estacionamientos de visita e ingrese el número del lugar y la patente de cada vehículo. Al terminar, Relevo compara los datos con las llegadas registradas, genera el reporte y lo envía a la jefatura.</p><button type="button" class="pk" data-a="rini" style="width:100%">Empezar registro</button></div>`;
  const open = S.parking.filter((v) => !v.out).sort((a, b) => spotNum(a.spot) - spotNum(b.spot)), vistos = new Set(ronda.items.map((i) => i.p));
  const pend = open.filter((v) => !vistos.has(v.plate) && !ronda.no.includes(v.id));
  return `<div class="card ronda"><b>Registro en curso</b> <small>· empezó ${hm(ronda.start)} · ${pl(ronda.items.length, "vehículo registrado", "vehículos registrados")}</small>
  <form id="f-ritem" style="margin-top:10px"><div class="row"><label>N.º de estacionamiento<input id="rd-spot" name="spot" inputmode="numeric" required autocomplete="off" placeholder="Por ejemplo: 12"><span id="rd-hint" class="spotmsg"></span></label>
  <label>Patente<input id="rd-pat" name="plate" required autocapitalize="characters" maxlength="8" placeholder="ABCD12"></label></div>
  <button class="pk" style="width:100%">Registrar vehículo</button></form></div>
  ${pend.length ? `<h2>Con llegada registrada, por revisar (${pend.length})</h2><p class="mut" style="margin-top:-4px">Confirme si permanecen en su lugar.</p>${pend.map((v) => `<div class="card item"><div><span class="plate">${esc(v.plate)}</span> <span class="badge">${esc(v.spot)}</span><br><small>Depto. ${esc(v.depto)} · llegó ${dt(v.in)}</small></div><div class="btns" style="flex:1 1 230px"><button type="button" class="ok" data-a="resta" data-id="${v.id}">Presente</button><button type="button" class="ghost" data-a="rnoesta" data-id="${v.id}">Ausente</button></div></div>`).join("")}` : ""}
  <h2>Vehículos en este registro (${ronda.items.length})</h2>
  ${[...ronda.items].sort((a, b) => spotNum(a.s) - spotNum(b.s)).map((i) => `<div class="card item"><div><b class="sv">${esc(i.s)}</b> <span class="plate">${esc(i.p)}</span><br>${badges(clasif(i.s, i.p))}</div><button type="button" class="ghost" data-a="rdel" data-k="${esc(i.s + "|" + i.p)}">Quitar</button></div>`).join("") || '<p class="mut">Aún no hay vehículos en este registro.</p>'}
  <label>Observaciones<textarea id="rd-obs" placeholder="Observaciones relevantes">${esc(ronda.obs || "")}</textarea></label>
  <div class="btns"><button type="button" class="pk" data-a="rfin">Terminar y enviar reporte a la jefatura</button><button type="button" class="ghost" data-a="rcancel">Cancelar registro</button></div>`;
}
function rondaFila(r) {
  const pr = r.found.filter((i) => !i.e.some((x) => x[0] === "g")).length;
  return `<button type="button" class="card rfila" data-a="rver" data-id="${r.id}"><b>${dt(r.ts)}</b> · ${esc(r.by)}<br><small>${pl(r.found.length, "vehículo", "vehículos")} · ${pr ? `<b style="color:var(--pkt)">${pr} con observaciones</b>` : "sin observaciones"} · ${pl(r.missing.length, "registrado no encontrado", "registrados no encontrados")}</small></button>`;
}
// ---------- Flujo de estacionamientos (jefatura) ----------
const diaLargo = (s) => new Date(dateMs(s)).toLocaleDateString("es-CL", { weekday: "long", day: "numeric", month: "long" });
function flujo(n) {
  const hoy = ymd(now()), dias = Array.from({ length: n }, (_, i) => { const d = new Date(dateMs(hoy)); d.setDate(d.getDate() - (n - 1 - i)); return { d: ymd(+d), n: 0 }; });
  const ix = Object.fromEntries(dias.map((x) => [x.d, x])), horas = Array.from({ length: 8 }, (_, i) => ({ h: i * 3, n: 0 }));
  const l = S.parking.filter((v) => ix[ymd(v.in)]); let est = 0, con = 0;
  l.forEach((v) => { ix[ymd(v.in)].n++; horas[Math.floor(new Date(v.in).getHours() / 3)].n++; if (v.out) { est += v.out - v.in; con++; } });
  let c = 0, max = 0; const ini = dateMs(dias[0].d); // cuenta también los vehículos que ya estaban adentro; las salidas van antes que las llegadas de la misma hora
  S.parking.filter((v) => !v.out || v.out > ini).flatMap((v) => [[Math.max(v.in, ini), 1], [v.out || Infinity, -1]]).sort((a, b) => a[0] - b[0] || a[1] - b[1]).forEach((e) => { c += e[1]; if (c > max) max = c; });
  const antes = dias.slice(0, -1), prom = antes.reduce((s, x) => s + x.n, 0) / antes.length;
  return { hoy, dias, horas, total: l.length, max, prom, est: con ? est / con / H : null };
}
// Barras: se tocan (o se pasa el mouse) para leer el detalle. "todos" escribe el número sobre cada barra.
function barras(id, filas, todos) {
  const top = Math.max(1, ...filas.map((f) => f.n)), paso = [1, 2, 5, 10, 20, 50, 100, 200, 500].find((p) => top / p <= 3) || 1000, tope = todos ? top : Math.ceil(top / paso) * paso, alto = filas.findIndex((f) => f.n === top);
  const eje = todos ? "" : Array.from({ length: Math.round(tope / paso) + 1 }, (_, i) => `<i style="bottom:${(i * paso / tope) * 100}%"><span>${i * paso}</span></i>`).join("");
  return `<p class="gdet" id="${id}-det" aria-live="polite">Toque una barra para ver el detalle.</p>
  <div class="graf${todos ? "" : " eje"}"><div class="gplot">${eje}<div class="gcols">${filas.map((f, i) => `<button type="button" data-a="gb" data-g="${id}" data-det="${esc(f.det)}" aria-label="${esc(f.det)}" class="${f.cls || ""}"><span style="height:${(f.n / tope) * 100}%">${f.n && (todos || i === alto) ? `<b>${f.n}</b>` : ""}</span></button>`).join("")}</div></div>
  <div class="gx" aria-hidden="true">${filas.map((f) => `<span>${f.x}</span>`).join("")}</div></div>`;
}
function vFlujo() {
  const mes = Math.min(30, Math.max(S.rules.plateDays || 30, 7)), n = Math.min(flDias, mes), F = flujo(n), sem = n <= 7;
  const cab = `<h2>Flujo de estacionamientos</h2>${mes > 7 ? `<div class="seg" style="margin-top:0">${[[7, "Últimos 7 días"], [mes, `Últimos ${mes} días`]].map(([k, l]) => `<button type="button" data-a="fl" data-v="${k}" aria-current="${k === n}">${l}</button>`).join("")}</div>` : ""}`;
  if (!F.total) return cab + '<p class="mut">No hay vehículos de visita registrados en este período.</p>';
  const md = F.dias.reduce((a, b) => (b.n > a.n ? b : a)), mh = F.horas.reduce((a, b) => (b.n > a.n ? b : a)), unico = (l, m) => l.filter((x) => x.n === m.n).length === 1, hh = (h) => p2(h) + ":00";
  const dias = F.dias.map((x, i) => { const f = new Date(dateMs(x.d)), hoy = x.d === F.hoy; return { n: x.n, det: `${hoy ? "Hoy, hasta ahora" : diaLargo(x.d)}: ${pl(x.n, "vehículo", "vehículos")}`, cls: hoy ? "hoy" : "", x: sem ? (hoy ? "Hoy" : f.toLocaleDateString("es-CL", { weekday: "short" }).replace(".", "")) + `<small>${f.getDate()}</small>` : (n - 1 - i) % 7 === 0 ? (hoy ? "Hoy" : f.getDate() + "/" + (f.getMonth() + 1)) : "" }; });
  const horas = F.horas.map((x) => ({ n: x.n, det: `De ${hh(x.h)} a ${hh(x.h + 3)}: ${pl(x.n, "vehículo", "vehículos")}`, x: x.h + " h" }));
  return `${cab}<div class="big chico flu"><div><b>${F.total}</b>Vehículos en total</div><div><b>${F.prom.toLocaleString("es-CL", { maximumFractionDigits: 1 })}</b>Promedio por día</div><div><b>${F.max}<small> de ${S.spots.length}</small></b>Máximo a la vez</div><div><b>${F.est === null ? "—" : fmtH(F.est)}</b>Permanencia promedio</div></div>
  <div class="card"><h3>${unico(F.dias, md) ? (md.d === F.hoy ? "Hoy es el día con más vehículos" : "El día con más vehículos fue el " + diaLargo(md.d).replace(",", "")) : "Vehículos por día"}</h3>${barras("gd", dias, sem)}</div>
  <div class="card"><h3>${unico(F.horas, mh) ? `Llegan más vehículos entre las ${hh(mh.h)} y las ${hh(mh.h + 3)}` : "Vehículos según la hora de llegada"}</h3>${barras("gh", horas, true)}</div>
  <details class="card fila"><summary><span><b>Ver detalle por día</b></span></summary><table><thead><tr><th>Día</th><th>Vehículos</th></tr></thead><tbody>${[...F.dias].reverse().map((x) => `<tr><td>${x.d === F.hoy ? "Hoy" : diaLargo(x.d)}</td><td>${x.n}</td></tr>`).join("")}</tbody></table></details>
  <p class="mut">Se calcula con las llegadas y salidas que registran los guardias. El promedio no cuenta el día de hoy, porque aún no termina.</p>`;
}
function vRondas() {
  const l = [...(S.rondas || [])].sort((a, b) => b.ts - a.ts);
  const r = rondaVer === "ultima" ? l.find((x) => x.userId === cur) || l[0] : l.find((x) => x.id === rondaVer);
  if (!r) return `<h2>Reportes de registros de estacionamientos</h2>${l.map(rondaFila).join("") || '<p class="mut">Todavía no hay registros de estacionamiento.</p>'}`;
  const ok = r.found.filter((i) => i.e.some((x) => x[0] === "g")).length, sinreg = r.found.filter((i) => i.e.some((x) => x[1] === "Sin registro de llegada")).length;
  const abiertos = r.missing.filter((m) => S.parking.some((v) => v.id === m.id && !v.out));
  return `<button type="button" class="ghost" data-a="rver" data-id="" style="margin-top:8px">← Todos los registros</button>
  <h2>Registro de estacionamientos de visita · ${dt(r.ts)}</h2><p class="mut" style="margin-top:-4px">Realizada por ${esc(r.by)}</p>
  <div class="big"><div><b>${r.found.length}</b>Vehículos encontrados</div><div><b style="color:var(--gr)">${ok}</b>Coinciden</div><div class="hot"><b>${r.found.length - ok}</b>Con observaciones</div><div class="hot"><b>${sinreg}</b>Sin registro de llegada</div><div><b>${r.missing.length}</b>Registrados no encontrados</div></div>
  <h2>Vehículos encontrados</h2><table class="stack"><thead><tr><th>Lugar</th><th>Patente</th><th>Estado</th></tr></thead><tbody>${[...r.found].sort((a, b) => spotNum(a.s) - spotNum(b.s)).map((i) => `<tr><td><b>${esc(i.s)}</b></td><td><b>${esc(i.p)}</b></td><td>${badges(i.e)}</td></tr>`).join("")}</tbody></table>
  ${r.missing.length ? `<h2>Con llegada registrada, no encontrados</h2><p class="mut" style="margin-top:-4px">Es posible que hayan salido sin registro de salida.</p>${r.missing.map((m) => `<div class="card item"><div><span class="plate">${esc(m.p)}</span> <span class="badge">${esc(m.s)}</span><br><small>Depto. ${esc(m.d || "")}</small></div>${abiertos.includes(m) ? `<button type="button" class="ghost" data-a="vout" data-id="${m.id}">Marcar salida</button>` : "<small>Salida ya marcada</small>"}</div>`).join("")}${abiertos.length > 1 ? `<button type="button" class="pk" data-a="routall" data-id="${r.id}">Marcar salida a los ${abiertos.length}</button>` : ""}` : ""}
  ${r.obs ? `<h2>Observaciones</h2><p class="msg">${esc(r.obs)}</p>` : ""}
  <div class="btns" style="margin-top:16px"><button type="button" data-a="rcopy" data-id="${r.id}">Copiar reporte</button></div><textarea id="rd-copy" hidden readonly></textarea>`;
}
function rondaTexto(r) {
  const L = [`REGISTRO DE ESTACIONAMIENTOS DE VISITA · ${CFG.condominio || ""}`, `${dt(r.ts)} · ${r.by}`, "", `Vehículos encontrados: ${r.found.length}`];
  [...r.found].sort((a, b) => spotNum(a.s) - spotNum(b.s)).forEach((i) => L.push(`- ${i.s}: ${i.p} (${i.e.map((x) => x[1]).join(", ")})`));
  if (r.missing.length) { L.push("", `Registrados no encontrados: ${r.missing.length}`); r.missing.forEach((m) => L.push(`- ${m.p} (registrado en ${m.s}, depto. ${m.d || ""})`)); }
  if (r.obs) L.push("", "Observaciones: " + r.obs);
  return L.join("\n");
}
function rondaHint() {
  const i = $("#rd-spot"), m = $("#rd-hint"); if (!i || !m) return;
  const sp = normSpot(i.value); if (!i.value.trim()) { m.innerHTML = ""; return; }
  if (!S.spots.includes(sp)) { m.className = "spotmsg r"; m.textContent = `${sp} no existe`; return; }
  const v = S.parking.find((x) => !x.out && x.spot === sp), ya = ronda && ronda.items.find((x) => x.s === sp);
  m.className = "spotmsg";
  m.innerHTML = ya ? `Ya registró ${esc(ya.p)} en ${esc(sp)}` : v ? `Registrado en ${esc(sp)}: <b>${esc(v.plate)}</b> <button type="button" class="ok mini" data-a="rhere" data-s="${esc(sp)}" data-p="${esc(v.plate)}">Confirmar presencia</button>` : `Sin registro de llegada en ${esc(sp)}`;
}
function rondaAgrega(sp, pl) {
  ronda.items = ronda.items.filter((x) => x.s !== sp && x.p !== pl);
  ronda.items.push({ s: sp, p: pl }); ronda.no = ronda.no.filter((id) => !S.parking.some((v) => v.id === id && v.plate === pl));
  guardaRonda(); render(); setTimeout(() => { const f = $("#rd-spot"); if (f) f.focus(); }, 50);
}

// ---------- Llaves, encargos y revisión del cambio de turno ----------
// Una llave con nombre se marca una por una. Sin nombre, la fila guarda solo el total de esa torre o espacio.
const FRIO = "Refrigerador", LUGENC = ["Conserjería", "Bodega", FRIO];
const llav = (id) => (S.llaves || []).find((k) => k.id === id);
const llaves = () => (S.llaves || []).filter((k) => k.on);
const llAb = (ext = false) => (S.llmov || []).filter((m) => !m.end && m.ext === ext && (llav(m.key) || {}).on).sort((a, b) => b.ts - a.ts);
const llHay = (k) => k.cant - S.llmov.filter((m) => m.key === k.id && !m.end).reduce((n, m) => n + m.cant, 0);
const llDep = (d) => (/^\d+\s?[a-zA-Z]?$/.test(d) ? "depto. " + d : d);
const llMovNom = (m) => { const k = llav(m.key); return `${k.n || (m.cual ? (m.cant > 1 ? m.cant + " llaves: " : "") + m.cual : pl(m.cant, "llave", "llaves"))} (${k.g})`; };
const llGrupos = (l) => Object.entries(l.reduce((o, k) => ((o[k.g] = o[k.g] || []).push(k), o), {}));
const encPen = () => (S.encargos || []).filter((x) => !x.out).sort((a, b) => a.in - b.in);
const encNom = (x) => `${x.que}${x.dep ? " (" + llDep(x.dep) + ")" : ""}`;
const revUlt = () => S.revs[S.revs.length - 1];
const revItem = (i) => (i.t === "e" ? i.n : i.n ? `${i.n} (${i.g})` : `${pl(Math.abs(i.e - i.h), "llave", "llaves")} de ${i.g}`);
const revMal = (r) => r.det.filter((i) => i.h < i.e && activa(i.t === "e" ? "enc" : "llav"));
// Lo que faltó en la última revisión y sigue sin explicación: se retira al registrar el extravío, el préstamo, la entrega o una revisión completa.
function revFaltan() {
  const r = revUlt(); if (!r) return [];
  return revMal(r).filter((i) => {
    if (i.t === "e") return encPen().some((x) => x.id === i.id);
    const k = llav(i.id); if (!k || !k.on) return false;
    return i.n ? llHay(k) > 0 && !S.llmov.some((m) => m.key === k.id && Math.max(m.ts, m.end || 0) > r.ts) : i.e - i.h > S.llmov.filter((m) => m.key === k.id && m.ext && m.ts > r.ts).reduce((n, m) => n + m.cant, 0);
  }).map(revItem);
}
// Resumen de una revisión en palabras: "Llaves: completas (47). Encargos: falta bolsa (depto. 611)".
function revTxt(r) {
  return [["l", "Llaves", "llav"], ["e", "Encargos", "enc"]].map(([t, n, k]) => {
    const l = r.det.filter((i) => i.t === t); if (!l.length || !activa(k)) return "";
    const e = l.reduce((a, i) => a + i.e, 0), f = l.filter((i) => i.h < i.e), m = l.filter((i) => i.h > i.e);
    return `${n}: ${f.length ? "falta " + f.map(revItem).join(", ") : m.length ? "sin faltantes" : t === "l" ? `completas (${e})` : `completos (${e})`}${m.length ? `; hay ${m.map(revItem).join(", ")} de más` : ""}.`;
  }).filter(Boolean).join(" ");
}
// Cuadre de llaves del turno: cuántas se recibieron, cuántas se entregan y si hubo movimientos.
function llCuadre(R) {
  const K = llaves(); if (!K.length) return null;
  const hay = K.reduce((a, k) => a + llHay(k), 0), v = R.revs.find((x) => x.det.some((i) => i.t === "l")), rec = v ? v.det.filter((i) => i.t === "l").reduce((a, i) => a + i.h, 0) : null;
  const M = R.lmov, c = [[M.filter((m) => !m.ext && R.en(m.ts)), "préstamo", "préstamos"], [M.filter((m) => !m.ext && !m.perd && R.en(m.end)), "devolución", "devoluciones"], [M.filter((m) => m.ext && R.en(m.ts)), "extravío", "extravíos"], [M.filter((m) => m.ext && R.en(m.end)), "llave repuesta", "llaves repuestas"]].filter((x) => x[0].length).map(([l, a, b]) => pl(l.length, a, b));
  return { hay, rec, txt: c.length ? `Movimientos del turno: ${c.join(", ")}.` : `No se usó ninguna llave en este turno${rec === hay ? ": es la misma cantidad que se recibió" : ""}.` };
}
// Campos para revisar. Lo prestado o extraviado se informa, pero no se pide.
function revCampos() {
  const todas = (n) => (n > 1 ? '<button type="button" class="ghost mini" data-a="rvall">Marcar todo</button>' : ""), casilla = (k, h) => `<label><input type="checkbox" id="rv-${k}" name="k_${k}"> <span>${h}</span></label>`;
  const A = llGrupos(llaves()).map(([g, l]) => `<div class="rev"><div class="item"><b>${esc(g)}</b>${todas(l.filter((k) => k.n && llHay(k) > 0).length)}</div>${l.map((k) => {
    if (!k.n) return `<label>Total de llaves<input type="number" inputmode="numeric" min="0" max="999" id="rv-${k.id}" name="k_${k.id}" data-rt="${k.id}" placeholder="Cuente e ingrese el total"><span class="spotmsg" id="rt-${k.id}"></span></label>`;
    const m = S.llmov.find((x) => x.key === k.id && !x.end);
    return `<div class="chk">${m ? `<p class="mut">${esc(k.n)}: ${m.ext ? "extraviada" : "en préstamo"}</p>` : casilla(k.id, esc(k.n))}</div>`;
  }).join("")}</div>`), p = encPen();
  if (p.length) A.push(`<div class="rev"><div class="item"><b>Encargos por entregar</b>${todas(p.length)}</div><div class="chk">${p.map((x) => casilla(x.id, `${esc(x.que)} para ${esc(x.para)}<br><small>${x.dep ? esc(llDep(x.dep)) + " · " : ""}${esc(x.loc)}</small>`)).join("")}</div></div>`);
  const k = llaves().reduce((a, x) => a + llHay(x), 0);
  return A.length ? `<button type="button" class="ghost" data-a="rvtodo" style="width:100%;margin-bottom:12px">Está todo: ${[k ? pl(k, "llave", "llaves") : "", p.length ? pl(p.length, "encargo", "encargos") : ""].filter(Boolean).join(" y ")}</button>${A.join("")}` : "";
}
function revTotal(t) {
  const k = llav(t.dataset.rt), m = $("#rt-" + t.dataset.rt); if (!k || !m) return;
  const d = llHay(k) - (parseInt(t.value) || 0), f = k.cant - llHay(k);
  m.className = "spotmsg " + (d ? "r" : "g");
  m.textContent = t.value === "" ? "" : (d > 0 ? `Falta${d > 1 ? "n" : ""} ${d} de ${llHay(k)}` : d < 0 ? `Hay ${-d} más de lo registrado (${llHay(k)})` : "Completo ✓") + (f ? `. Fuera de conserjería: ${f}` : "");
}
// Lee lo marcado. Devuelve null si no se revisó nada y false si hay que corregir antes de guardar.
function revLee(f) {
  const det = [], el = (id) => f.elements["k_" + id]; let toco = false, vacio = "";
  llaves().forEach((k) => { const c = el(k.id), e = llHay(k); if (!c) return;
    if (k.n) { toco = toco || c.checked; if (e > 0) det.push({ t: "l", id: k.id, g: k.g, n: k.n, e: 1, h: c.checked ? 1 : 0 }); }
    else if (c.value === "") vacio = vacio || k.g; else { toco = true; det.push({ t: "l", id: k.id, g: k.g, n: "", e, h: Math.max(0, parseInt(c.value) || 0) }); } });
  encPen().forEach((x) => { const c = el(x.id); if (!c) return; toco = toco || c.checked; det.push({ t: "e", id: x.id, n: encNom(x), e: 1, h: c.checked ? 1 : 0 }); });
  if (!toco) return null;
  if (vacio) { toast(`Ingrese el total de llaves de ${vacio}`); return false; }
  const m = det.filter((i) => i.h < i.e).map(revItem);
  return !m.length || confirm(`Sin marcar o con faltantes: ${m.join(", ")}. Quedará como alerta para la jefatura. ¿Guardar?`) ? det : false;
}
// Muestra los campos que corresponden a la llave elegida o al tipo de inventario.
function llSync() {
  const s = $("#lm-key"), c = s && $("#lm-tot"), i = $("#li-mod"), ver = (e, on) => { e.hidden = !on; e.querySelectorAll("input, textarea").forEach((x) => { x.disabled = !on; }); };
  if (s) { const k = llav(s.value); ver(c, k && !k.n); if (k && !k.n) $("#lm-cant").max = llHay(k); }
  if (i) { const t = $("#li-t").checked; ver($("#li-uno"), !t); ver($("#li-tot"), t); }
}

// ---------- Ayuda ----------
// [pantalla, pregunta, pasos, para quién]. Cada persona ve solo las preguntas de sus pantallas.
// "jefe" es jefatura y administrador; "equipo" es el resto; "sinclave", quien no puede cambiar claves; "rev", si se usan llaves o encargos. Sin pantalla, la ven todos.
const AYUDA = [
  ["turno", "¿Cómo recibir el turno?", ["Vaya a Registrar relevo de turno.", "Indique quién entrega y el estado de los equipos.", "Toque Guardar relevo."]],
  ["turno", "¿Cómo terminar el turno?", ["Toque Terminar turno y enviar reporte a la jefatura.", "El reporte se genera con lo registrado durante el turno y se envía a la jefatura."]],
  ["nov", "¿Cómo registrar una novedad?", ["Elija el tipo de novedad.", "Describa lo ocurrido y la acción realizada. Puede agregar fotos.", "Si queda un asunto por resolver, marque Dejar abierta para el siguiente turno.", "Toque Guardar novedad."]],
  ["nov", "¿Cómo cerrar una novedad pendiente?", ["Búsquela en Últimas novedades.", "Cuando esté resuelta, toque Cerrar. También se retira de Alertas."]],
  ["est", "¿Cómo registrar un vehículo de visita?", ["Ingrese la patente. Si aparece un aviso de color, léalo antes de continuar.", "Ingrese el número de estacionamiento y el departamento.", "Indique si ingresó con QR o sin QR.", "Toque Registrar llegada."]],
  ["est", "¿Cómo registrar la salida de un vehículo?", ["Busque la patente en Vehículos estacionados ahora.", "Toque Marcar salida."]],
  ["est", "¿Cómo realizar el registro de estacionamientos?", ["Toque Registro de estacionamiento y luego Empezar registro.", "Ingrese el número del lugar y la patente de cada vehículo.", "Al finalizar, toque Terminar y enviar reporte a la jefatura."]],
  ["vis", "¿Cómo registrar a un trabajador externo?", ["Toque Trabajo externo. Se usa para proveedores y servicios, como pintura o mantención de piscina.", "Ingrese su nombre, su empresa u oficio y el lugar de trabajo.", "Cuando se retire, búsquelo en la lista y toque Marcar salida."]],
  ["vis", "¿Cómo registrar una visita a pie?", ["Ingrese su nombre y el departamento que visita. La hora se registra automáticamente.", "Si aparece el campo RUT o pasaporte, solicítelo. Si es opcional, puede quedar vacío.", "Toque Registrar visita."]],
  ["paq", "¿Cómo registrar una encomienda?", ["Ingrese el departamento y elija la empresa y el lugar donde queda guardada.", "Si son varias cajas, indíquelo en Observación.", "Toque Registrar encomienda."]],
  ["paq", "¿Cómo entregar una encomienda?", ["Búsquela en Pendientes de retiro.", "Ingrese quién la retira y toque Entregado."]],
  ["turno", "¿Cómo revisar llaves y encargos al recibir el turno?", ["En Registrar relevo de turno, vaya a Revisión al recibir.", "Marque cada llave y cada encargo que se encuentra en conserjería. Donde se pide el total, cuente las llaves e ingrese la cantidad. Si no hay cambios, toque Está todo.", "Toque Guardar relevo. Lo que falte queda como alerta para la jefatura."], "rev"],
  ["enc", "¿Cómo recibir un encargo?", ["Indique el objeto, quién lo deja y quién lo retira.", "Elija dónde queda guardado. Si requiere frío, elija Refrigerador.", "Toque Registrar encargo. Se incluye en cada cambio de turno hasta su entrega."]],
  ["enc", "¿Cómo entregar un encargo?", ["Búsquelo en Por entregar.", "Verifique el nombre de quien retira y toque Entregado. Si es otra persona, cambie el nombre antes."]],
  ["llav", "¿Cómo prestar una llave?", ["En Registrar salida de una llave, deje marcado Préstamo y elija la llave.", "Indique quién la recibe y su departamento, empresa o área.", "Toque Registrar préstamo. Cuando la devuelvan, búsquela en En préstamo y toque Registrar devolución."]],
  ["llav", "¿Qué hacer si falta una llave?", ["En Registrar salida de una llave, toque Extravío y elija la llave.", "Describa lo ocurrido y toque Registrar extravío. La jefatura lo ve en Alertas.", "Si aparece o se repone, toque Encontrada o repuesta."]],
  ["llav", "¿Cómo registrar el inventario de llaves?", ["Vaya a Agregar llaves al inventario e indique la torre o el espacio.", "Elija Detallar cada llave para controlarlas una por una, o Solo el total para contar las de una torre.", "Toque Agregar al inventario. La revisión aparece en el próximo cambio de turno."], "jefe"],
  ["rec", "¿Cómo registrar un recado?", ["Indique el destinatario y el mensaje.", "Toque Guardar recado.", "Una vez comunicado a la persona, toque Entregado."]],
  ["rep", "¿Cómo enviar el reporte final del día?", ["Al terminar la jornada, marque la rutina que realizó. Los trabajos del día se incluyen automáticamente.", "Si algo de la rutina no se realizó, elija el motivo.", "Si faltan materiales o queda algo pendiente, indíquelo en Observaciones.", "Toque Enviar reporte final a la jefatura."]],
  ["trab", "¿Cómo reportar el trabajo realizado?", ["Indique el lugar y el trabajo realizado. Los trabajos iniciados con foto se incluyen automáticamente.", "Si quedó algo pendiente, indíquelo.", "Toque el botón para enviar a la jefatura."]],
  ...["rep", "trab"].map((k) => [k, "¿Cómo mostrar el antes y el después de un trabajo?", ["Toque Iniciar un trabajo, escriba qué va a hacer y tome la foto en Antes. Puede cerrar la aplicación.", "Al terminar, búsquelo en Trabajos de hoy, tome la foto en Después y toque Marcar realizada.", "Repita con cada trabajo. Todos se incluyen en el reporte final, con su horario y sus fotos."], "tareas"]),
  ["tar", "¿Cómo asignar tareas a mi equipo?", ["En Asignar una tarea, elija a la persona y describa el trabajo.", "Para comprobarlo, marque Solicitar una foto del resultado.", "El avance se muestra en Pendientes de mi equipo. Los trabajos terminados se incluyen en su reporte final."], "encar"],
  ["hist", "¿Cómo confirmar que el reporte se envió?", ["Abra Mis envíos. Si aparece en la lista, está disponible para la jefatura."]],
  ["perm", "¿Cómo solicitar un permiso?", ["Elija el tipo de permiso y la fecha.", "Indique el motivo, sin diagnósticos ni detalles de salud.", "Toque Enviar solicitud a la jefatura.", "La respuesta se recibe en Avisos y mensajes."], "equipo"],
  ["perm", "¿Cómo responder una solicitud de permiso?", ["Lea la solicitud y, si corresponde, agregue un comentario.", "Toque Aprobar o Rechazar. La persona recibe un mensaje con la respuesta."], "jefe"],
  ["avisos", "¿Cómo escribir a la jefatura?", ["Vaya a Escribir a la jefatura.", "Escriba su mensaje y toque Enviar."], "equipo"],
  ["avisos", "¿Cómo confirmar la lectura de un aviso?", ["Toque Confirmar lectura. La jefatura puede ver quién lo leyó."], "equipo"],
  ["avisos", "¿Cómo enviar un aviso?", ["Elija el destinatario y escriba el título y el mensaje.", "Si es urgente, active la opción Marcar como importante.", "Toque Enviar. Debajo del aviso se muestra quién lo leyó."], "jefe"],
  ["al", "¿Cómo resolver una alerta?", ["Comience por las graves, que aparecen primero.", "Resuelva la causa: marque la salida del vehículo, entregue el paquete o cierre la novedad.", "La alerta se retira automáticamente. La de patente repetida se mantiene varios días, para revisión de la jefatura."], "equipo"],
  ["al", "¿Qué significan las alertas?", ["Informan de asuntos que superaron un límite o siguen pendientes: paquetes sin retirar, vehículos que excedieron el tiempo máximo o novedades abiertas.", "Se retiran automáticamente cuando conserjería resuelve el asunto. La de patente repetida se mantiene varios días."], "jefe"],
  ["inf", "¿Cómo enviar el informe del día?", ["Elija el día.", "Toque Copiar informe y péguelo en un correo o en WhatsApp."]],
  ["per", "¿Dónde revisar el trabajo de cada persona?", ["Abra Reportes del personal. El número indica los reportes que aún no ha visto.", "Toque un nombre para ver sus trabajos con horario y fotos, la rutina del área y las observaciones.", "Toque una foto para ampliarla."]],
  ["rondas", "¿Cómo interpretar el gráfico de vehículos?", ["Cada barra representa un día o un horario.", "Toque una barra para ver el número exacto."]],
  ["usr", "¿Cómo cambiar la clave de una persona?", ["Busque a la persona y abra Cambiar clave.", "Ingrese una nueva, de 8 caracteres o más, y toque Guardar.", "Entregue la clave en persona."]],
  ["usr", "¿Cómo retirar el acceso de una persona?", ["Busque a la persona y toque Quitar acceso el mismo día en que deja de trabajar.", "La persona ya no podrá ingresar. Sus registros se mantienen con su nombre, como respaldo.", "Si se reincorpora, búsquela en Personal sin acceso y toque Devolver acceso."]],
  ["usr", "¿Cómo agregar personal externo?", ["Si asiste con frecuencia, vaya a Agregar usuario y elija el cargo Personal externo.", "Indique la empresa y la fecha de término del acceso. Después de esa fecha, la persona ya no puede ingresar.", "Solo podrá reportar su trabajo. Si asiste una sola vez, no necesita usuario: conserjería registra su ingreso."]],
  ["usr", "¿Cómo dejar a una persona a cargo de un equipo?", ["Busque a la persona y abra Cambiar cargo.", "Marque A cargo del equipo de su área o empresa y toque Guardar.", "Podrá asignar tareas a su equipo y ver sus reportes. No ve los de otras áreas."]],
  ["usr", "¿Cómo agregar un usuario?", ["Vaya a Agregar usuario y complete los datos.", "Verifique el cargo: define la información que podrá ver.", "Toque Crear usuario."]],
  ["perfil", "¿Cómo agregar la foto o el cumpleaños?", ["Toque su nombre, arriba, para abrir Mi perfil.", "En Mi foto, elija una imagen o tome una fotografía. Se guarda automáticamente.", "Elija el día y el mes, y toque Guardar cumpleaños. Ambos datos son voluntarios y se pueden quitar."], "ficha"],
  ["tar", "¿Cómo responder una tarea?", ["Si la tarea requiere una foto, agréguela en Después. En Antes puede mostrar cómo estaba el lugar.", "Al completar la tarea, toque Marcar realizada.", "Si no fue posible, toque No se pudo realizar e indique el motivo. La jefatura puede verlo.", "Para corregir una respuesta, búsquela en Tareas respondidas y toque Deshacer."], "equipo"],
  ["tar", "¿Cómo asignar una tarea?", ["Elija el responsable y describa la tarea. Si ya la asignó antes, búsquela en Usar una tarea anterior.", "Si tiene plazo, indique la fecha. Al vencer, aparece como Atrasada.", "Para comprobar el trabajo, marque Solicitar una foto del resultado.", "Toque Asignar tarea. El estado, el responsable y la hora se muestran en la lista."], "jefe"],
  ["tar", "¿Cómo comprobar que una tarea fue asignada?", ["Búsquela en la lista y toque Historial. Muestra quién la asignó, a quién, cuándo se inició y cómo terminó.", "El historial no se puede modificar y se conserva aunque la tarea se borre."], "jefe"],
  ["fun", "¿Cómo agregar o quitar una función?", ["Busque la función en la lista.", "Toque Agregar o Quitar. El cambio se aplica a todo el condominio.", "Al quitarla, los registros se conservan y vuelven a mostrarse si se agrega de nuevo."]],
  ["reg", "¿Cómo cambiar los límites y las tareas?", ["Ajuste los días de paquetes, las horas de visita, las patentes de residentes o las tareas de cada área.", "Toque Guardar reglas."]],
  ["", "¿Cómo corregir un registro?", ["Los registros guardados no se modifican, para mantener su confiabilidad.", "Ingrese un nuevo registro con el dato correcto e indique qué corrige."], "equipo"],
  ["", "¿Cómo aumentar el tamaño de la letra?", ["Toque Menú, arriba a la derecha.", "Elija Letra grande."]],
  ["", "¿Cómo recuperar o cambiar la clave?", ["Solicite una nueva clave al administrador de Relevo en el condominio."], "sinclave"]
];
function vAyuda() {
  const u = me(), boss = isBoss(u), tb = tabsDe(u), tiene = (k) => tb.some((t) => t[0] === k), sp = CFG.soporte || {}, wa = String(sp.whatsapp || "").replace(/\D/g, "");
  const l = AYUDA.filter(([k, , , q]) => (!k || tiene(k)) && (!q || (q === "tareas" ? activa("tar") : q === "encar" ? equipo(u).length > 0 : q === "ficha" ? conFichas() && u.role !== "externo" : q === "sinclave" ? u.role !== "admin" : q === "rev" ? activa("llav") || activa("enc") : (q === "jefe") === boss))).sort((a, b) => (b[0] === ayDe) - (a[0] === ayDe));
  const ir = (k) => k ? `<button type="button" class="ghost" ${k === "est" ? 'data-a="estv" data-v="llegadas"' : `data-a="tab" data-t="${k}"`}>Ir a ${EN_INICIO[k] || tb.find((t) => t[0] === k)[1]}</button>` : "";
  return `<h2>Ayuda</h2>
  <div class="card"><h3>Si la aplicación no guarda o no carga</h3><ol class="pasos"><li>Verifique la conexión a internet, por wifi o datos móviles.</li><li>Vuelva a la pantalla e intente guardar de nuevo. El texto se conserva si no ha cerrado la aplicación.</li><li>Si los datos no cargan, toque <b>Menú</b> y luego <b>Actualizar</b>.</li><li>Si el problema continúa, registre en papel, con la hora, e ingrese los datos en Relevo al recuperar la conexión.</li></ol></div>
  <h2>Preguntas frecuentes</h2>${l.map(([k, p, pasos], i) => `<details class="card fila"${!i && k && k === ayDe ? " open" : ""}><summary><span><b>${p}</b></span></summary><ol class="pasos">${pasos.map((x) => `<li>${x}</li>`).join("")}</ol>${ir(k)}</details>`).join("")}
  ${instHTML()}<div class="card" style="margin-top:20px"><h3>¿Necesita asistencia?</h3><p>${wa ? "Contacte a soporte por WhatsApp." : u.role === "admin" ? "Contacte a soporte." : "Comuníquese con el administrador de Relevo en el condominio."}${sp.horario ? ` Horario de atención: ${esc(sp.horario)}.` : ""}</p>${wa ? `<a class="boton" target="_blank" rel="noopener" href="https://wa.me/${wa}?text=${encodeURIComponent("Buenas tardes. Solicito asistencia con Relevo. ")}">Contactar a soporte</a>` : ""}</div>`;
}

// ---------- Reporte de fin de turno ----------
const trabTxt = (v) => `${hm(v.in)} ${v.trab} en ${v.depto}, ${v.out ? "salió " + hm(v.out) : "sin salida marcada"}`;
function turnoDatos() {
  const n = now(), last = S.shifts[S.shifts.length - 1];
  const start = last && n - last.start < 16 * H ? last.start : n - 12 * H;
  const en = (t) => t && t >= start && t <= n;
  return { start, n, shift: last && last.start === start ? last : null,
    lleg: S.parking.filter((v) => en(v.in)).sort((a, b) => a.in - b.in), sal: S.parking.filter((v) => en(v.out)).sort((a, b) => a.out - b.out),
    pin: S.packages.filter((p) => en(p.in)), pout: S.packages.filter((p) => en(p.out)),
    news: S.news.filter((x) => en(x.ts)).sort((a, b) => a.ts - b.ts), rec: S.recados.filter((x) => en(x.ts)),
    regs: (S.rondas || []).filter((r) => en(r.ts)), vis: (S.visits || []).filter((v) => en(v.in)),
    dentro: S.parking.filter((v) => !v.out), bodega: S.packages.filter((p) => !p.out), abiertas: S.news.filter((x) => x.open), sinEntregar: S.recados.filter((x) => !x.done), tarPen: (S.tareas || []).filter((x) => x.to === "conserjeria" && x.estado === "pendiente"), tarYa: (S.tareas || []).filter((x) => x.estado !== "pendiente" && en(x.byTs) && S.users.some((p) => p.id === x.byId && isTurno(p))), adentro: (S.visits || []).filter((v) => v.trab && !v.out),
    revs: S.revs.filter((x) => en(x.ts)), lmov: (S.llmov || []).filter((m) => llav(m.key)), lafu: llAb(), encs: S.encargos || [], enpe: encPen(), en,
    al: alerts() };
}
function turnoTexto(R, u) {
  const LC = llCuadre(R);
  const L = [`REPORTE DE TURNO · ${CFG.condominio || ""}`, `${u.name} · desde ${dt(R.start)} hasta ${dt(R.n)}`];
  if (R.shift) L.push(`Recibió de ${R.shift.entrega}. Equipos: ${R.shift.equipos || "sin dato"}${R.shift.obs ? ". " + R.shift.obs : ""}`);
  // Las secciones sin nada anotado no se escriben, para que el reporte sea corto.
  const sec = (t, l, f) => { if (!l.length) return; L.push("", `${t} (${l.length})`); l.forEach((x) => L.push("- " + f(x))); };
  if (![R.lleg, R.sal, R.vis, R.regs, R.pin, R.pout, R.news, R.rec, R.tarYa, R.revs, R.lmov.filter((m) => R.en(m.ts) || R.en(m.end)), R.encs.filter((x) => R.en(x.in) || R.en(x.out))].some((l) => l.length)) L.push("", "Sin movimientos registrados en este turno.");
  sec("LLEGADAS DE VISITAS", R.lleg, (v) => `${hm(v.in)} ${v.plate} en ${v.spot}, depto. ${v.depto}${v.metodo ? " (" + v.metodo + ")" : ""}`);
  sec("SALIDAS MARCADAS", R.sal, (v) => `${hm(v.out)} ${v.plate} (${v.spot})`);
  // Los nombres de las visitas no van en el texto, porque se copia y se reenvía por WhatsApp o correo.
  const vp = R.vis.filter((v) => !v.trab).length; if (vp) L.push("", `VISITAS A PIE: ${vp} (detalle disponible en Relevo)`);
  sec("TRABAJOS EXTERNOS", R.vis.filter((v) => v.trab), trabTxt);
  sec("REGISTROS DE ESTACIONAMIENTOS DE VISITA", R.regs, (r) => { const pr = r.found.filter((i) => !i.e.some((x) => x[0] === "g")).length; return `${hm(r.ts)}: ${pl(r.found.length, "vehículo", "vehículos")}, ${pr} con observaciones, ${pl(r.missing.length, "registrado no encontrado", "registrados no encontrados")}`; });
  sec("ENCOMIENDAS RECIBIDAS", R.pin, (p) => `${hm(p.in)} depto. ${p.depto}, ${p.empresa}, ${p.loc}`);
  sec("ENCOMIENDAS ENTREGADAS", R.pout, (p) => `${hm(p.out)} depto. ${p.depto}, retiró ${p.who}`);
  sec("REVISIÓN AL RECIBIR EL TURNO", R.revs, (x) => `${hm(x.ts)} ${revTxt(x)}`);
  // En llaves y encargos tampoco van los nombres: el detalle queda en Relevo.
  sec("LLAVES PRESTADAS", R.lmov.filter((m) => !m.ext && R.en(m.ts)), (m) => `${hm(m.ts)} ${llMovNom(m)}${m.dep ? ", " + llDep(m.dep) : ""}`);
  sec("LLAVES DEVUELTAS", R.lmov.filter((m) => !m.ext && !m.perd && R.en(m.end)), (m) => `${hm(m.end)} ${llMovNom(m)}`);
  sec("LLAVES EXTRAVIADAS", R.lmov.filter((m) => m.ext && R.en(m.ts)), (m) => `${hm(m.ts)} ${llMovNom(m)}${m.end ? " [RESUELTO]" : ""}`);
  sec("ENCARGOS RECIBIDOS", R.encs.filter((x) => R.en(x.in)), (x) => `${hm(x.in)} ${encNom(x)}, ${x.loc}`);
  sec("ENCARGOS ENTREGADOS", R.encs.filter((x) => R.en(x.out)), (x) => `${hm(x.out)} ${encNom(x)}`);
  sec("NOVEDADES", R.news, (x) => `${hm(x.ts)} ${x.type}${x.depto ? " (depto. " + x.depto + ")" : ""}: ${x.desc}${x.accion ? " / Acción: " + x.accion : ""}${x.open ? " [ABIERTA]" : ""}`);
  sec("TAREAS RESPONDIDAS", R.tarYa, (x) => `${hm(x.byTs)} ${x.que}: ${x.estado === "hecha" ? "realizada" : "no realizada"}${x.nota ? " (" + x.nota + ")" : ""}${nFotos(x) ? ". Fotos: " + nFotos(x) : ""}`);
  sec("RECADOS", R.rec, (x) => `${x.para}: ${x.desc}${x.done ? " (entregado)" : ""}`);
  L.push("", "QUEDA PARA EL SIGUIENTE TURNO", ...[
    ["est", `- Vehículos de visita estacionados: ${R.dentro.length}${R.dentro.length ? " (" + R.dentro.map((v) => v.spot + " " + v.plate).join(", ") + ")" : ""}`],
    ["vis", `- Personas externas adentro: ${R.adentro.length}${R.adentro.length ? " (" + R.adentro.map((v) => v.trab + " en " + v.depto).join(", ") + ")" : ""}`], ["paq", `- Paquetes en bodega: ${R.bodega.length}`],
    ["enc", `- Encargos por entregar: ${R.enpe.length}${R.enpe.length ? " (" + R.enpe.map((x) => encNom(x) + " en " + x.loc).join("; ") + ")" : ""}`], ["llav", LC ? `- Llaves que se entregan: ${LC.hay}${LC.rec === null ? "" : ` (recibidas: ${LC.rec})`}. ${LC.txt}` : "- Llaves: sin inventario registrado"], ["llav", `- Llaves en préstamo: ${R.lafu.length}${R.lafu.length ? " (" + R.lafu.map((m) => llMovNom(m) + (m.dep ? ", " + llDep(m.dep) : "")).join("; ") + ")" : ""}`], ["", `- Novedades abiertas: ${R.abiertas.length}`], ["rec", `- Recados sin entregar: ${R.sinEntregar.length}`], ["tar", `- Tareas pendientes de conserjería: ${R.tarPen.length}${R.tarPen.length ? " (" + R.tarPen.map((x) => x.que).join("; ") + ")" : ""}`]
  ].filter(([k]) => !k || activa(k)).map((x) => x[1]));
  sec("ALERTAS ACTIVAS", R.al, (a) => `[${a.lv === "r" ? "GRAVE" : "REVISAR"}] ${a.t}`);
  return L.join("\n");
}
const V = {
inicio() {
  const u = me(), un = unread(u), tb = tabsDe(u).filter(([k]) => k !== "inicio" && k !== "perfil" && (k !== "eq" || isBoss(u))), boss = isBoss(u), al = isCons(u) ? alerts().length : 0;
  const pp = boss ? pendPerm().length : S.permisos.filter((p) => p.userId === u.id && p.estado === "pendiente").length;
  const cnt = { avisos: un.length, al, perm: pp, tar: misTar(u).length, per: repNuevos(u) }, hola = `<button type="button" class="yo" data-a="tab" data-t="perfil">${ava(u.id, 1)}<span><b>Hola, ${esc(u.name.split(" ")[0])}</b><small>Ver mi perfil</small></span></button>`;
  if (boss) {
    const d = now() - D, s = S.shifts[S.shifts.length - 1], nn = S.news.filter((x) => x.ts >= d).length, nr = S.reports.filter((r) => r.ts >= d).length, na = S.parking.filter((v) => v.in >= d).length, nv = (S.visits || []).filter((v) => v.in >= d && !v.trab).length, nx = (S.visits || []).filter((v) => v.in >= d && v.trab).length;
    return `${hola}<div class="card hoy"><small>Últimas 24 horas</small><p>${pl(nn, "novedad registrada", "novedades registradas")}${activa("per") ? " · " + pl(nr, "reporte del personal", "reportes del personal") : ""}${na ? " · " + pl(na, "vehículo de visita", "vehículos de visita") : ""}${nv ? " · " + pl(nv, "visita a pie", "visitas a pie") : ""}${nx ? " · " + pl(nx, "persona externa", "personas externas") : ""}${["hecha", "no"].map((e) => [e, (S.tareas || []).filter((x) => x.estado === e && x.byTs >= d).length]).filter((x) => x[1]).map(([e, n]) => " · " + (e === "no" ? pl(n, "tarea no realizada", "tareas no realizadas") : pl(n, "tarea realizada", "tareas realizadas"))).join("")}</p>${s ? `<small>Último relevo</small><p>${esc(s.recibe)} recibió el turno · ${dt(s.start)}</p>` : ""}</div>${cumHTML()}
    <div class="tiles">${tb.map(([k, l]) => tile(k, l, DESCJ[k] || DESC[k], cnt[k])).join("")}</div>${letraBtn()}${instHTML()}`;
  }
  const reg = isTurno(u) && activa("est") ? tile("ronda", ronda ? "Registro en curso" : "Registrar patentes", ronda ? "Continuar registro de patentes" : "Recorrer los estacionamientos", ronda ? ronda.items.length || "•" : 0, 'data-a="estv" data-v="ronda"') : "";
  return `${hola}<p class="mut" style="margin-top:0">Seleccione una opción.${u.vence ? ` Su acceso dura hasta el ${fdate(u.vence)}.` : ""}</p>
  ${un.map(avisoCard).join("")}${cumHTML()}
  <div class="tiles">${ronda ? reg : ""}${tb.map(([k, l]) => tile(k, l, DESC[k], cnt[k], k === "est" ? 'data-a="estv" data-v="llegadas"' : "") + (k === "est" && !ronda ? reg : "")).join("")}</div>${letraBtn()}${instHTML()}`;
},
avisos() {
  const u = me(), boss = isBoss(u), l = S.avisos.filter((a) => canSee(a, u)).sort((a, b) => b.ts - a.ts);
  const form = `<h2>${boss ? "Enviar aviso o mensaje" : "Escribir a la jefatura"}</h2><form id="f-av" class="card">
  ${boss ? `<div class="row"><label>Para<select id="a-to" name="to"><option value="todos">Todos</option><option value="conserjeria">Conserjes y guardias</option><option value="personal">Personal de áreas</option><option value="externo">Personal externo</option>${S.users.filter((x) => x.activo && !isBoss(x)).map((x) => `<option value="${x.id}">${esc(x.name)}</option>`).join("")}</select></label>
  <label>Título<input id="a-tit" name="title" required></label></div>` : ""}
  <label>Mensaje<textarea id="a-body" name="body" required></textarea></label>
  ${boss ? '<div class="chk"><label><input type="checkbox" id="a-imp" name="important"> Marcar como importante</label></div><br>' : ""}
  <button class="pk" style="width:100%">Enviar</button></form>`;
  const list = `<h2>Mensajes</h2>${l.map(avisoCard).join("") || '<p class="mut">No hay mensajes.</p>'}`;
  return boss && !unread(u).length ? form + list : list + form;
},
perm() {
  const u = me();
  if (isBoss(u)) {
    const pen = pendPerm().sort((a, b) => a.ts - b.ts), done = S.permisos.filter((p) => p.estado !== "pendiente").sort((a, b) => b.respTs - a.respTs);
    return `<h2>Solicitudes por responder (${pen.length})</h2>${pen.map((p) => permCard(p, true)).join("") || '<p class="mut">No hay solicitudes pendientes.</p>'}
    <h2>Solicitudes respondidas</h2>${done.map((p) => permCard(p)).join("") || '<p class="mut">Ninguna todavía.</p>'}`;
  }
  const mine = S.permisos.filter((p) => p.userId === u.id).sort((a, b) => b.ts - a.ts);
  return `<h2>Solicitar un permiso</h2><form id="f-perm" class="card">
  <label>Tipo de permiso<select id="pm-tipo" name="tipo">${PTIPOS.map((t) => `<option>${t}</option>`).join("")}</select></label>
  <div class="row"><label>Desde el día<input type="date" id="pm-desde" name="desde" required value="${ymd(now() + D)}"></label>
  <label>Hasta el día (si es más de uno)<input type="date" id="pm-hasta" name="hasta"></label></div>
  <label>Horario (si es por horas)<input id="pm-hora" name="hora" placeholder="Por ejemplo: salir a las 05:00"></label>
  <label>Motivo<textarea id="pm-mot" name="motivo" required></textarea></label>
  <button class="pk" style="width:100%">Enviar solicitud a la jefatura</button></form>
  <h2>Mis solicitudes</h2>${mine.map((p) => permCard(p)).join("") || '<p class="mut">Aún no ha pedido permisos.</p>'}`;
},
turno() {
  const s = S.shifts[S.shifts.length - 1], u = me(), R = turnoDatos(), LC = llCuadre(R), rc = revCampos(), rev = (x) => { const v = S.revs.find((y) => y.turno === x.id); return v ? revTxt(v) : ""; };
  const fin = `<div class="card fin"><h2 style="margin-top:0">Terminar mi turno</h2><p class="mut" style="margin-top:-4px">Los registros desde ${dt(R.start)} se reúnen en un reporte que se envía a la jefatura.</p>
  <div class="big chico">${activa("est") ? `<div><b>${R.lleg.length}</b>${activa("vis") ? "Vehículos que llegaron" : "Llegadas"}</div><div><b>${R.sal.length}</b>${activa("vis") ? "Vehículos que salieron" : "Salidas"}</div><div><b>${R.regs.length}</b>Registros estac.</div>` : ""}${activa("vis") ? `<div><b>${R.vis.length}</b>Visitas y externos</div>` : ""}${activa("paq") ? `<div><b>${R.pin.length + R.pout.length}</b>Encomiendas</div>` : ""}<div><b>${R.news.length}</b>Novedades</div><div class="${R.al.length ? "hot" : ""}"><b>${R.al.length}</b>Alertas</div></div>
  ${LC ? `<p class="lcua"><b>Llaves que se entregan: ${LC.hay}</b>${LC.rec === null ? "" : ` · recibidas: ${LC.rec}`}<br><small>${LC.txt}</small></p>` : ""}
  <button type="button" class="pk" data-a="tfin" style="width:100%;margin-top:12px">Terminar turno y enviar reporte a la jefatura</button></div>`;
  return (isTurno(u) || u.role === "admin" ? fin : "") + `<h2>Turno actual</h2>${s ? `<div class="card">${nm(s.userId) === s.recibe ? ava(s.userId) : ""}<b>Recibió:</b> ${esc(s.recibe)} · <b>Entregó:</b> ${esc(s.entrega)}<br><b>Guardias:</b> ${esc(s.guards)}<br><b>Equipos:</b> ${esc(s.equipos)}${rev(s) ? `<br>${esc(rev(s))}` : ""}${s.obs ? `<br><b>Obs.:</b> ${esc(s.obs)}` : ""}<br><small>Desde ${dt(s.start)}</small></div>` : '<p class="mut">Aún no hay turnos registrados.</p>'}
  <h2>Registrar relevo de turno</h2>
  <form id="f-turno" class="card"><div class="row">
  <label>Quién recibe<input id="t-rec" name="recibe" required value="${esc(u.name)}"></label>
  <label>Quién entrega<input id="t-ent" name="entrega" required></label></div>
  <label>Guardias en el turno<input id="t-gua" name="guards" value="${esc(u.name)}"></label>
  <label>Estado de equipos<input id="t-eq" name="equipos" placeholder="${activa("llav") ? "Radios, cámaras, linternas" : "Radios, llaves, cámaras, linternas"}"></label>
  ${rc ? `<h3 class="rvt">Revisión al recibir</h3><p class="mut" style="margin:4px 0 12px">Marque lo que se encuentra en conserjería.</p>${rc}` : ""}<label>Observaciones al recibir<textarea id="t-obs" name="obs"></textarea></label>
  <button class="pk">Guardar relevo</button></form>
  <h2>Turnos anteriores</h2>${S.shifts.slice(0, -1).reverse().slice(0, 5).map((s) => `<div class="card"><b>${dt(s.start)}</b> · ${esc(s.recibe)} recibió de ${esc(s.entrega)}<br><small>${esc(s.equipos)}${rev(s) ? (s.equipos ? "<br>" : "") + esc(rev(s)) : ""}</small></div>`).join("") || '<p class="mut">Sin turnos anteriores.</p>'}`;
},
est() {
  if (estVista === "ronda") return segEst() + vRonda();
  if (estVista === "rondas") return segEst() + vRondas();
  const n = now(), open = S.parking.filter((v) => !v.out), hist = S.parking.filter((v) => v.out && v.in > n - 7 * D).sort((a, b) => b.in - a.in);
  const enSpot = (sp) => open.find((v) => v.spot === sp), malo = (v) => (n - v.in) / H >= S.rules.visitHours || S.residentPlates.includes(v.plate);
  const ocup = [...open].sort((x, y) => spotNum(x.spot) - spotNum(y.spot)), libres = S.spots.filter((sp) => !enSpot(sp)).length;
  const tarjeta = (v) => { const h = (n - v.in) / H, res = S.residentPlates.includes(v.plate); return `<div class="spot oc${malo(v) ? " mal" : ""}" id="c-${v.id}" data-k="${esc(v.plate + " " + v.spot + " " + spotNum(v.spot))}"><div class="item"><b class="sv">${esc(v.spot)}</b><span class="badge ${malo(v) ? "r" : ""}">${fmtH(h)}</span></div><span class="plate">${esc(v.plate)}</span>${res ? ' <span class="badge r">Residente</span>' : ""}<small>Depto. ${esc(v.depto)} · llegó ${hm(v.in)}<br>${esc(v.metodo || "Sin dato")}</small><button type="button" class="ghost" data-a="vout" data-id="${v.id}">Marcar salida</button></div>`; };
  return segEst() + `<h2>Estacionamientos de visita</h2>
  <div class="big" style="margin-bottom:12px"><div><b>${ocup.length}</b>Ocupados</div><div><b style="color:var(--gr)">${libres}</b>Libres de ${S.spots.length}</div></div>
  <div class="mapa">${S.spots.map((sp) => { const v = enSpot(sp); return v ? `<button type="button" class="cel ${malo(v) ? "mal" : "oc"}" data-a="verspot" data-id="${v.id}" aria-label="${esc(sp)} ocupado por ${esc(v.plate)}">${spotNum(sp)}</button>` : `<button type="button" class="cel" data-a="spot" data-s="${esc(sp)}" aria-label="${esc(sp)} libre">${spotNum(sp)}</button>`; }).join("")}</div>
  <p class="mut" style="margin:8px 0 0">Blanco: libre (toque para registrar un vehículo) · Oscuro: ocupado · Rosado: tiempo excedido o patente de residente.</p>
  <h2 id="e-form-t">Registrar llegada de visita</h2>
  <form id="f-est" class="card">
  <div class="row"><label>Patente<input id="e-pat" name="plate" required autocapitalize="characters" placeholder="ABCD12" maxlength="8"></label>
  <label>Hora de llegada<input type="time" id="e-hora" name="hora" value="${p2(new Date().getHours())}:${p2(new Date().getMinutes())}" required></label></div>
  <div id="e-warn"></div>
  <div class="row"><label>N.º de estacionamiento<input id="e-spot" name="spot" required inputmode="numeric" autocomplete="off" placeholder="Por ejemplo: 12"><span id="e-spotmsg" class="spotmsg"></span></label>
  <label>Departamento<input id="e-dep" name="depto" required inputmode="numeric"></label></div>
  <b style="font-size:14px">Método de ingreso</b>
  <div class="opts"><label><input type="radio" name="metodo" id="e-qr" value="Con QR de invitación" required> Con QR de invitación</label><label><input type="radio" name="metodo" id="e-noqr" value="Sin QR"> Sin QR</label></div>
  <button class="pk" style="margin-top:14px">Registrar llegada</button></form>
  <h2>Vehículos estacionados ahora (${ocup.length})</h2>
  <input id="e-buscar" type="search" autocapitalize="characters" autocomplete="off" placeholder="Buscar patente o N.º de estacionamiento" style="margin-bottom:12px">
  <p id="e-nada" class="mut" hidden>No hay ningún vehículo con esa patente o número.</p>
  <div class="spots">${ocup.map(tarjeta).join("") || '<p class="mut">No hay vehículos de visita estacionados.</p>'}</div>
  <h2>Últimos 7 días</h2>
  ${hist.length ? `<details class="card fila"><summary><span><b>${pl(hist.length, "vehículo que ya salió", "vehículos que ya salieron")}</b><small>Toque para ver patentes y horarios</small></span></summary><table class="stack"><thead><tr><th>Patente</th><th>Lugar</th><th>Depto.</th><th>Llegada</th><th>Salida</th><th>Método</th></tr></thead><tbody>${hist.map((v) => `<tr><td><b>${esc(v.plate)}</b></td><td>${esc(v.spot)}</td><td>${esc(v.depto)}</td><td>${dt(v.in)}</td><td>${dt(v.out)}</td><td>${esc(v.metodo || "—")}</td></tr>`).join("")}</tbody></table></details>` : '<p class="mut">Sin salidas en estos días.</p>'}`;
},
vis() {
  if (!S.visits) return '<h2>Visitas y externos</h2><p class="mut">Para usar esta función, ejecute la actualización 8 en Supabase.</p>';
  const hoy = ymd(now()), l = [...S.visits].sort((a, b) => b.in - a.in), dias = {}, modo = S.rules.visRut || "opcional";
  l.forEach((v) => (dias[ymd(v.in)] = dias[ymd(v.in)] || []).push(v));
  const fila = (v) => `<div class="card vz" data-k="${esc([v.name, v.depto, v.trab].join(" ").toLowerCase())}"><div class="item"><div><b>${esc(v.name)}</b> · ${v.trab ? esc(v.trab) : "depto. " + esc(v.depto)} ${v.trab && !v.out ? '<span class="badge y">Adentro</span>' : ""}<br><small>${v.trab ? `En ${esc(v.depto)} · entró ${hm(v.in)}${v.out ? ", salió " + (ymd(v.out) === ymd(v.in) ? hm(v.out) : dt(v.out)) : ""}` : hm(v.in)} · registró ${esc(v.by)}</small></div>${v.trab && !v.out ? `<button type="button" class="ghost" data-a="visout" data-id="${v.id}">Marcar salida</button>` : ""}</div></div>`;
  return `<h2>Registrar ingreso</h2><div class="seg" style="margin:0 0 12px">${[["", "Visita"], ["1", "Trabajo externo"]].map(([k, n]) => `<button type="button" data-a="vtipo" data-v="${k}" aria-current="${visTrab === !!k}">${n}</button>`).join("")}</div>
  <form id="f-vis" class="card"><label>Nombre y apellido<input id="v-nom" name="nombre" required autocomplete="off" autocapitalize="words" maxlength="80"></label>
  ${visTrab ? `<label>Empresa u oficio<input id="v-mot" name="motivo" required autocomplete="off" maxlength="80" placeholder="Ej.: pintor, piscina, gasfíter"></label>` : ""}
  <div class="row">${visTrab ? `<label>Lugar de trabajo<input id="v-lug" name="depto" required autocomplete="off" maxlength="80" placeholder="Ej.: piscina"></label>` : `<label>Departamento<input id="v-dep" name="depto" required inputmode="numeric" autocomplete="off"></label>`}
  <label>Hora de llegada<input type="time" id="v-hora" name="hora" value="${p2(new Date().getHours())}:${p2(new Date().getMinutes())}" required></label></div>
  ${modo === "no" ? "" : `<label>RUT o pasaporte${modo === "si" ? "" : " (opcional)"}<input id="v-rut" name="rut" autocomplete="off" autocapitalize="characters" maxlength="20" placeholder="12.345.678-5"${modo === "si" ? " required" : ""}><small style="display:block;margin-top:6px;font-weight:400">Este dato se usa solo para el registro de visitas y se elimina a los ${S.rules.visDays || 30} días.</small></label>`}
  <button class="pk">${visTrab ? "Registrar entrada" : "Registrar visita"}</button></form>
  ${l.length ? '<input id="v-buscar" type="search" autocomplete="off" aria-label="Buscar por nombre, departamento u oficio" placeholder="Buscar por nombre, departamento u oficio" style="margin-top:20px"><p id="v-nada" class="mut" hidden>No hay resultados para esta búsqueda.</p>' : ""}
  ${Object.entries(dias).map(([d, x]) => `<div class="vdia"><h2>${d === hoy ? "Hoy" : d === ymd(now() - D) ? "Ayer" : fdate(d).replace(/^./, (c) => c.toUpperCase())} (${x.length})</h2>${x.map(fila).join("")}</div>`).join("") || '<h2>Registrados</h2><p class="mut">Aún no hay personas registradas.</p>'}
  <p class="mut">Se muestran los últimos 3 días. Los anteriores están disponibles para la jefatura en el Informe diario. Los registros se eliminan automáticamente a los ${S.rules.visDays || 30} días.</p>`;
},
fun() {
  const m = S.rules.visRut || "opcional";
  return `<h2>Funciones del condominio</h2><p class="mut" style="margin-top:-4px">Active las funciones que usa este condominio. Al quitar una función, deja de mostrarse para todos y sus registros se conservan.</p>
  ${MODS.map(([k, n, d]) => { const on = activa(k); return `<div class="card"><div class="item"><div><b>${n}</b> <span class="badge ${on ? "g" : ""}">${on ? "En uso" : "Quitada"}</span><br><small>${d}</small></div><button type="button" class="${on ? "ghost" : "pk"}" data-a="mod" data-k="${k}" data-v="${on ? "" : "1"}" aria-label="${on ? "Quitar" : "Agregar"} ${n}">${on ? "Quitar" : "Agregar"}</button></div>
  ${k === "vis" && on ? `<form id="f-vcfg" style="margin-top:14px"><div class="row"><label>RUT o pasaporte<select id="vc-rut" name="rut">${Object.entries(RUTS).map(([c, l]) => `<option value="${c}"${c === m ? " selected" : ""}>${l}</option>`).join("")}</select></label><label>Borrar después de (días)<input type="number" id="vc-dias" name="dias" min="1" max="365" required value="${S.rules.visDays || 30}"></label></div><button>Guardar cambios</button></form>` : ""}
  ${on && PLAZO[k] ? `<form class="plz ret" data-k="${k}" style="align-items:end"><label style="flex:1 1 180px;margin:0">${PLAZO[k][1]}<input type="number" id="pz-${k}" name="dias" min="1" max="60" required value="${S.rules[PLAZO[k][0]] || PLAZO[k][2]}"></label><button>Guardar</button></form>` : ""}</div>`; }).join("")}
  <p class="mut">Siempre están: Turno, Novedades, Alertas, Avisos y mensajes, e Informe diario.</p>`;
},
paq() {
  const n = now(), pen = S.packages.filter((p) => !p.out).sort((a, b) => a.in - b.in), ret = S.packages.filter((p) => p.out).sort((a, b) => b.out - a.out).slice(0, 8), r = S.rules;
  return `<h2>Recibir encomienda</h2>
  <form id="f-paq" class="card"><div class="row">
  <label>Departamento<input id="p-dep" name="depto" required inputmode="numeric"></label>
  <label>Empresa<select id="p-emp" name="empresa">${EMPRESAS.map((e) => `<option>${e}</option>`).join("")}</select></label>
  <label>Ubicación<select id="p-loc" name="loc"><option>Bodega bicicletero</option><option>Conserjería</option></select></label></div>
  <label>Observación<input id="p-obs" name="obs" placeholder="Caja grande, sobre, refrigerado…"></label>
  <button class="pk">Registrar encomienda</button></form>
  <h2>Pendientes de retiro (${pen.length})</h2>
  ${pen.map((p) => { const d = Math.floor((n - p.in) / D), lv = d >= r.pkgMax ? "r" : d >= r.pkgWarn ? "y" : ""; return `<div class="card"><div class="item"><div><b>Depto. ${esc(p.depto)}</b> · ${esc(p.empresa)} <span class="badge ${lv}">${d === 0 ? "Hoy" : d === 1 ? "1 día" : d + " días"}</span><br><small>${esc(p.loc)} · llegó ${dt(p.in)}${p.obs ? " · " + esc(p.obs) : ""}</small></div></div>
  <form class="ret" data-id="${p.id}"><input name="who" id="w-${p.id}" placeholder="Quién retira" required><button>Entregado</button></form></div>`; }).join("") || '<p class="mut">No hay paquetes pendientes.</p>'}
  <h2>Entregados recientemente</h2>${ret.map((p) => `<div class="card"><b>Depto. ${esc(p.depto)}</b> · ${esc(p.empresa)}<br><small>Retiró ${esc(p.who)} el ${dt(p.out)}</small></div>`).join("") || '<p class="mut">Sin entregas.</p>'}`;
},
enc() {
  if (!S.encargos) return '<h2>Encargos</h2><p class="mut">Para usar esta función, ejecute la actualización 10 en Supabase.</p>';
  const n = now(), pen = encPen(), ya = S.encargos.filter((x) => x.out).sort((a, b) => b.out - a.out).slice(0, 30), lim = S.rules.encDays || 2;
  return `<h2>Recibir un encargo</h2><p class="mut" style="margin-top:-4px">Objetos que una persona deja en conserjería para que otra los retire.</p>
  <form id="f-enc" class="card"><label>Objeto<input id="c-que" name="que" required maxlength="120" autocomplete="off" placeholder="Ej.: llave, bolsa, paquete"></label>
  <div class="row"><label>Quién lo deja<input id="c-deja" name="deja" required maxlength="80" autocomplete="off" autocapitalize="words"></label>
  <label>Quién lo retira<input id="c-ret" name="para" required maxlength="80" autocomplete="off" autocapitalize="words"></label>
  <label>Departamento (si corresponde)<input id="c-dep" name="depto" maxlength="20" inputmode="numeric" autocomplete="off"></label>
  <label>Dónde queda guardado<select id="c-lug" name="lugar">${LUGENC.map((x) => `<option>${x}</option>`).join("")}</select></label>
  <label>Fecha de retiro (opcional)<input type="date" id="c-fec" name="fec" min="${ymd(n)}"></label></div>
  <label>Observación<input id="c-obs" name="obs" maxlength="200" placeholder="Frágil, sobre cerrado…"></label>
  <button class="pk">Registrar encargo</button></form>
  <h2>Por entregar (${pen.length})</h2>
  ${pen.map((x) => { const d = Math.floor((n - x.in) / D), ve = x.fec && x.fec < ymd(n); return `<div class="card"><b>${esc(x.que)}</b> para <b>${esc(x.para)}</b> ${x.loc === FRIO ? '<span class="badge">Refrigerado</span> ' : ""}<span class="badge ${ve || d >= lim || (x.loc === FRIO && d) ? "y" : ""}">${d === 0 ? "Hoy" : pl(d, "día", "días")}</span><br><small>Dejó ${esc(x.deja)}${x.dep ? " · " + esc(llDep(x.dep)) : ""} · ${esc(x.loc)}<br>Recibió ${esc(x.by)} el ${dt(x.in)}${x.fec ? " · retiro previsto: " + fdate(x.fec) : ""}${x.obs ? "<br>" + esc(x.obs) : ""}</small>
  <form class="ence ret" data-id="${x.id}"><input name="who" id="ce-${x.id}" aria-label="Quién retira" required maxlength="80" value="${esc(x.para)}"><button>Entregado</button></form></div>`; }).join("") || '<p class="mut">No hay encargos pendientes.</p>'}
  <h2>Entregados</h2>${ya.length ? `<details class="card fila"><summary><span><b>${pl(ya.length, "encargo entregado", "encargos entregados")}</b><small>Últimos 30 días</small></span></summary>${ya.map((x) => `<p class="linea"><b>${esc(x.que)}</b>${x.dep ? " · " + esc(llDep(x.dep)) : ""}<br><small>Dejó ${esc(x.deja)} el ${dt(x.in)}<br>Retiró ${esc(x.who)} el ${dt(x.out)} · entregó ${esc(x.outBy)}</small></p>`).join("")}</details>` : '<p class="mut">Sin entregas.</p>'}`;
},
llav() {
  if (!S.llaves) return '<h2>Llaves</h2><p class="mut">Para usar esta función, ejecute la actualización 10 en Supabase.</p>';
  const u = me(), boss = isBoss(u), K = llaves(), G = llGrupos(K), pre = llAb(), ext = llAb(true), n = now(), lim = S.rules.llavDays || 1, tot = K.reduce((a, k) => a + llHay(k), 0), cu = revUlt(), fa = revFaltan(), sum = (l) => l.reduce((a, m) => a + m.cant, 0);
  const inv = boss ? `<h2>Agregar llaves al inventario</h2><form id="f-llinv" class="card"><label>Torre o espacio<input id="li-g" name="grupo" required maxlength="60" autocomplete="off" placeholder="Ej.: Torre A, Espacios comunes"></label>
  <b style="font-size:14px">Forma de control</b><div class="opts" id="li-mod"><label><input type="radio" name="modo" id="li-d" value="d" checked> Detallar cada llave</label><label><input type="radio" name="modo" id="li-t" value="t"> Solo el total</label></div>
  <div id="li-uno" style="margin-top:12px"><label>Llaves (una por línea)<textarea id="li-n" name="nombres" required placeholder="Caldera&#10;Piscina&#10;Quincho"></textarea></label></div>
  <div id="li-tot" style="margin-top:12px" hidden><label>Total de llaves<input type="number" id="li-c" name="cant" min="1" max="999" required disabled></label></div>
  <button class="pk">Agregar al inventario</button></form>` : "";
  if (!K.length) return `<h2>Llaves</h2><p class="mut">${boss ? "Aún no hay llaves registradas. Agregue las de cada torre o espacio." : "La jefatura aún no ha registrado el inventario de llaves."}</p>${inv}`;
  const op = G.map(([g, l]) => { const x = l.filter((k) => llHay(k) > 0); return x.length ? `<optgroup label="${esc(g)}">${x.map((k) => `<option value="${k.id}">${k.n ? esc(k.n) : "Otra llave de " + esc(g)}</option>`).join("")}</optgroup>` : ""; }).join("");
  const mov = (m) => { const d = Math.floor((n - m.ts) / D); return `<div class="card ${m.ext ? "al r" : ""}"><div class="item"><div><b>${esc(llMovNom(m))}</b> ${m.ext ? '<span class="badge r">Extraviada</span>' : `<span class="badge ${d >= lim ? "y" : ""}">${d < 1 ? fmtH((n - m.ts) / H) : pl(d, "día", "días")}</span>`}<br>${m.ext ? "" : `${esc(m.who)}${m.dep ? " · " + esc(llDep(m.dep)) : ""}<br>`}<small>${m.ext ? "Registró" : "Entregó"} ${esc(m.by)} el ${dt(m.ts)}${m.nota ? "<br>" + esc(m.nota) : ""}</small></div></div>
  <div class="btns" style="margin-top:10px"><button type="button" class="${m.ext ? "ghost" : ""}" data-a="llfin" data-id="${m.id}">${m.ext ? "Encontrada o repuesta" : "Registrar devolución"}</button>${m.ext ? "" : `<button type="button" class="ghost" data-a="llper" data-id="${m.id}">Extraviada</button>`}</div></div>`; };
  const H2 = S.llmov.filter((m) => m.end && llav(m.key)).sort((a, b) => b.end - a.end).slice(0, 40), RV = [...S.revs].reverse().filter((x) => x.det.some((i) => i.t === "l")).slice(0, 20), rc = revCampos();
  return `<h2>Llaves</h2><div class="big"><div><b>${tot}</b>En conserjería</div><div><b>${sum(pre)}</b>En préstamo</div><div class="${ext.length ? "hot" : ""}"><b>${sum(ext)}</b>${sum(ext) === 1 ? "Extraviada" : "Extraviadas"}</div></div>
  ${fa.length ? `<div class="card al r" style="margin-top:12px"><b>No se encontró en la última revisión</b><br>${esc(fa.join(", "))}<br><small>${dt(cu.ts)} · ${esc(cu.by)}</small></div>` : ""}
  <h2>En préstamo (${pre.length})</h2>${pre.map(mov).join("") || '<p class="mut">No hay llaves en préstamo.</p>'}${ext.length ? `<h2>Extraviadas (${ext.length})</h2>${ext.map(mov).join("")}` : ""}
  <h2>Registrar salida de una llave</h2><div class="seg" style="margin:0 0 12px">${[["", "Préstamo"], ["1", "Extravío"]].map(([k, t]) => `<button type="button" data-a="lltipo" data-v="${k}" aria-current="${llExt === !!k}">${t}</button>`).join("")}</div>
  <form id="f-llmov" class="card"><label>Llave<select id="lm-key" name="key" required><option value="">Seleccione una llave</option>${op}</select></label>
  <div id="lm-tot" class="row" hidden><label>Identificación de la llave<input id="lm-cual" name="cual" required disabled maxlength="80" autocomplete="off" placeholder="Ej.: copia depto. 304"></label><label>Cantidad<input type="number" id="lm-cant" name="cant" min="1" value="1" required disabled></label></div>
  ${llExt ? `<label>Qué ocurrió<textarea id="lm-que" name="nota" required maxlength="300"></textarea></label>` : `<div class="row"><label>Quién la recibe<input id="lm-quien" name="quien" required maxlength="80" autocomplete="off" autocapitalize="words"></label><label>Departamento, empresa o área<input id="lm-dep" name="depto" required maxlength="60" autocomplete="off"></label></div><label>Observación (opcional)<input id="lm-obs" name="nota" maxlength="200"></label>`}
  <button class="pk">${llExt ? "Registrar extravío" : "Registrar préstamo"}</button></form>
  <h2>Inventario</h2>${G.map(([g, l]) => { const hay = l.reduce((a, k) => a + llHay(k), 0), to = l.reduce((a, k) => a + k.cant, 0); return `<details class="card fila"><summary><span><b>${esc(g)}</b><small>${hay} de ${to} en conserjería</small></span></summary>${l.map((k) => { const m = k.n && S.llmov.find((x) => x.key === k.id && !x.end), q = boss ? `<button type="button" class="ghost mini" data-a="llq" data-id="${k.id}" aria-label="Quitar ${esc(k.n || "el total de " + g)}">Quitar</button>` : "";
    return k.n ? `<div class="item linea"><span>${esc(k.n)} <span class="badge ${m ? (m.ext ? "r" : "y") : "g"}">${m ? (m.ext ? "Extraviada" : "En préstamo") : "En conserjería"}</span></span>${q}</div>` : `<div class="item linea"><span>Control por total: ${llHay(k)} de ${k.cant}</span>${q}</div>${boss ? `<form class="llct ret" data-id="${k.id}"><input type="number" name="cant" id="lc-${k.id}" min="1" max="999" required aria-label="Total de llaves de ${esc(g)}" value="${k.cant}"><button>Cambiar total</button></form>` : ""}`; }).join("")}</details>`; }).join("")}${inv}
  <h2>Revisiones</h2><p class="mut" style="margin-top:-4px">Se realizan al registrar el relevo, en Turno.</p><details class="card fila"><summary><span><b>Realizar una revisión ahora</b><small>Fuera del cambio de turno</small></span></summary><form id="f-rev" style="margin-top:12px">${rc}<button class="pk">Guardar revisión</button></form></details>
  ${RV.length ? `<details class="card fila"><summary><span><b>Revisiones anteriores</b><small>${RV.length === 20 ? "Últimas 20" : pl(RV.length, "revisión", "revisiones")}</small></span></summary>${RV.map((x) => `<p class="linea"><b>${dt(x.ts)}</b> · ${esc(x.by)}${revMal(x).length ? ' <span class="badge r">Con faltantes</span>' : ""}<br><small>${esc(revTxt(x))}</small></p>`).join("")}</details>` : ""}
  <h2>Historial</h2>${H2.length ? `<details class="card fila"><summary><span><b>${pl(H2.length, "movimiento cerrado", "movimientos cerrados")}</b><small>Últimos 60 días</small></span></summary>${H2.map((m) => `<p class="linea"><b>${esc(llMovNom(m))}</b><br><small>${m.ext ? `Extraviada el ${dt(m.ts)}<br>Encontrada o repuesta el ${dt(m.end)} · ${esc(m.endBy)}` : `${esc(m.who)}${m.dep ? " · " + esc(llDep(m.dep)) : ""} · desde el ${dt(m.ts)}<br>${m.perd ? "No devuelta: extraviada el" : "Devuelta el"} ${dt(m.end)} · ${m.perd ? "registró" : "recibió"} ${esc(m.endBy)}`}</small></p>`).join("")}</details>` : '<p class="mut">Sin movimientos cerrados.</p>'}`;
},
nov() {
  const l = [...S.news].sort((a, b) => b.ts - a.ts).slice(0, 30);
  return `<h2>Registrar novedad</h2>
  <form id="f-nov" class="card"><div class="row">
  <label>Tipo<select id="n-type" name="type">${TIPOS_NOV.map((e) => `<option>${e}</option>`).join("")}</select></label>
  <label>Depto. (si aplica)<input id="n-dep" name="depto"></label></div>
  <label>Descripción<textarea id="n-desc" name="desc" required></textarea></label>
  <label>Acción realizada<input id="n-acc" name="accion"></label>
  ${photoField("n-foto")}
  <div class="chk"><label><input type="checkbox" id="n-open" name="open"> Dejar abierta para el siguiente turno</label></div><br>
  <button class="pk">Guardar novedad</button></form>
  <h2>Últimas novedades</h2>
  ${l.map((x) => `<div class="card ${x.open ? "al" : ""}"><div class="item"><div><b>${esc(x.type)}</b>${x.depto ? " · depto. " + esc(x.depto) : ""} ${x.open ? '<span class="badge y">Abierta</span>' : ""}<br>${esc(x.desc)}${x.accion ? `<br><small>Acción: ${esc(x.accion)}</small>` : ""}<br><small>${ava(x.userId)}${dt(x.ts)} · ${esc(x.by)}</small>${thumbs(x.photos)}</div>${x.open ? `<button type="button" class="ghost" data-a="nclose" data-id="${x.id}">Cerrar</button>` : ""}</div></div>`).join("") || '<p class="mut">Sin novedades.</p>'}`;
},
rec() {
  const l = [...S.recados].sort((a, b) => a.done - b.done || b.ts - a.ts);
  return `<h2>Nuevo recado</h2>
  <form id="f-rec" class="card"><label>Para (persona o departamento)<input id="r-para" name="para" required></label>
  <label>Recado<textarea id="r-desc" name="desc" required></textarea></label><button class="pk">Guardar recado</button></form>
  <h2>Recados</h2>${l.map((x) => `<div class="card item"><div><b>${esc(x.para)}</b> ${x.done ? '<span class="badge">Entregado</span>' : '<span class="badge y">Pendiente</span>'}<br>${esc(x.desc)}<br><small>${dt(x.ts)} · ${esc(x.by)}</small></div>${x.done ? "" : `<button type="button" class="ghost" data-a="rdone" data-id="${x.id}">Entregado</button>`}</div>`).join("") || '<p class="mut">Sin recados.</p>'}`;
},
al() {
  const a = alerts(), r = a.filter((x) => x.lv === "r").length;
  return `<h2>Alertas activas</h2>
  <div class="big"><div class="hot"><b>${r}</b>Graves</div><div><b>${a.length - r}</b>Para revisar</div></div><br>
  ${a.map((x) => `<div class="card al ${x.lv}"><small>${esc(x.cat)}</small><br><b>${esc(x.t)}</b><br><small>${esc(x.s)}</small></div>`).join("") || '<p class="mut">No hay alertas pendientes.</p>'}
  <p class="mut">${activa("paq") || activa("est") ? "Reglas actuales: " + [activa("paq") ? `paquetes ${S.rules.pkgWarn} días aviso y ${S.rules.pkgMax} días máximo` : "", activa("est") ? `visitas hasta ${S.rules.visitHours} h · patente repetida ${S.rules.plateRepeat} veces en ${S.rules.plateDays} días` : ""].filter(Boolean).join(" · ") + "." : ""}</p>`;
},
inf() {
  const d = idate || ymd(now());
  if (!DAY || DAY.d !== d) { loadDay(d).then(render).catch((e) => toast("No se pudo cargar el informe: " + e.message)); return '<p class="load">Cargando informe…</p>'; }
  const I = DAY, pin = I.pkgs.filter((p) => p.in && ymd(p.in) === d), pout = I.pkgs.filter((p) => p.out && ymd(p.out) === d);
  return `<h2>Informe diario de turno</h2>
  <div class="item"><label style="flex:1 1 200px">Día<input type="date" id="i-date" value="${d}"></label><button type="button" data-a="copy" style="margin-top:8px">Copiar informe</button></div>
  <div class="big">${activa("est") ? `<div><b>${I.park.length}</b>Visitas en estacionamiento</div>` : ""}${activa("vis") ? `<div><b>${I.vis.length}</b>Visitas y externos</div>` : ""}${activa("paq") ? `<div><b>${pin.length}</b>Encomiendas recibidas</div><div><b>${pout.length}</b>Encomiendas entregadas</div>` : ""}<div><b>${I.news.length}</b>Novedades</div>${activa("per") ? `<div><b>${I.reps.length}</b>Reportes del personal</div>` : ""}<div class="hot"><b>${alerts().length}</b>Alertas activas ahora</div></div>
  <h2>Turnos</h2>${I.shifts.map((s) => `<div class="card"><b>${hm(s.start)}</b> · Recibió ${esc(s.recibe)}, entregó ${esc(s.entrega)}<br><small>Guardias: ${esc(s.guards)} · Equipos: ${esc(s.equipos)}${s.obs ? " · " + esc(s.obs) : ""}</small></div>`).join("") || '<p class="mut">Sin relevos este día.</p>'}
  <h2>Novedades</h2>${I.news.map((x) => `<div class="card"><b>${hm(x.ts)} · ${esc(x.type)}</b>${x.depto ? " · depto. " + esc(x.depto) : ""} ${x.open ? '<span class="badge y">Abierta</span>' : ""}<br>${esc(x.desc)}${x.accion ? `<br><small>Acción: ${esc(x.accion)}</small>` : ""}<br><small>${esc(x.by)}</small>${thumbs(x.photos)}</div>`).join("") || '<p class="mut">Sin novedades.</p>'}
  ${activa("est") ? `<h2>Estacionamientos de visita</h2>${I.park.length ? `<details class="card fila"><summary><span><b>${pl(I.park.length, "vehículo de visita", "vehículos de visita")}</b><small>Toque para ver patentes y horarios</small></span></summary><table class="stack"><thead><tr><th>Patente</th><th>Lugar</th><th>Depto.</th><th>Llegada</th><th>Salida</th><th>Método</th></tr></thead><tbody>${I.park.map((v) => `<tr><td><b>${esc(v.plate)}</b></td><td>${esc(v.spot)}</td><td>${esc(v.depto)}</td><td>${hm(v.in)}</td><td>${v.out ? dt(v.out) : "Permanece dentro"}</td><td>${esc(v.metodo || "—")}</td></tr>`).join("")}</tbody></table></details>` : '<p class="mut">Sin vehículos de visita este día.</p>'}` : ""}
  ${activa("vis") ? `<h2>Visitas y externos</h2>${I.vis.length ? `<details class="card fila"><summary><span><b>${pl(I.vis.length, "persona registrada", "personas registradas")}</b><small>Toque para ver nombres y horarios</small></span></summary><table class="stack"><thead><tr><th>Entrada</th><th>Nombre</th><th>Viene a</th><th>RUT o pasaporte</th><th>Registró</th></tr></thead><tbody>${I.vis.map((v) => `<tr><td>${hm(v.in)}</td><td><b>${esc(v.name)}</b></td><td>${v.trab ? `${esc(v.trab)} en ${esc(v.depto)}<br><small>${v.out ? "Salió " + dt(v.out) : "Sin salida marcada"}</small>` : "Depto. " + esc(v.depto)}</td><td>${esc(v.rut || "—")}</td><td>${esc(v.by)}</td></tr>`).join("")}</tbody></table></details>` : '<p class="mut">Sin registros este día.</p>'}` : ""}
  ${activa("paq") ? `<h2>Encomiendas</h2>${[...pin.map((p) => `<div class="card">Recibida ${hm(p.in)} · <b>Depto. ${esc(p.depto)}</b> · ${esc(p.empresa)} · ${esc(p.loc)}</div>`), ...pout.map((p) => `<div class="card">Entregada ${hm(p.out)} · <b>Depto. ${esc(p.depto)}</b> · retiró ${esc(p.who)}</div>`)].join("") || '<p class="mut">Sin movimiento.</p>'}` : ""}
  ${activa("enc") ? `<h2>Encargos</h2>${I.encs.map((x) => `<div class="card"><b>${esc(x.que)}</b> para ${esc(x.para)}${x.dep ? " · " + esc(llDep(x.dep)) : ""} ${x.out ? "" : '<span class="badge y">Por entregar</span>'}<br><small>Dejó ${esc(x.deja)} el ${dt(x.in)} · ${esc(x.loc)}${x.out ? `<br>Retiró ${esc(x.who)} el ${dt(x.out)} · entregó ${esc(x.outBy)}` : ""}</small></div>`).join("") || '<p class="mut">Sin movimiento.</p>'}` : ""}
  ${activa("llav") ? `<h2>Llaves</h2>${I.lmov.map((m) => `<div class="card"><b>${esc(llMovNom(m))}</b> ${m.ext ? `<span class="badge ${m.end ? "" : "r"}">${m.end ? "Encontrada o repuesta" : "Extraviada"}</span>` : m.end ? "" : '<span class="badge y">En préstamo</span>'}<br><small>${m.ext ? "Extravío registrado" : `Prestada a ${esc(m.who)}${m.dep ? " · " + esc(llDep(m.dep)) : ""}`} el ${dt(m.ts)} · ${esc(m.by)}${m.end ? `<br>${m.ext ? "Resuelto" : m.perd ? "No devuelta" : "Devuelta"} el ${dt(m.end)} · ${esc(m.endBy)}` : ""}</small></div>`).join("") || '<p class="mut">Sin préstamos ni extravíos este día.</p>'}` : ""}
  ${I.revs.length ? `<h2>Revisiones del cambio de turno</h2>${I.revs.map((x) => `<div class="card ${revMal(x).length ? "al r" : ""}"><b>${hm(x.ts)}</b> · ${esc(x.by)}<br>${esc(revTxt(x))}</div>`).join("")}` : ""}
  ${activa("rec") ? `<h2>Recados</h2>${I.rec.map((x) => `<div class="card"><b>${esc(x.para)}</b>: ${esc(x.desc)} ${x.done ? "" : '<span class="badge y">Pendiente</span>'}</div>`).join("") || '<p class="mut">Sin recados.</p>'}` : ""}
  ${I.tar.length ? `<h2>Otras tareas respondidas</h2><div class="card">${I.tar.map((x) => jobHTML({ ...x, est: x.estado, fin: x.byTs, por: x.byId })).join("")}</div>` : ""}
  ${activa("per") ? `<h2>Reportes del personal</h2>${I.reps.map(repFila).join("") || '<p class="mut">Nadie envió reporte este día.</p>'}` : ""}
  ${activa("est") ? `<h2>Registros de estacionamientos de visita</h2>${I.rondas.map((r) => rondaFila(r)).join("") || '<p class="mut">Sin registros este día.</p>'}` : ""}
  ${activa("perm") ? `<h2>Permisos</h2>${I.perm.map((p) => permCard(p)).join("") || '<p class="mut">Sin solicitudes este día.</p>'}` : ""}
  <textarea id="i-copy" hidden readonly></textarea>`;
},
ayuda: vAyuda,
perfil() {
  const u = me(), s = S.shifts[S.shifts.length - 1], n = misTar(u).length, pp = S.permisos.filter((p) => p.userId === u.id && p.estado === "pendiente").length, L = [], cc = activa("cumple"), fo = S.fichas && conFichas() && u.role !== "externo";
  const ver = (k) => `<button type="button" class="ghost" data-a="tab" data-t="${k}">Ver</button>`;
  if (isTurno(u) && s && s.recibe === u.name && now() - s.start < 16 * H) L.push(["Mi turno", `Desde las ${hm(s.start)} · transcurrido: ${fmtH((now() - s.start) / H)}`]);
  if (u.ingreso) L.push(["Tiempo en el condominio", `${tiempoTxt(u.ingreso)}<br><small>Desde el ${fLarga(u.ingreso)}</small>`]);
  if (u.vence) L.push(["Mi acceso", `Hasta el ${fLarga(u.vence)}`]);
  if (S.tareas && activa("tar")) L.push(["Mis tareas", n ? pl(n, "pendiente", "pendientes") : "Sin pendientes", ver("tar")]);
  if (!isBoss(u) && u.role !== "externo" && activa("perm")) L.push(["Mis permisos", pp ? pl(pp, "esperando respuesta", "esperando respuesta") : "Ninguno pendiente", ver("perm")]);
  return `<h2>Mi perfil</h2><div class="card pers">${ava(u.id, 2)}<div><b class="h">${esc(u.name)}</b><br>${ROLES[u.role]}${areaTxt(u)}${u.empresa ? " · " + esc(u.empresa) : ""}<br><small>Usuario: ${esc(u.user)}</small></div></div>
  ${L.length ? `<div class="card datos">${L.map(([a, b, c]) => `<div><span><small>${a}</small><br>${b}</span>${c || ""}</div>`).join("")}</div>` : ""}
  ${fo ? `<h2>${activa("foto") ? (cc ? "Mi foto y mi cumpleaños" : "Mi foto") : "Mi cumpleaños"}</h2><div class="card">${fichaForm(u)}<p class="mut" style="margin:14px 0 0">Es voluntario. Lo ven el equipo y la jefatura, no los residentes ni el personal externo.${cc ? " Del cumpleaños se guarda el día y el mes, sin el año." : ""}</p></div>
  <button type="button" class="ghost" data-a="tab" data-t="eq" style="width:100%">Ver al equipo</button>` : ""}`;
},
tar() {
  if (!S.tareas) return '<h2>Tareas</h2><p class="mut">Para usar estas funciones, ejecute la actualización 9 en Supabase.</p>';
  const u = me(), boss = isBoss(u), eq = equipo(u), asigna = boss || eq.length > 0, mias = misTar(u), pen = asigna ? S.tareas.filter((x) => x.estado === "pendiente" && (boss || eq.some((p) => p.id === x.to))).sort((a, b) => (a.vence || "9").localeCompare(b.vence || "9") || a.ts - b.ts) : [], ya = S.tareas.filter((x) => x.estado !== "pendiente").sort((a, b) => b.byTs - a.byTs).slice(0, 40);
  const op = (boss ? S.users.filter((x) => x.activo && x.id !== u.id) : eq).map((x) => `<option value="${x.id}">${esc(x.name)} (${x.area ? esc(x.area) : ROLES[x.role]})</option>`).join("");
  const form = `<h2>${asigna ? "Asignar una tarea" : "Agregar una tarea personal"}</h2><form id="f-tar" class="card">
  ${asigna ? frecSel("ta-frec", frecuentes(boss ? null : [u.id, ...eq.map((x) => x.id)])) : ""}
  ${asigna ? `<label>Responsable<select id="ta-para" name="para">${boss ? '<option value="conserjeria">Conserjes y guardias</option><option value="personal">Personal de áreas</option>' : ""}${op}<option value="${u.id}">Para mí</option></select></label>` : ""}
  <label>Descripción de la tarea<textarea id="ta-que" name="que" required maxlength="400"></textarea></label>
  <label>Plazo (opcional)<input type="date" id="ta-vence" name="vence" min="${ymd(now())}"></label>
  ${asigna ? '<div class="chk"><label><input type="checkbox" id="ta-foto" name="foto"> Solicitar una foto del resultado</label></div><br>' : ""}
  <button class="pk">${asigna ? "Asignar tarea" : "Guardar tarea"}</button><p class="mut" style="margin:12px 0 0">${boss ? "Si es para un equipo, basta con que una persona la haga." : "La jefatura también la puede ver."}</p></form>`;
  const mi = mias.length || !boss ? `<h2>Mis tareas pendientes (${mias.length})</h2>${mias.map(tarCard).join("") || '<p class="mut">No tiene tareas pendientes.</p>'}` : "";
  return `${mi}${form}${asigna ? `<h2>Pendientes de ${boss ? "todos" : "mi equipo"} (${pen.length})</h2>${pen.length ? tarTabla(pen) : '<p class="mut">No hay tareas pendientes.</p>'}` : ""}
  <h2>Tareas respondidas</h2>${ya.length ? tarTabla(ya) : '<p class="mut">Todavía ninguna.</p>'}${boss ? '<button type="button" class="ghost" data-a="this" style="width:100%">Ver historial de tareas</button>' : ""}`;
},
eq() {
  if (!S.fichas) return '<h2>Equipo</h2><p class="mut">Para usar esta función, ejecute la actualización 8 en Supabase.</p>';
  const u = me(), l = S.users.filter((x) => x.activo && x.role !== "externo"), cc = activa("cumple"), cf = activa("foto");
  return `<h2>Equipo (${l.length})</h2>${l.map((x) => { const c = ficha(x.id).cumple; return `<div class="card"><div class="pers">${ava(x.id, 1)}<div><b>${esc(x.name)}</b><br><small>${ROLES[x.role]}${x.area ? " · " + esc(x.area) : ""}${cc && c ? `<br>Cumpleaños: ${cumTxt(c)}${faltan(c) ? "" : " <b>(hoy)</b>"}` : ""}</small></div></div>${u.role === "admin" && x.id !== cur ? `<details class="pwd"><summary>Editar ${cf && cc ? "foto y cumpleaños" : cf ? "foto" : "cumpleaños"}</summary><div style="margin-top:10px">${fichaForm(x)}</div></details>` : ""}</div>`; }).join("")}`;
},
rondas() { return (rondaVer ? "" : vFlujo()) + vRondas(); },
per() {
  const dias = {}; [...S.reports].sort((a, b) => b.ts - a.ts).forEach((r) => (dias[ymd(r.ts)] = dias[ymd(r.ts)] || []).push(r));
  return `<h2>Reportes del personal</h2><p class="mut" style="margin-top:-4px">Últimos 30 días. Toque un nombre para ver el detalle.</p>${Object.entries(dias).map(([d, l]) => `<h3 class="dia">${d === ymd(now()) ? "Hoy" : fdate(d)} <small>${pl(l.length, "reporte", "reportes")}</small></h3>${l.map(repFila).join("")}`).join("") || '<p class="mut">Aún no hay reportes.</p>'}`;
},
rep() {
  const u = me(), tasks = S.areas[u.area] || [], hoy = S.reports.some((r) => r.userId === u.id && ymd(r.ts) === ymd(now())), l = delReporte(u), jor = jornada(u);
  return `${jor}<h2>Reporte final del día${jor ? "" : " · " + esc(u.area || "")}</h2>${hoy ? `<p class="mut">Ya envió un reporte hoy. Puede enviar otro${jor ? ": solo incluirá los trabajos nuevos" : " si realizó más tareas"}.</p>` : ""}
  <form id="f-rep" class="card"><b>Rutina del área</b><div class="chk">${tasks.map((t, i) => `<label><input type="checkbox" id="rt-${i}" name="t${i}"> <span>${esc(t)}</span></label><select class="mot" id="rm-${i}" name="m${i}" data-i="${i}" aria-label="Motivo: ${esc(t)}" hidden><option value="">¿Por qué no se realizó?</option>${MOTIVOS.map((m) => `<option>${m}</option>`).join("")}</select>`).join("") || '<p class="mut">El administrador aún no ha cargado tareas para su área.</p>'}</div><br>
  ${incluye(l)}
  <label>Otras tareas<input id="r-extra" name="extra" placeholder="Otra tarea realizada"></label>
  <label>Observaciones para la jefatura<textarea id="r-obs" name="obs" placeholder="Pendientes, materiales requeridos y observaciones"></textarea></label>
  ${fotosRep("r-antes", "r-foto")}
  <button class="pk" style="width:100%;margin-top:12px">Enviar reporte final a la jefatura</button></form>`;
},
trab() {
  const u = me(), l = delReporte(u), jor = jornada(u), h = l.some((x) => x.estado !== "pendiente");
  return `${jor}<h2>${jor ? "Reporte final del día" : `Reportar trabajo${u.empresa ? " · " + esc(u.empresa) : ""}`}</h2><p class="mut" style="margin-top:-4px">Informe a la jefatura qué trabajo realizó hoy en el condominio.</p>
  <form id="f-trab" class="card">${incluye(l)}
  <label>Lugar de trabajo<input id="t-lugar" name="lugar" required placeholder="Ej.: ascensor torre B"></label>
  <label>${h ? "Otros trabajos (opcional)" : "Trabajo realizado"}<textarea id="t-hecho" name="hecho"${h ? "" : " required"} placeholder="Ej.: cambié la bomba 2 y probé la presión"></textarea></label>
  <label>Pendientes<textarea id="t-pend" name="pend" placeholder="Ej.: falta un repuesto, vuelvo el martes"></textarea></label>
  ${jor ? fotosRep("t-antes", "t-foto") : antesDespues("t-antes", "t-foto")}
  <button class="pk" style="width:100%;margin-top:12px">Enviar ${jor ? "reporte final " : ""}a la jefatura</button></form>`;
},
hist() {
  const u = me(), o = (a, b) => b.ts - a.ts, l = S.reports.filter((r) => r.userId === cur).sort(o), eq = equipo(u).map((x) => x.id), q2 = S.reports.filter((r) => eq.includes(r.userId)).sort(o);
  return `<h2>Mis reportes enviados</h2>${l.map(repCard).join("") || '<p class="mut">Aún no ha enviado reportes.</p>'}${eq.length ? `<h2>Reportes de mi equipo</h2>${q2.map((r) => repFila(r).replace(" · " + hm(r.ts), " · " + dt(r.ts))).join("") || '<p class="mut">Aún no hay reportes.</p>'}` : ""}`;
},
usr() {
  const tabla = (l) => `<table class="stack users"><thead><tr><th>Nombre</th><th>Usuario</th><th>Cargo</th><th>Estado</th></tr></thead><tbody>${l.map((u) => `<tr><td><b>${esc(u.name)}</b></td><td>${esc(u.user)}</td><td>${ROLES[u.role]}${areaTxt(u)}${u.empresa ? " · " + esc(u.empresa) : ""}${u.vence ? `<br><small>${u.vence < ymd(now()) ? "<b>Acceso vencido</b> el" : "Acceso hasta el"} ${fdate(u.vence)}</small>` : ""}</td><td>${u.id === cur ? "<small>Usted</small>" : `Con acceso <button type="button" class="ghost" data-a="uact" data-id="${u.id}" data-v="">Quitar acceso</button>`}
  ${u.id === cur ? "" : `<details class="pwd"><summary>Cambiar cargo</summary><form class="rolf ret" data-id="${u.id}"><select name="role" id="ro-${u.id}">${Object.entries(ROLES).map(([k, v]) => `<option value="${k}"${k === u.role ? " selected" : ""}>${v}</option>`).join("")}</select><span data-solo="personal"${u.role === "personal" ? "" : " hidden"}><select name="area" id="ra-${u.id}"${u.role === "personal" ? "" : " disabled"}><option value="">Área</option>${Object.keys(S.areas).map((a) => `<option${a === u.area ? " selected" : ""}>${esc(a)}</option>`).join("")}</select></span><span data-solo="externo"${u.role === "externo" ? "" : " hidden"}><input name="empresa" id="re-${u.id}" placeholder="Empresa" value="${esc(u.empresa)}"${u.role === "externo" ? "" : " disabled"}><input type="date" name="vence" id="rv-${u.id}" aria-label="Acceso hasta" value="${esc(u.vence)}" required${u.role === "externo" ? "" : " disabled"}></span>${S.conEnc ? `<label class="enc" data-solo="personal externo"${u.role === "personal" || u.role === "externo" ? "" : " hidden"}><input type="checkbox" name="enc" id="rc-${u.id}"${u.enc ? " checked" : ""}> A cargo del equipo de su área o empresa</label>` : ""}<button>Guardar</button></form></details>`}
  ${S.conIngreso ? `<details class="pwd"><summary>Fecha de ingreso${u.ingreso ? ": " + fdate(u.ingreso).replace(/^\S+ /, "") + " " + u.ingreso.slice(0, 4) : ""}</summary><form class="ingf ret" data-id="${u.id}"><input type="date" name="ingreso" id="in-${u.id}" aria-label="Fecha de ingreso" max="${ymd(now())}" value="${u.ingreso}"><button>Guardar</button></form></details>` : ""}
  <details class="pwd"><summary>Cambiar clave</summary><form class="pwdf ret" data-id="${u.id}"><input name="clave" id="pw-${u.id}" type="text" minlength="8" placeholder="Nueva clave (8 o más)" required autocomplete="off"><button>Guardar</button></form></details></td></tr>`).join("")}</tbody></table>`, si = S.users.filter((u) => u.activo), no = S.users.filter((u) => !u.activo);
  return `<h2>Usuarios (${si.length})</h2><p class="mut" style="margin-top:-4px">Solo el administrador ve esta pantalla.</p>${tabla(si)}
  ${no.length ? `<details class="card fila" style="margin-top:16px"><summary><span><b>Personal sin acceso (${no.length})</b><small>No pueden ingresar. Sus registros se mantienen.</small></span></summary>${no.map((x) => `<div class="item"><div><b>${esc(x.name)}</b><br><small>${ROLES[x.role]}${x.area ? " · " + esc(x.area) : ""} · usuario ${esc(x.user)}</small></div><button type="button" class="ghost" data-a="uact" data-id="${x.id}" data-v="1">Devolver acceso</button></div>`).join("")}</details>` : ""}
  <h2>Agregar usuario</h2><form id="f-usr" class="card"><div class="row">
  <label>Nombre y apellido<input id="u-name" name="name" required></label>
  <label>Usuario (sin espacios)<input id="u-user" name="user" required autocapitalize="none" pattern="[a-zA-Z0-9._\\-]{3,30}"></label>
  <label>Clave inicial (8 o más)<input id="u-pass" name="pass" type="text" minlength="8" required autocomplete="off"></label>
  <label>Cargo<select id="u-role" name="role">${Object.entries(ROLES).map(([k, v]) => `<option value="${k}"${k === "guardia" ? " selected" : ""}>${v}</option>`).join("")}</select></label>
  <label data-solo="personal" hidden>Área<select id="u-area" name="area" disabled>${Object.keys(S.areas).map((a) => `<option>${esc(a)}</option>`).join("")}</select></label>
  <label data-solo="externo" hidden>Empresa<input id="u-emp" name="empresa" disabled placeholder="Ej.: Ascensores Sur"></label>
  <label data-solo="externo" hidden>Acceso hasta<input id="u-vence" name="vence" type="date" required disabled></label></div>
  <p class="mut" data-solo="externo" hidden>El personal externo solo puede reportar su trabajo. Su acceso termina al finalizar la fecha indicada.</p>
  <button class="pk">Crear usuario</button></form>
  <p class="mut">Las claves se guardan cifradas. Al quitar un acceso, la persona ya no puede ingresar y sus registros se mantienen con su nombre.</p>
  <p class="mut"><b>Cargos:</b> el conserje y el guardia usan la portería; el personal de áreas (aseo, mantención, jardinería, reciclaje) envía su reporte diario; el personal externo solo reporta el trabajo que vino a hacer, hasta la fecha que se defina.</p>`;
},
reg() {
  const r = S.rules;
  return `<h2>Reglas del condominio</h2><form id="f-reg" class="card"><div class="row">
  <label>Aviso de paquete (días)<input type="number" min="1" id="g-pw" name="pkgWarn" value="${r.pkgWarn}"></label>
  <label>Máximo de paquete (días)<input type="number" min="1" id="g-pm" name="pkgMax" value="${r.pkgMax}"></label>
  <label>Máximo de visita (horas)<input type="number" min="1" id="g-vh" name="visitHours" value="${r.visitHours}"></label>
  <label>Patente repetida (veces)<input type="number" min="2" id="g-pr" name="plateRepeat" value="${r.plateRepeat}"></label>
  <label>Período de repetición (días)<input type="number" min="1" id="g-pd" name="plateDays" value="${r.plateDays}"></label></div>
  <label>Cantidad de estacionamientos de visita (numerados V1, V2, V3…)<input type="number" min="1" max="500" id="g-sp" name="spots" value="${S.spots.length}"></label>
  <label>Patentes de residentes (no pueden usar visitas)<textarea id="g-rp" name="resPlates">${esc(S.residentPlates.join("\n"))}</textarea></label>
  ${Object.keys(S.areas).map((a, i) => `<label>Tareas de ${esc(a)} (una por línea; deje el campo vacío para quitar el área)<textarea id="g-a${i}" name="a${i}">${esc(S.areas[a].join("\n"))}</textarea></label>`).join("")}
  <label>Agregar un área nueva<input id="g-new" name="newArea" placeholder="Por ejemplo: Piscina"></label>
  <button class="pk">Guardar reglas</button></form>`;
}
};

// ---------- Texto para copiar ----------
function infText(d) {
  const I = DAY, L = [`RELEVO · INFORME DIARIO DE TURNO · ${CFG.condominio || ""} · ${d}`, ""];
  L.push("TURNOS"); I.shifts.forEach((s) => L.push(`- ${hm(s.start)} recibió ${s.recibe}, entregó ${s.entrega}. Equipos: ${s.equipos}. ${s.obs || ""}`));
  L.push("", "NOVEDADES"); I.news.forEach((x) => L.push(`- ${hm(x.ts)} ${x.type}${x.depto ? " (depto. " + x.depto + ")" : ""}: ${x.desc}${x.accion ? " / Acción: " + x.accion : ""}${x.open ? " [ABIERTA]" : ""}`));
  if (activa("est")) { L.push("", "ESTACIONAMIENTOS DE VISITA"); I.park.forEach((v) => L.push(`- ${v.plate} en ${v.spot}, depto. ${v.depto}, ${hm(v.in)} a ${v.out ? hm(v.out) : "sigue dentro"}${v.metodo ? " (" + v.metodo + ")" : ""}`)); }
  if (activa("vis")) { L.push("", `VISITAS A PIE: ${I.vis.filter((v) => !v.trab).length} (detalle disponible en Relevo)`, "", "TRABAJOS EXTERNOS"); I.vis.filter((v) => v.trab).forEach((v) => L.push("- " + trabTxt(v))); }
  if (activa("paq")) { L.push("", "ENCOMIENDAS"); I.pkgs.forEach((p) => { if (p.in && ymd(p.in) === d) L.push(`- Recibida: depto. ${p.depto}, ${p.empresa}, ${p.loc}`); if (p.out && ymd(p.out) === d) L.push(`- Entregada: depto. ${p.depto}, retiró ${p.who}`); }); }
  const ese = (t) => t && ymd(t) === d;
  if (activa("enc")) { L.push("", "ENCARGOS"); I.encs.forEach((x) => { if (ese(x.in)) L.push(`- ${hm(x.in)} recibido: ${encNom(x)}, ${x.loc}`); if (ese(x.out)) L.push(`- ${hm(x.out)} entregado: ${encNom(x)}`); }); }
  if (activa("llav")) { L.push("", "LLAVES"); I.lmov.forEach((m) => { if (ese(m.ts)) L.push(`- ${hm(m.ts)} ${m.ext ? "extravío" : "préstamo"}: ${llMovNom(m)}${m.dep ? ", " + llDep(m.dep) : ""}`); if (ese(m.end) && !m.perd) L.push(`- ${hm(m.end)} ${m.ext ? "encontrada o repuesta" : "devolución"}: ${llMovNom(m)}`); }); }
  if (I.revs.length) { L.push("", "REVISIONES DEL CAMBIO DE TURNO"); I.revs.forEach((x) => L.push(`- ${hm(x.ts)} ${revTxt(x)}`)); }
  if (I.tar.length) { L.push("", "OTRAS TAREAS RESPONDIDAS"); I.tar.forEach((x) => L.push("- " + jobTxt({ ...x, est: x.estado, fin: x.byTs, por: x.byId }))); }
  if (activa("per")) { L.push("", "REPORTES DEL PERSONAL"); I.reps.forEach((r) => {
    const ext = r.empresa || r.lugar, si = r.tasks.filter((t) => t[1]).map((t) => t[0]), no = r.tasks.filter((t) => !t[1] && t[2]).map((t) => `${t[0]} (${t[2].toLowerCase()})`), p = (x) => x.replace(/[.\s]+$/, "");
    L.push(`- ${r.name} (${ext ? r.empresa || "externo" : r.area})${ext ? `, trabajo externo${r.lugar ? " en " + r.lugar : ""}` : ""}: ` + [[...si, ...(r.extra ? [p(r.extra)] : [])].join(", "), no.length ? "No realizado: " + no.join(", ") : "", r.jobs.length ? "Trabajos: " + r.jobs.map(jobTxt).join("; ") : "", r.obs ? (ext ? "Pendiente: " : "Obs.: ") + p(r.obs) : "", nFotos(r) ? "Fotos: " + nFotos(r) : ""].filter(Boolean).join(". "));
  }); }
  if (activa("est")) { L.push("", "REGISTROS DE ESTACIONAMIENTOS DE VISITA"); I.rondas.forEach((r) => { const pr = r.found.filter((i) => !i.e.some((x) => x[0] === "g")).length; L.push(`- ${hm(r.ts)} ${r.by}: ${pl(r.found.length, "vehículo", "vehículos")}, ${pr} con observaciones, ${pl(r.missing.length, "registrado no encontrado", "registrados no encontrados")}`); }); }
  if (activa("perm")) { L.push("", "PERMISOS"); I.perm.forEach((p) => L.push(`- ${p.name}: ${p.tipo} para el ${fdate(p.desde)} (${ST[p.estado][1]})`)); }
  L.push("", "ALERTAS ACTIVAS"); alerts().forEach((a) => L.push(`- [${a.lv === "r" ? "GRAVE" : "REVISAR"}] ${a.t}`));
  return L.join("\n");
}

// ---------- Dibujar ----------
function chrome() {
  const u = me(); if (!u) return;
  const tb = tabsDe(u);
  document.documentElement.toggleAttribute("data-big", big); $("#bigb").textContent = big ? "Letra normal" : "Letra grande";
  $("#who").innerHTML = `${ava(u.id)}<span>${esc(u.name)} · ${ROLES[u.role]}${u.area ? " · " + esc(u.area) : ""}</span>`;
  const a = alerts(), r = a.filter((x) => x.lv === "r").length, un = unread(u).length, pp = isBoss(u) ? pendPerm().length : 0, st = $("#strip");
  const cnt = { avisos: un, perm: pp, al: isCons(u) ? a.length : 0, tar: misTar(u).length, per: repNuevos(u) };
  const ba = BARRA[u.role]; cnt.inicio = Object.keys(cnt).filter((k) => k !== "per").reduce((n, k) => n + (ba.includes(k) ? 0 : cnt[k]), 0);
  $("#tabs").innerHTML = tb.map(([k, l]) => `<button type="button" class="${ba.includes(k) ? "bar" : ""}" data-a="tab" data-t="${k}" aria-current="${k === tab}">${ico(k)}<span class="lg">${l}</span><span class="co">${CORTO[k] || l}</span>${cnt[k] ? `<span class="cnt${k === "inicio" ? " solo" : ""}">${cnt[k]}</span>` : ""}</button>`).join("");
  const parts = [], go = [];
  if (un) { parts.push(`${un} ${un > 1 ? "mensajes sin leer" : "mensaje sin leer"}`); go.push("avisos"); }
  if (pp) { parts.push(`${pp} ${pp > 1 ? "permisos por responder" : "permiso por responder"}`); go.push("perm"); }
  if (isCons(u) && a.length) { parts.push(`${pl(a.length, "alerta", "alertas")}${r ? ` (${pl(r, "grave", "graves")})` : ""}`); go.push("al"); }
  const g = go.find((k) => k !== tab);
  if (g && tab !== "inicio") { st.style.display = "block"; st.dataset.t = g; st.textContent = parts.join(" · ") + " · Ver"; } else st.style.display = "none";
}
// Lo que alguien escribió y aún no envía se conserva al cambiar de pantalla, al actualizar o si falla el guardado.
// Vive solo en la memoria: se borra al enviar, al salir o al cerrar la app.
const BORR = ["f-turno", "f-est", "f-vis", "f-paq", "f-nov", "f-rec", "f-rep", "f-trab", "f-av", "f-perm", "f-tar", "f-job", "f-enc", "f-llmov", "f-llinv", "f-rev"];
const campos = () => BORR.flatMap((id) => { const f = $("#main #" + id); return f ? [...f.elements].filter((e) => e.id && e.type !== "file" && e.type !== "submit") : []; });
const marca = (e) => e.type === "checkbox" || e.type === "radio";
function guardaBorr() {
  campos().forEach((e) => {
    const cambio = marca(e) ? e.checked !== e.defaultChecked : e.options ? e.selectedIndex !== Math.max(0, [...e.options].findIndex((o) => o.defaultSelected)) : e.value !== e.defaultValue;
    if (cambio) borr[e.id] = marca(e) ? e.checked : e.value; else delete borr[e.id];
  });
}
function poneBorr() {
  campos().forEach((e) => { if (e.id in borr) { if (marca(e)) e.checked = borr[e.id]; else e.value = borr[e.id]; if (e.id === "e-hora" || e.id === "v-hora") e.dataset.t = "1"; } });
  if ($("#e-pat")) { $("#e-warn").innerHTML = plateCheck($("#e-pat").value); spotMsg(); }
  document.querySelectorAll("#main [data-ph]").forEach((i) => verPend(i.dataset.ph));
  motivos(); llSync(); document.querySelectorAll("#main [data-rt]").forEach(revTotal);
}
function limpia(f) { f.reset(); f.querySelectorAll("[data-ph]").forEach((i) => { pend[i.dataset.ph] = []; }); guardaAntes(); }
function render() {
  const u = me();
  if (!u) { $("#login").style.display = ""; $("#app").style.display = "none"; $("#inst-login").innerHTML = instHTML(); return; }
  $("#login").style.display = "none"; $("#app").style.display = "block";
  if (!tabsDe(u).some((t) => t[0] === tab)) tab = "inicio";
  if (tab === "per" && S.reports.length) { try { localStorage.setItem(VK(), Math.max(...S.reports.map((r) => r.ts))); } catch (e) {} }
  chrome();
  guardaBorr();
  $("#main").innerHTML = V[tab]();
  poneBorr();
  fillPhotos();
}

// ---------- Acciones ----------
// Sin fn, solo actualiza los datos.
async function act(fn, msg) {
  const f = envio; envio = null;
  if (busy) return; busy = true; document.body.classList.add("busy");
  let hecho = false; const sigue = lento(fn ? "Guardando…" : "Actualizando…");
  try { if (fn) { await fn(); hecho = true; envios = {}; if (f) limpia(f); sigue(); toast(msg, 60); } await load(); sigue(); toast(msg); }
  catch (e) {
    sigue(); const aqui = f ? " El texto ingresado se conserva." : "";
    if (hecho) toast("Se guardó, pero no se pudo actualizar la pantalla. " + (sinRed(e) || lenta(e) ? "Revise su conexión a internet." : e.message || e), 6);
    else if (lenta(e)) toast(fn ? `La conexión está muy lenta y no fue posible confirmar el guardado.${aqui} Intente de nuevo: el registro no se duplicará.` : "La conexión está muy lenta. Intente de nuevo.", 8);
    else if (sinRed(e)) toast(fn ? "Sin conexión a internet: no se guardó." + (aqui || " Intente de nuevo.") : "Sin conexión a internet. Intente de nuevo.", 6);
    else if (e.code === "PGRST204") toast("Para usar esta función, ejecute la actualización 11 en Supabase.", 6);
    else toast((fn ? "No se pudo guardar: " : "No se pudo actualizar: ") + (e.message || e), 6);
  }
  finally { busy = false; document.body.classList.remove("busy"); if (hecho || !fn) render(); }
}
// Avisa si algo demora, para que la pantalla opaca no parezca pegada. Devuelve cómo dejar de avisar.
function lento(m) {
  const a = [setTimeout(() => toast(m, 60), 500), setTimeout(() => toast(m + " La conexión está lenta. Espere un momento.", 60), 6000)];
  return () => a.forEach(clearTimeout);
}
async function fn(body) {
  if (CFG.demo) throw new Error("en la demostración no se agregan ni se quitan usuarios. Esta función está disponible en la versión contratada.");
  const { error } = await sb.functions.invoke("gestionar-usuarios", { body });
  if (error) { let m = error.message; try { m = (await error.context.json()).error || m; } catch (e) {} throw new Error(m); }
}
const fd = (f) => Object.fromEntries(new FormData(f));
const reglas = (c) => q(sb.from("config").update({ reglas: { ...S.rules, ...c } }).eq("id", 1));
const respTarea = (id, estado, nota, fotos) => q(sb.from("tareas").update(estado === "pendiente" ? { estado, nota: null, hecha_por: null, hecha_ts: null, ...fotos } : { estado, nota: nota || null, hecha_por: cur, hecha_ts: iso(now()), ...fotos }).eq("id", id));
// Solo nombra las columnas de fotos si hay fotos: así las tareas siguen funcionando sin la actualización 10.
const conFotos = (fotos, antes) => ({ ...(fotos.length ? { fotos } : {}), ...(antes.length ? { fotos_antes: antes } : {}) });
async function respFotos(id, estado, nota) {
  const a = "ka-" + id, d = "kd-" + id; await respTarea(id, estado, nota, conFotos(await upload(d), await upload(a)));
  delete pend[a]; delete pend[d]; guardaAntes();
}
const sinTerminar = (n) => !n || confirm(`${n > 1 ? `Hay ${n} trabajos sin terminar. Se informarán` : "Hay un trabajo sin terminar. Se informará"} como ${n > 1 ? "pendientes" : "pendiente"}. ¿Enviar el reporte?`);
// La foto de antes de una tarea se guarda al elegirla y deja el trabajo iniciado: la ven también la jefatura y otro celular de la misma persona.
async function guardaInicio(k) {
  const x = (S.tareas || []).find((t) => t.id === k.slice(3));
  try {
    const l = await upload(k); guardaAntes(); if (!x || !l.length) return;
    await q(sb.from("tareas").update({ fotos_antes: [...x.antes, ...l], ...(x.ini ? {} : { inicio: iso(now()), inicio_por: cur }) }).eq("id", x.id));
    x.antes = [...x.antes, ...l]; if (!x.ini) { x.ini = now(); x.iniBy = cur; } pend[k] = []; guardaAntes(); render(); toast("Foto de antes guardada. El trabajo quedó iniciado.");
  } catch (e) {
    if (e.code === "PGRST204") toast("Foto de antes guardada"); // sin la actualización 11, la foto se envía al responder
    else toast("Sin conexión: la foto de antes se subirá al enviar. No cierre la aplicación.", 6);
  }
}
const guardaFicha = (id, c) => q(sb.from("fichas").upsert({ usuario: id, ...c }));
// La foto se borra de verdad, no solo de la pantalla.
const borraFoto = (id) => (ficha(id).foto ? q(sb.storage.from("fotos").remove([ficha(id).foto])) : null);
// Hora de llegada: la de ahora, salvo que la persona la haya cambiado. Si queda en el futuro, es de ayer.
function horaDe(s) {
  const i = $(s); if (!i.dataset.t || !i.value) return { t: now(), k: "" };
  const [hh, mm] = i.value.split(":"), d = new Date(); d.setHours(+hh, +mm, 0, 0);
  return { t: +d > now() + 5 * 60e3 ? +d - D : +d, k: i.value };
}
// Un RUT queda como 12.345.678-5. Un pasaporte se guarda tal cual.
const rutPelado = (v) => String(v || "").toUpperCase().replace(/[^0-9A-Z]/g, "");
const rutFmt = (v) => { const p = rutPelado(v); return /^\d{7,8}[0-9K]$/.test(p) ? p.slice(0, -1).replace(/\B(?=(\d{3})+$)/g, ".") + "-" + p.slice(-1) : p; };
function rutMalo(v) {
  const p = rutPelado(v); if (!/^\d{7,8}[0-9K]$/.test(p)) return false;
  const s = [...p.slice(0, -1)].reverse().reduce((a, c, i) => a + c * (2 + (i % 6)), 0), dv = 11 - (s % 11);
  return p.slice(-1) !== (dv === 11 ? "0" : dv === 10 ? "K" : String(dv));
}

// Motivo por el que no se pudo entrar. No dice si falló el usuario o la clave, para no ayudar a quien quiera adivinar.
function porQue(e) {
  if (e.code === "invalid_credentials" || e.status === 400) return "Usuario o clave incorrectos. " + ($("#l-ver").checked ? "Revise lo que escribió." : "Marque Mostrar clave para revisar lo que escribió.");
  if (e.status === 429) return "Demasiados intentos seguidos. Espere unos minutos e intente de nuevo.";
  if (lenta(e)) return "La conexión está muy lenta. Intente de nuevo.";
  if (sinRed(e)) return "Sin conexión a internet. Revise la conexión e intente de nuevo.";
  return e.name && e.name.startsWith("Auth") ? "No fue posible ingresar en este momento. Intente de nuevo en unos minutos." : e.message || String(e);
}
// Cierra el teclado del celular, que tapa el aviso.
function errLogin(m) {
  const e = $("#l-err"); e.textContent = m; e.className = m ? "warn r" : "";
  if (m) { if (document.activeElement) document.activeElement.blur(); e.scrollIntoView({ block: "center" }); }
}
async function onSubmit(e) {
  const f = e.target; e.preventDefault(); envio = f;
  if (f.id === "lf") {
    const x = fd(f), usr = x.user.trim().toLowerCase(), email = usr.includes("@") ? usr : usr + DOMINIO;
    const b = $("#l-btn"); if (b.disabled) return; b.disabled = true; b.textContent = "Ingresando…"; errLogin("");
    try {
      const { data, error } = await sb.auth.signInWithPassword({ email, password: x.pass });
      if (error) { errLogin(porQue(error)); return; }
      cur = data.user.id; cargaRonda(); cargaAntes();
      try { await load(); f.reset(); $("#l-pass").type = "password"; tab = null; render(); }
      catch (err) { errLogin(porQue(err)); await sb.auth.signOut(); cur = null; S = null; }
    } catch (err) { errLogin(porQue(err)); }
    finally { b.disabled = false; b.textContent = "Ingresar"; }
    return;
  }
  const u = me(); if (!u) return;
  const x = fd(f);
  if (f.classList.contains("rolf")) return act(() => q(sb.from("perfiles").update({ rol: x.role, area: x.role === "personal" ? (x.area || Object.keys(S.areas)[0] || null) : null, empresa: x.role === "externo" ? (x.empresa || "").trim() || null : null, vence: x.role === "externo" ? x.vence || null : null, ...(S.conEnc ? { encargado: !!x.enc && (x.role === "personal" || x.role === "externo") } : {}) }).eq("id", f.dataset.id)), "Cargo actualizado");
  if (f.classList.contains("ingf")) return act(() => q(sb.from("perfiles").update({ ingreso: x.ingreso || null }).eq("id", f.dataset.id)), "Fecha de ingreso guardada");
  if (f.classList.contains("tnof")) return act(() => respFotos(f.dataset.id, "no", x.nota.trim()), "Respuesta enviada a la jefatura");
  if (f.classList.contains("cumf")) {
    if (!x.d !== !x.m || (x.m && +x.d > new Date(2024, +x.m, 0).getDate())) { toast("Revise el día y el mes"); return; }
    return act(() => guardaFicha(f.dataset.id, { cumple: x.d ? x.m + "-" + x.d : null }), x.d ? "Cumpleaños guardado" : "Cumpleaños quitado");
  }
  if (f.classList.contains("pwdf")) return act(() => fn({ accion: "clave", id: f.dataset.id, clave: x.clave }), "Clave cambiada");
  if (f.classList.contains("plz")) return act(() => reglas({ [PLAZO[f.dataset.k][0]]: Math.min(60, Math.max(1, parseInt(x.dias) || 1)) }), "Cambios guardados");
  if (f.classList.contains("ence")) {
    const e = S.encargos.find((y) => y.id === f.dataset.id), w = x.who.trim(), lim = (t) => t.toLowerCase().normalize("NFD").replace(/[^a-z0-9]/g, ""); if (!e || !w) return;
    if (lim(w) !== lim(e.para) && !confirm(`El encargo está registrado para ${e.para}. ¿Entregar a ${w}?`)) return;
    return act(() => q(sb.from("encargos").update({ entrega: iso(now()), entregado_a: w, entrega_por: cur }).eq("id", e.id).is("entrega", null)), "Encargo entregado");
  }
  if (f.classList.contains("llct")) {
    const k = llav(f.dataset.id), c = parseInt(x.cant), fu = k.cant - llHay(k); if (c < fu) { toast(`No puede ser menor que ${fu}: son las llaves en préstamo o extraviadas.`); return; }
    return act(() => q(sb.from("llaves").update({ cantidad: c }).eq("id", k.id)), "Total actualizado");
  }
  if (f.classList.contains("ret")) return act(() => q(sb.from("encomiendas").update({ retiro: iso(now()), retira: x.who }).eq("id", f.dataset.id)), "Encomienda entregada");
  switch (f.id) {
    case "f-turno": {
      let det = null;
      if (f.querySelector(".rev")) { det = revLee(f); if (det === false) return; if (!det && !confirm("No se marcó la revisión de llaves o encargos. ¿Guardar el relevo de todas formas?")) return; }
      return act(async () => { const t = await nuevo("turnos", { recibe: x.recibe, entrega: x.entrega, guardias: x.guards, equipos: x.equipos, obs: x.obs }); if (det) await nuevo("revisiones", { turno: t, detalle: det }); }, det ? "Relevo y revisión guardados" : "Relevo guardado");
    }
    case "f-rev": { const det = revLee(f); if (!det) { if (det === null) toast("Marque lo que se encuentra en conserjería"); return; } return act(() => nuevo("revisiones", { detalle: det }), "Revisión guardada"); }
    case "f-enc": {
      const t = (k) => (x[k] || "").trim(); if (!t("que") || !t("deja") || !t("para")) { toast("Indique el objeto, quién lo deja y quién lo retira"); return; }
      return act(() => nuevo("encargos", { que: t("que"), deja: t("deja"), para: t("para"), depto: t("depto") || null, lugar: x.lugar, retira_el: x.fec || null, obs: t("obs") || null }), "Encargo registrado");
    }
    case "f-llmov": {
      const k = llav(x.key), t = (c) => (x[c] || "").trim(), c = k && !k.n ? parseInt(x.cant) || 1 : 1; if (!k) return;
      if (llHay(k) < c) { toast(k.n ? "Esa llave no está en conserjería" : `Solo hay ${llHay(k)} en conserjería`); return; }
      return act(async () => { await nuevo("llaves_mov", { llave: k.id, tipo: llExt ? "extravio" : "prestamo", cantidad: c, cual: t("cual") || null, quien: t("quien") || null, depto: t("depto") || null, nota: t("nota") || null }); llExt = false; }, llExt ? "Extravío registrado. La jefatura lo ve en Alertas." : `Préstamo registrado a ${t("quien")}`);
    }
    case "f-llinv": {
      const g = x.grupo.trim(), ya = llaves().filter((k) => k.g.toLowerCase() === g.toLowerCase()), gr = ya.length ? ya[0].g : g, total = x.modo === "t"; if (!g) return;
      if (total && ya.some((k) => !k.n)) { toast(`${gr} ya tiene un total. Modifíquelo en Inventario.`); return; }
      const no = total ? [] : x.nombres.split("\n").map((n) => n.trim().slice(0, 80)).filter((n, i, l) => n && l.findIndex((o) => o.toLowerCase() === n.toLowerCase()) === i && !ya.some((k) => k.n.toLowerCase() === n.toLowerCase()));
      if (!total && !no.length) { toast("Esas llaves ya están en el inventario"); return; }
      return act(() => nuevos("llaves", total ? [{ grupo: gr, nombre: null, cantidad: parseInt(x.cant) }] : no.map((n) => ({ grupo: gr, nombre: n, cantidad: 1 }))), total ? `Total de ${gr} agregado` : `${pl(no.length, "llave agregada", "llaves agregadas")} a ${gr}`);
    }
    case "f-ritem": {
      const sp = normSpot(x.spot), pl = x.plate.toUpperCase().replace(/[^A-Z0-9]/g, "");
      if (!S.spots.includes(sp)) { toast(`El estacionamiento ${sp} no existe`); return; }
      if (pl.length < 4) { toast("Revise la patente"); return; }
      rondaAgrega(sp, pl); toast(`${pl} registrado en ${sp}`); return;
    }
    case "f-est": {
      const plate = x.plate.toUpperCase().replace(/[^A-Z0-9]/g, ""); x.spot = normSpot(x.spot);
      if (!S.spots.includes(x.spot)) { toast(`El estacionamiento ${x.spot} no existe. Revise el número.`); return; }
      const ocupa = S.parking.find((v) => !v.out && v.spot === x.spot);
      if (ocupa) { toast(`${x.spot} está ocupado por ${ocupa.plate}. Marque su salida primero.`); return; }
      const h = horaDe("#e-hora");
      return act(() => nuevo("estacionamientos", { patente: plate, lugar: x.spot, depto: x.depto, metodo: x.metodo, entrada: iso(h.t) }, plate + x.spot + x.depto + h.k), `Llegada de ${plate} registrada en ${x.spot}`);
    }
    case "f-vis": {
      const nombre = x.nombre.trim().replace(/\s+/g, " "), depto = x.depto.trim(), motivo = (x.motivo || "").trim(), rut = rutFmt(x.rut), h = horaDe("#v-hora");
      if (!nombre || !depto || (visTrab && !motivo)) { toast(visTrab ? "Ingrese el nombre, el oficio y el lugar" : "Ingrese el nombre y el departamento"); return; }
      if ((S.rules.visRut || "opcional") === "si" && !rut) { toast("Falta el RUT o pasaporte"); return; }
      if (rutMalo(rut) && !confirm(`El RUT ${rut} no coincide con su dígito verificador. Si es un RUT, toque Cancelar y revíselo. Si es un pasaporte, toque Aceptar.`)) return;
      return act(async () => { await nuevo("visitas", { nombre, depto, motivo: motivo || null, rut: rut || null, entrada: iso(h.t) }, [nombre, depto, motivo, rut, h.k].join("|")); visTrab = false; }, motivo ? `Ingreso de ${nombre} registrada. Marque la salida cuando se retire.` : `Visita de ${nombre} al depto. ${depto} registrada`);
    }
    case "f-vcfg": return act(() => reglas({ visRut: x.rut in RUTS ? x.rut : "opcional", visDays: Math.min(365, Math.max(1, parseInt(x.dias) || 30)) }), "Cambios guardados");
    case "f-paq": return act(() => nuevo("encomiendas", { depto: x.depto, empresa: x.empresa, ubicacion: x.loc, obs: x.obs }), "Encomienda registrada");
    case "f-nov": return act(async () => { const fotos = await upload("n-foto"); await nuevo("novedades", { tipo: x.type, depto: x.depto, descripcion: x.desc, accion: x.accion, abierta: !!x.open, fotos }); }, "Novedad guardada");
    case "f-rec": return act(() => nuevo("recados", { para: x.para, descripcion: x.desc }), "Recado guardado");
    case "f-rep": {
      const t = S.areas[u.area] || [], l = delReporte(u), falta = motivos(true), curso = l.filter((y) => y.estado === "pendiente").length;
      if (falta) { toast("Indique por qué no se realizó lo que quedó sin marcar.", 5); falta.scrollIntoView({ block: "center" }); return; }
      if (t.some((s, i) => !x["t" + i] && x["m" + i] === MOTIVOS[4]) && !x.obs.trim()) { toast("Indique el motivo en Observaciones."); $("#r-obs").focus(); return; }
      if (!sinTerminar(curso)) return;
      return act(async () => { const fotos = await upload("r-foto"), antes = await upload("r-antes"); await nuevo("reportes", { area: u.area, tareas: t.map((s, i) => (x["t" + i] ? [s, 1] : [s, 0, x["m" + i]])), extra: x.extra, obs: x.obs, ...(l.length ? { trabajos: l.map(deTarea) } : {}), ...conFotos(fotos, antes) }); tab = "hist"; }, "Reporte final enviado a la jefatura");
    }
    case "f-job": {
      const que = x.que.trim(); if (!que) { toast("Describa el trabajo"); return; }
      return act(async () => { const antes = await upload("j-antes"); await nuevo("tareas", { para: cur, que, inicio: iso(now()), inicio_por: cur, ...conFotos([], antes) }, que + antes.join()); }, "Trabajo iniciado");
    }
    case "f-av": { const boss = isBoss(u); return act(() => nuevo("avisos", { para: boss ? x.to : "jefatura", titulo: boss ? x.title : "Mensaje de " + u.name, cuerpo: x.body, importante: !!x.important }), "Mensaje enviado"); }
    case "f-tar": { const que = x.que.trim(); if (!que) { toast("Describa la tarea"); return; } return act(() => nuevo("tareas", { para: x.para || cur, que, vence: x.vence || null, ...(x.foto ? { pide_foto: true } : {}) }), x.para && x.para !== cur ? "Tarea asignada" : "Tarea guardada"); }
    case "f-perm": return act(() => nuevo("permisos", { tipo: x.tipo, desde: x.desde, hasta: x.hasta || null, hora: x.hora, motivo: x.motivo }), "Solicitud enviada. Recibirá un aviso con la respuesta de la jefatura.");
    case "f-trab": {
      const l = delReporte(u); if (!sinTerminar(l.filter((y) => y.estado === "pendiente").length)) return;
      return act(async () => {
        const fotos = await upload("t-foto"), antes = await upload("t-antes"), n = fotos.length + antes.length + l.reduce((k, y) => k + nFotos(y), 0), hizo = [...l.map((y) => jobTxt(mJob(deTarea(y)))), ...(x.hecho.trim() ? [x.hecho.trim()] : [])].join("\n");
        await nuevo("reportes", { area: "Trabajo externo", extra: x.hecho, obs: x.pend, lugar: x.lugar, empresa: u.empresa || null, ...(l.length ? { trabajos: l.map(deTarea) } : {}), ...conFotos(fotos, antes) });
        await nuevo("avisos", { para: "jefatura", titulo: `Trabajo externo: ${u.empresa || u.name}`, cuerpo: `${u.name}${u.empresa ? " (" + u.empresa + ")" : ""} trabajó en ${x.lugar}.\nHizo: ${hizo}${x.pend ? "\nPendiente: " + x.pend : ""}${n ? `\nAdjuntó ${pl(n, "foto", "fotos")}; están en Reportes del personal.` : ""}` }); tab = "hist";
      }, "Trabajo enviado a la jefatura");
    }
    case "f-usr": return act(() => fn({ accion: "crear", nombre: x.name, usuario: x.user, clave: x.pass, rol: x.role, area: x.area, empresa: x.empresa, vence: x.vence }), "Usuario creado");
    case "f-reg": {
      const num = (k) => Math.max(1, parseInt(x[k]) || 1), areas = {};
      Object.keys(S.areas).forEach((a, i) => { const l = (x["a" + i] || "").split("\n").map((s) => s.trim()).filter(Boolean); if (l.length) areas[a] = l; });
      if (x.newArea && x.newArea.trim()) areas[x.newArea.trim()] = areas[x.newArea.trim()] || ["Tarea 1"];
      return act(() => q(sb.from("config").update({
        reglas: { ...S.rules, pkgWarn: num("pkgWarn"), pkgMax: num("pkgMax"), visitHours: num("visitHours"), plateRepeat: Math.max(2, num("plateRepeat")), plateDays: num("plateDays") },
        estacionamientos: Array.from({ length: Math.min(500, Math.max(1, parseInt(x.spots) || 1)) }, (_, i) => "V" + (i + 1)),
        patentes_residentes: x.resPlates.toUpperCase().split(/\s+/).map((s) => s.replace(/[^A-Z0-9]/g, "")).filter(Boolean),
        areas
      }).eq("id", 1)), "Reglas guardadas");
    }
  }
}

function verBarra(b) {
  b.parentNode.querySelectorAll(".sel").forEach((x) => x.classList.remove("sel")); b.classList.add("sel");
  $("#" + b.dataset.g + "-det").textContent = b.dataset.det.replace(/^./, (c) => c.toUpperCase());
}
async function onClick(e) {
  envio = null;
  if (!e.target.closest("#mas")) $("#mas").open = false;
  const b = e.target.closest("[data-a]"); if (!b) return;
  const a = b.dataset.a, id = b.dataset.id;
  if (b.closest("#mas")) $("#mas").open = false;
  if (a === "sug") { pickSug(b); return; }
  if (a === "install") { if (instalar) { instalar.prompt(); await instalar.userChoice; instalar = null; render(); } return; }
  if (a === "logout") { await sb.auth.signOut(); cur = null; S = null; ronda = null; estVista = "llegadas"; visTrab = llExt = false; $("#main").innerHTML = ""; borr = {}; envios = {}; Object.keys(pend).forEach((k) => delete pend[k]); render(); return; }
  if (a === "tab") { if (b.dataset.t === "ayuda" && tab !== "ayuda") ayDe = tab; tab = b.dataset.t; if (tab === "rondas") rondaVer = null; scrollTo(0, 0); render(); return; }
  if (a === "big") { big = !big; try { localStorage.setItem("bitacora-big", big ? "1" : ""); } catch (er) {} render(); return; }
  if (a === "fl") { flDias = +b.dataset.v; render(); return; }
  if (a === "gb") { if (!e.detail) verBarra(b); return; }
  if (a === "refresh") return act(null, "Actualizado");
  if (a === "copy") {
    const t = infText(idate || ymd(now())), ta = $("#i-copy");
    try { await navigator.clipboard.writeText(t); toast("Informe copiado: péguelo en un correo o WhatsApp"); }
    catch (er) { ta.hidden = false; ta.value = t; ta.select(); toast("Seleccione y copie el texto"); }
    return;
  }
  const u = me();
  switch (a) {
    case "estv": tab = "est"; estVista = b.dataset.v; if (estVista === "rondas") rondaVer = null; render(); scrollTo(0, 0); return;
    case "rini": ronda = { start: now(), items: [], no: [], obs: "" }; guardaRonda(); render(); setTimeout(() => $("#rd-spot") && $("#rd-spot").focus(), 50); return;
    case "rhere": rondaAgrega(b.dataset.s, b.dataset.p); toast(`${b.dataset.p} registrado en ${b.dataset.s}`); return;
    case "resta": { const v = S.parking.find((x) => x.id === id); if (v) rondaAgrega(v.spot, v.plate); return; }
    case "rnoesta": ronda.no.push(id); guardaRonda(); render(); return;
    case "rdel": { const [sp, pl] = b.dataset.k.split("|"); ronda.items = ronda.items.filter((x) => !(x.s === sp && x.p === pl)); guardaRonda(); render(); return; }
    case "rcancel": if (confirm("¿Cancelar el registro? Se perderán los datos ingresados.")) { ronda = null; guardaRonda(); render(); } return;
    case "rver": case "vref": rondaVer = id || null; if (isBoss(u)) tab = "rondas"; else { tab = "est"; estVista = "rondas"; } render(); scrollTo(0, 0); return;
    case "rcopy": { const r = S.rondas.find((x) => x.id === id), t = rondaTexto(r), ta = $("#rd-copy"); try { await navigator.clipboard.writeText(t); toast("Reporte copiado: péguelo en un correo o WhatsApp"); } catch (er) { ta.hidden = false; ta.value = t; ta.select(); toast("Seleccione y copie el texto"); } return; }
    case "routall": { const r = S.rondas.find((x) => x.id === id), ids = r.missing.map((m) => m.id).filter((mid) => S.parking.some((v) => v.id === mid && !v.out)); return act(() => q(sb.from("estacionamientos").update({ salida: iso(now()) }).in("id", ids)), `Salida marcada a ${pl(ids.length, "vehículo", "vehículos")}`); }
    case "rfin": {
      if (!ronda.items.length && !confirm("No ingresó ningún vehículo. ¿Guardar el registro de todas formas (estacionamiento vacío)?")) return;
      const vistos = new Set(ronda.items.map((i) => i.p));
      const found = ronda.items.map((i) => ({ s: i.s, p: i.p, e: clasif(i.s, i.p) }));
      const missing = S.parking.filter((v) => !v.out && !vistos.has(v.plate)).map((v) => ({ id: v.id, s: v.spot, p: v.plate, d: v.depto }));
      const obs = ronda.obs || "";
      const ok = found.filter((i) => i.e.some((x) => x[0] === "g")).length, grave = found.some((i) => i.e.some((x) => x[0] === "r"));
      const lineas = found.filter((i) => !i.e.some((x) => x[0] === "g")).slice(0, 8).map((i) => `• ${i.s} ${i.p}: ${i.e.map((x) => x[1]).join(", ")}`);
      const cuerpo = [`${pl(found.length, "vehículo encontrado", "vehículos encontrados")} · ${pl(ok, "coincide", "coinciden")} · ${found.length - ok} con observaciones · ${pl(missing.length, "registrado no encontrado", "registrados no encontrados")}.`, ...lineas, missing.length ? `No encontrados: ${missing.map((m) => m.p).join(", ")}` : "", obs ? `Observaciones: ${obs}` : ""].filter(Boolean).join("\n");
      return act(async () => {
        const k = ronda.start + JSON.stringify([ronda.items, obs]), nueva = await nuevo("rondas", { items: { found, missing }, obs }, k);
        await nuevo("avisos", { para: "jefatura", titulo: `Registro de estacionamientos de visita · ${hm(now())}`, cuerpo, importante: grave, ref: "ronda:" + nueva }, k);
        ronda = null; guardaRonda(); estVista = "rondas"; rondaVer = nueva;
      }, "Registro guardado y enviado a la jefatura.");
    }
    case "tfin": {
      if (!confirm("¿Terminar su turno y enviar el reporte a la jefatura?")) return;
      const R = turnoDatos();
      return act(() => nuevo("avisos", { para: "jefatura", titulo: `Reporte de turno · ${u.name} · ${hm(R.start)} a ${hm(R.n)}`, cuerpo: turnoTexto(R, u), importante: R.al.some((a) => a.lv === "r"), ref: "turno" }, "fin-" + cur), "Reporte de turno enviado a la jefatura. ");
    }
    case "acopy": { const a = S.avisos.find((x) => x.id === id), ta = $("#ac-" + id); try { await navigator.clipboard.writeText(a.title + "\n\n" + a.body); toast("Copiado: péguelo en un correo o WhatsApp"); } catch (er) { if (ta) { ta.hidden = false; ta.value = a.body; ta.select(); } toast("Seleccione y copie el texto"); } return; }
    case "spot": { const sel = $("#e-spot"); if (sel) { sel.value = spotNum(b.dataset.s); spotMsg(); $("#e-form-t").scrollIntoView({ behavior: "smooth" }); setTimeout(() => $("#e-pat").focus({ preventScroll: true }), 400); } return; }
    case "verspot": { const c = $("#c-" + id); if (c) { c.scrollIntoView({ behavior: "smooth", block: "center" }); c.classList.add("flash"); setTimeout(() => c.classList.remove("flash"), 1600); } return; }
    case "vout": return act(() => q(sb.from("estacionamientos").update({ salida: iso(now()) }).eq("id", id)), "Salida registrada");
    case "mod": {
      const k = b.dataset.k, n = MODS.find((x) => x[0] === k)[1], on = !!b.dataset.v;
      if (!on && !confirm(`¿Quitar ${n}? Dejará de mostrarse para todo el condominio. Los registros se conservan.`)) return;
      return act(() => reglas({ mod: { ...S.rules.mod, [k]: on } }), on ? `${n}: agregada` : `${n}: quitada`);
    }
    case "tok": {
      const x = S.tareas.find((t) => t.id === id);
      if (x && x.pide && !(pend["kd-" + id] || []).length) { toast("Esta tarea requiere una foto. Agréguela en Después.", 6); const c = $("#kd-" + id); c.closest("details").open = true; c.closest(".phf").scrollIntoView({ block: "center" }); return; }
      return act(() => respFotos(id, "hecha"), "Tarea marcada como realizada");
    }
    // Quien deshace su respuesta conserva el inicio y la foto de antes. Si la jefatura reasigna, la tarea parte de cero. El historial guarda lo anterior.
    case "tre": { const x = S.tareas.find((t) => t.id === id), de0 = x && x.byId !== cur; return act(() => respTarea(id, "pendiente", null, { ...(x && x.photos.length ? { fotos: [] } : {}), ...(de0 && x.antes.length ? { fotos_antes: [] } : {}), ...(de0 && x.ini ? { inicio: null, inicio_por: null } : {}) }), "La tarea volvió a pendiente"); }
    case "antq": if (!confirm("¿Quitar la foto de antes?")) return; return act(() => q(sb.from("tareas").update({ fotos_antes: [] }).eq("id", id)), "Foto quitada");
    case "this": return verHist(id).catch((e) => toast(e.code === "PGRST205" || e.code === "42P01" ? "Para ver el historial, ejecute la actualización 11 en Supabase." : "No se pudo cargar el historial. Revise su conexión a internet.", 6));
    case "ver": verFoto(b.querySelector("img")); return;
    case "phq": { const k = b.dataset.k; pend[k] = []; if (esAntes(k)) guardaAntes(); verPend(k); return; }
    case "tdel": if (!confirm("¿Borrar esta tarea? Dejará de mostrarse. El historial conserva el registro.")) return; return act(() => q(sb.from("tareas").delete().eq("id", id)), "Tarea borrada");
    case "rvtodo": b.closest("form").querySelectorAll(".rev input").forEach((i) => { if (i.type === "checkbox") i.checked = true; else { i.value = llHay(llav(i.dataset.rt)); revTotal(i); } }); return;
    case "rvall": { const g = b.closest(".rev"), c = [...g.querySelectorAll("input[type=checkbox]")], on = !c.every((i) => i.checked); c.forEach((i) => { i.checked = on; }); return; }
    case "lltipo": llExt = !!b.dataset.v; render(); return;
    case "llfin": { const m = S.llmov.find((x) => x.id === id); return act(() => q(sb.from("llaves_mov").update({ cierre: iso(now()), cierre_por: cur }).eq("id", id).is("cierre", null)), m.ext ? "Llave disponible nuevamente" : "Devolución registrada"); }
    case "llper": {
      const m = S.llmov.find((x) => x.id === id); if (!confirm(`¿Registrar como extraviada: ${llMovNom(m)}? Quedará como alerta para la jefatura.`)) return;
      return act(async () => {
        await nuevo("llaves_mov", { llave: m.key, tipo: "extravio", cantidad: m.cant, cual: m.cual || null, depto: m.dep || null, nota: `Estaba en préstamo a ${m.who} desde el ${dt(m.ts)}.` }, "ext-" + id);
        await q(sb.from("llaves_mov").update({ cierre: iso(now()), cierre_por: cur, perdida: true }).eq("id", id).is("cierre", null));
      }, "Extravío registrado. La jefatura lo ve en Alertas.");
    }
    case "llq": {
      const k = llav(id), nom = k.n ? `${k.n} (${k.g})` : `el total de ${k.g}`; if (llAb().some((m) => m.key === id)) { toast("Está en préstamo. Registre la devolución antes de quitarla."); return; }
      if (!confirm(`¿Quitar ${nom} del inventario? Su historial se conserva.`)) return;
      return act(() => q(sb.from("llaves").update({ activa: false }).eq("id", id)), "Quitada del inventario");
    }
    case "vtipo": visTrab = !!b.dataset.v; render(); return;
    case "visout": return act(() => q(sb.from("visitas").update({ salida: iso(now()) }).eq("id", id)), "Salida registrada");
    case "nclose": return act(() => q(sb.from("novedades").update({ abierta: false }).eq("id", id)), "Novedad cerrada");
    case "rdone": return act(() => q(sb.from("recados").update({ entregado: true }).eq("id", id)), "Recado entregado");
    case "aread": return act(() => unaVez(sb.from("lecturas").insert({ aviso: id })), "Marcado como leído");
    case "uact": {
      const p = S.users.find((x) => x.id === id), on = !!b.dataset.v, f = (S.fichas || {})[id];
      if (!on && !confirm(`¿Quitar el acceso a ${p.name}? Ya no podrá ingresar. Sus registros se mantienen con su nombre.${f ? " Su foto y su cumpleaños se borran." : ""}`)) return;
      return act(async () => { await fn({ accion: "activar", id, activo: on }); if (!on && f) { await borraFoto(id); await q(sb.from("fichas").delete().eq("usuario", id)); } }, on ? `${p.name} puede ingresar nuevamente` : `${p.name} ya no puede ingresar`);
    }
    case "foq": return act(async () => { await borraFoto(id); await guardaFicha(id, { foto: null }); }, "Foto quitada");
    case "papr": case "prech": {
      const p = S.permisos.find((p) => p.id === id); if (!p) return;
      const ok = a === "papr", c = ($("#pc-" + id) || {}).value || "", estado = ok ? "aprobado" : "rechazado";
      return act(async () => {
        await q(sb.from("permisos").update({ estado, respuesta: c, resp_por: u.id, resp_ts: iso(now()) }).eq("id", id));
        await nuevo("avisos", { para: p.userId, titulo: `Su permiso fue ${estado}`, cuerpo: `${p.tipo} para el ${fdate(p.desde)}${p.hasta && p.hasta !== p.desde ? " al " + fdate(p.hasta) : ""}.${c ? "\nComentario: " + c : ""}`, importante: true });
      }, `Permiso ${estado}. Se le avisó a ${p.name.split(" ")[0]}.`);
    }
  }
}
function spotMsg() {
  const i = $("#e-spot"), m = $("#e-spotmsg"); if (!i || !m) return;
  const sp = normSpot(i.value); if (!i.value.trim()) { m.textContent = ""; m.className = "spotmsg"; return; }
  const v = S.parking.find((x) => !x.out && x.spot === sp);
  if (!S.spots.includes(sp)) { m.textContent = `${sp} no existe`; m.className = "spotmsg r"; }
  else if (v) { m.textContent = `${sp} está ocupado por ${v.plate}`; m.className = "spotmsg r"; }
  else { m.textContent = `${sp} está libre ✓`; m.className = "spotmsg g"; }
}
function onInput(e) {
  const t = e.target;
  suggest(t);
  if (t.id === "e-hora" || t.id === "v-hora") t.dataset.t = "1";
  if (t.id === "e-spot") spotMsg();
  if (t.dataset.rt) revTotal(t);
  if (t.id === "rd-spot") rondaHint();
  if (t.id === "rd-pat") t.value = t.value.toUpperCase();
  if (t.id === "rd-obs" && ronda) { ronda.obs = t.value; guardaRonda(); }
  if (t.id === "e-buscar") {
    t.value = t.value.toUpperCase(); const k = t.value.replace(/[^A-Z0-9]/g, ""); let vis = 0;
    document.querySelectorAll(".spots .spot[data-k]").forEach((c) => { const ok = !k || c.dataset.k.replace(/[^A-Z0-9 ]/g, "").split(" ").some((w) => w.startsWith(k) || (k.startsWith("V") && w === k)); c.hidden = !ok; if (ok) vis++; });
    $("#e-nada").hidden = !!vis || !k;
  }
  if (t.id === "v-buscar") {
    const k = t.value.trim().toLowerCase(); let vis = 0;
    document.querySelectorAll(".vdia").forEach((d) => { let n = 0; d.querySelectorAll(".vz").forEach((c) => { const ok = !k || c.dataset.k.includes(k); c.hidden = !ok; if (ok) n++; }); d.hidden = !n; vis += n; });
    $("#v-nada").hidden = !!vis;
  }
  if (t.id === "e-pat") { t.value = t.value.toUpperCase(); $("#e-warn").innerHTML = plateCheck(t.value); }
  if (t.id === "i-date" && t.value) { idate = t.value; render(); }
}
async function onChange(e) {
  const t = e.target;
  if (t.id === "l-ver") { $("#l-pass").type = t.checked ? "text" : "password"; return; }
  if (t.id === "lm-key" || t.name === "modo") { llSync(); return; }
  if (t.dataset.frec) { usaFrec(t); return; }
  if (t.id.startsWith("rt-")) { const m = $("#rm-" + t.id.slice(3)); if (m && (t.checked || !m.hidden)) m.hidden = t.checked; if (m) m.disabled = t.checked; return; }
  if (t.name === "role" && t.form) { t.form.querySelectorAll("[data-solo]").forEach((el) => { const off = !el.dataset.solo.split(" ").includes(t.value); el.hidden = off; el.querySelectorAll("input, select").forEach((c) => { c.disabled = off; }); if (el.matches("input, select")) el.disabled = off; }); return; }
  if (t.dataset.fo) {
    const id = t.dataset.fo, f = t.files && t.files[0]; if (!f) return;
    const im = await cuadra(f); t.value = "";
    if (!im) { toast("No fue posible abrir la foto. Intente con otra."); return; }
    return act(async () => {
      const path = `${id}/perfil/${crypto.randomUUID()}.jpg`; await q(sb.storage.from("fotos").upload(path, im, { contentType: "image/jpeg" }));
      await borraFoto(id); await guardaFicha(id, { foto: path });
    }, "Foto guardada");
  }
  const k = t.dataset.ph; if (!k || !t.files) return;
  pend[k] = pend[k] || [];
  let mala = false;
  for (const f of t.files) { const s = await compress(f); if (s) pend[k].push({ ...s, ts: now() }); else mala = true; }
  t.value = ""; verPend(k); fillPhotos();
  if (mala) { toast("No fue posible abrir la foto. Intente con otra."); return; }
  if (k.startsWith("ka-")) return guardaInicio(k);
  if (esAntes(k)) {
    try { await upload(k); guardaAntes(); toast("Foto de antes guardada"); }
    catch (e) { toast("Sin conexión: la foto de antes se subirá al enviar. No cierre la aplicación.", 6); }
  }
}

// ---------- Arranque ----------
async function start() {
  try { big = !!localStorage.getItem("bitacora-big"); } catch (e) {}
  if (CFG.condominio) $("#condo").textContent = `Bitácora digital del condominio · ${CFG.condominio}`;
  document.addEventListener("submit", onSubmit); document.addEventListener("click", onClick);
  document.addEventListener("input", onInput); document.addEventListener("change", onChange); document.addEventListener("focusin", onFocus);
  document.addEventListener("focusin", (e) => { if (e.target.dataset && e.target.dataset.a === "gb") verBarra(e.target); });
  // Se puede deslizar el dedo sobre el gráfico: elige la barra más cercana.
  for (const ev of ["pointerdown", "pointermove"]) document.addEventListener(ev, (e) => {
    const g = e.target.closest && e.target.closest(".gcols"); if (!g) return;
    const r = g.getBoundingClientRect(), k = g.children, b = k[Math.min(k.length - 1, Math.max(0, Math.floor(((e.clientX - r.left) / r.width) * k.length)))];
    if (!b.classList.contains("sel")) verBarra(b);
  });
  addEventListener("beforeinstallprompt", (e) => { e.preventDefault(); instalar = e; if (!me() || tab === "inicio") render(); });
  if ("serviceWorker" in navigator && location.protocol === "https:") navigator.serviceWorker.register("sw.js").catch(() => {});
  if (!sb) { $("#lf").innerHTML = '<p><b>Falta configurar la aplicación.</b> Abra el archivo config.js y pegue la URL y la llave de su proyecto de Supabase.</p>'; render(); return; }
  const { data } = await sb.auth.getSession();
  if (data.session) {
    cur = data.session.user.id; cargaRonda(); cargaAntes();
    try { await load(); } catch (e) { errLogin(porQue(e)); cur = null; S = null; }
  }
  render();
  // Revisa novedades cada minuto sin borrar lo que la persona está escribiendo.
  const refrescar = async () => { if (!me() || busy || document.visibilityState !== "visible") return; try { await load(); if (tab === "inicio") render(); else chrome(); } catch (e) {} };
  setInterval(refrescar, 60000);
  document.addEventListener("visibilitychange", refrescar);
}
start();
})();
