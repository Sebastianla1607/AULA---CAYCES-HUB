const RW = "https://aulavirtual-production-5fdc.up.railway.app/api";
const LOCAL = "http://localhost:3000/api";
let pass = 0, fail = 0;
const ok = (c, n, e = "") => { if (c) { pass++; console.log("PASS | " + n + (e ? " -> " + e : "")); } else { fail++; console.log("FAIL | " + n + (e ? " -> " + e : "")); } };

async function fetchJson(base, method, path, token, body) {
  const r = await fetch(base + path, {
    method,
    headers: { "Content-Type": "application/json", ...(token ? { Authorization: "Bearer " + token } : {}) },
    body: body ? JSON.stringify(body) : undefined
  });
  let d = null; try { d = await r.json(); } catch {}
  return { status: r.status, data: d };
}

(async () => {
  const email = "alumno.nuevo." + Date.now() + "@gmail.com";

  console.log("== 1) ALUMNO SE REGISTRA DESDE LA WEB PÚBLICA (Railway) ==");
  const reg = await fetchJson(RW, "POST", "/auth/register", null, {
    fullName: "Alumno Nuevo Real", email, phone: "+51 988 777 666",
    careerSlug: "enfermeria", password: "miclave123",
  });
  ok(reg.status === 200 && reg.data.success === true, "Registro desde web pública OK");

  const tryLogin = await fetchJson(RW, "POST", "/auth/login", null, { email, password: "miclave123" });
  ok(tryLogin.status === 403 && tryLogin.data.code === "PENDING", "Login rechazado mientras está PENDING", tryLogin.data?.message?.slice(0, 60));

  console.log("\n== 2) PANEL ADMIN (local, misma Supabase) LO VE ==");
  const adminLogin = await fetchJson(LOCAL, "POST", "/auth/login", null, { email: "admin@aula.com", password: "Admin123!" });
  const tokA = adminLogin.data.token;

  const ul = await fetchJson(LOCAL, "GET", "/admin/users", tokA);
  const nuevoUser = (ul.data.users || []).find(u => u.email === email);
  ok(Boolean(nuevoUser), "Alumno registrado APARECE en panel admin");
  ok(nuevoUser?.status === "pending", "Estado PENDING (esperando activación)", nuevoUser?.status);

  console.log("\n== 3) ADMIN ACEPTA (activa) ==");
  const act = await fetchJson(LOCAL, "PUT", `/admin/users/${nuevoUser.id}/status`, tokA, { status: "active" });
  ok(act.status === 200, "Admin activa la cuenta");

  const loginOk = await fetchJson(RW, "POST", "/auth/login", null, { email, password: "miclave123" });
  ok(loginOk.status === 200 && !!loginOk.data.token, "Alumno YA puede entrar tras activación", "token ✓");

  console.log("\n== 4) ADMIN BLOQUEA ==");
  await fetchJson(LOCAL, "PUT", `/admin/users/${nuevoUser.id}/status`, tokA, { status: "blocked" });
  const loginBlk = await fetchJson(RW, "POST", "/auth/login", null, { email, password: "miclave123" });
  ok(loginBlk.status === 403, "Alumno bloqueado NO puede entrar", "HTTP 403");

  console.log("\n== 5) ADMIN REACTIVA ==");
  await fetchJson(LOCAL, "PUT", `/admin/users/${nuevoUser.id}/status`, tokA, { status: "active" });
  const loginRe = await fetchJson(RW, "POST", "/auth/login", null, { email, password: "miclave123" });
  ok(loginRe.status === 200, "Reactivado puede entrar de nuevo");

  // Limpieza
  await fetchJson(LOCAL, "DELETE", `/admin/users/${nuevoUser.id}`, tokA);
  console.log("(usuario de prueba eliminado)");

  console.log(`\nRESULTADO: ${pass} PASS / ${fail} FAIL`);
  process.exit(fail ? 1 : 0);
})();