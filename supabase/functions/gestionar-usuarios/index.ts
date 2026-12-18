// Función "gestionar-usuarios": solo el administrador puede crear usuarios,
// cambiar claves o eliminarlos. Corre en el servidor de Supabase, así la
// llave maestra (service role) nunca llega a los celulares.
import { createClient } from "npm:@supabase/supabase-js@2";

const DOMINIO = "@bitacora.example.com";
const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const responder = (cuerpo: unknown, status = 200) =>
  new Response(JSON.stringify(cuerpo), { status, headers: { ...cors, "Content-Type": "application/json" } });

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  try {
    const url = Deno.env.get("SUPABASE_URL")!;
    const admin = createClient(url, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);

    // ¿Quién está llamando? Debe ser un administrador activo.
    const token = (req.headers.get("Authorization") ?? "").replace("Bearer ", "");
    const { data: quien, error: e1 } = await admin.auth.getUser(token);
    if (e1 || !quien?.user) return responder({ error: "Sesión no válida" }, 401);
    const { data: perfil } = await admin.from("perfiles").select("rol, activo").eq("id", quien.user.id).single();
    if (!perfil || perfil.rol !== "admin" || !perfil.activo) return responder({ error: "Solo el administrador puede hacer esto" }, 403);

    const b = await req.json();
    const usuario = String(b.usuario ?? "").trim().toLowerCase();

    if (b.accion === "crear") {
      if (!/^[a-z0-9._-]{3,30}$/.test(usuario)) return responder({ error: "El usuario debe tener de 3 a 30 letras o números, sin espacios" }, 400);
      if (String(b.clave ?? "").length < 8) return responder({ error: "La clave debe tener al menos 8 caracteres" }, 400);
      if (!["admin", "jefatura", "guardia", "personal"].includes(b.rol)) return responder({ error: "Rol no válido" }, 400);
      const { data, error } = await admin.auth.admin.createUser({ email: usuario + DOMINIO, password: b.clave, email_confirm: true });
      if (error) return responder({ error: error.message.includes("already") ? "Ese usuario ya existe" : error.message }, 400);
      const { error: e2 } = await admin.from("perfiles").insert({
        id: data.user.id, usuario, nombre: String(b.nombre ?? usuario).trim(),
        rol: b.rol, area: b.rol === "personal" ? (b.area || null) : null,
      });
      if (e2) { await admin.auth.admin.deleteUser(data.user.id); return responder({ error: e2.message }, 400); }
      return responder({ ok: true });
    }

    if (b.accion === "clave") {
      if (String(b.clave ?? "").length < 8) return responder({ error: "La clave debe tener al menos 8 caracteres" }, 400);
      const { error } = await admin.auth.admin.updateUserById(b.id, { password: b.clave });
      return error ? responder({ error: error.message }, 400) : responder({ ok: true });
    }

    if (b.accion === "activar") {
      if (b.id === quien.user.id) return responder({ error: "No puedes desactivarte a ti mismo" }, 400);
      const { error } = await admin.from("perfiles").update({ activo: !!b.activo }).eq("id", b.id);
      return error ? responder({ error: error.message }, 400) : responder({ ok: true });
    }

    return responder({ error: "Acción desconocida" }, 400);
  } catch (e) {
    return responder({ error: String(e) }, 500);
  }
});
