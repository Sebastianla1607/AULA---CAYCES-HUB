// PRUEBAS DE SEGURIDAD DEL BACKEND (PROMPT 2)
const BASE = "http://localhost:3000/api";
let pass = 0, fail = 0;
const ok = (cond, label) => {
  if (cond) { pass++; console.log("  PASS:", label); }
  else { fail++; console.log("  FAIL:", label); }
};
async function req(method, path, token, body) {
  const res = await fetch(BASE + path, {
    method,
    headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  let data = null; try { data = await res.json(); } catch {}
  return { status: res.status, data };
}

const run = async () => {
  console.log("== S1) AUTENTICACIÓN ==");
  const noTok = await req("GET", "/student/bootstrap", null);
  ok(noTok.status === 401, `bootstrap sin token → 401 (${noTok.status})`);
  const badTok = await req("GET", "/student/bootstrap", "f".repeat(96));
  ok(badTok.status === 401, `bootstrap token inválido → 401 (${badTok.status})`);

  console.log("== S2) ALUMNO NO ADMIN BLOQUEADO EN RUTAS ADMIN ==");
  // Login admin primero (para activar al alumno de prueba, igual que en producción)
  const adminPre = await req("POST", "/auth/login", null, { email: "prueba@aula.com", password: "123456" });
  const adminPreTok = adminPre.data.token;
  const emailB = `sec.b.${Date.now()}@test.local`;
  await req("POST", "/auth/register", null, {
    fullName: "Sec Alumno B", email: emailB, phone: "999000222",
    careerSlug: "medicina", password: "claveB123",
  });
  // Admin activa la cuenta (nuevo flujo: registro → pending → admin activa)
  const usersList = await req("GET", "/admin/users", adminPreTok);
  const userB = (usersList.data?.users || []).find(u => u.email === emailB);
  if (userB) {
    await req("PUT", `/admin/users/${userB.id}/status`, adminPreTok, { status: "active" });
  }
  const lb = await req("POST", "/auth/login", null, { email: emailB, password: "claveB123" });
  const tokB = lb.data?.token;
  const asStudent = await req("GET", "/admin/groups", tokB);
  ok(asStudent.status === 403, `GET /admin/groups como alumno → 403 (${asStudent.status})`);
  const asStudentCreate = await req("POST", "/admin/classes", tokB, { title: "hack" });
  ok(asStudentCreate.status === 403, `POST /admin/classes como alumno → 403 (${asStudentCreate.status})`);
  const asStudentAudit = await req("GET", "/admin/audit-log", tokB);
  ok(asStudentAudit.status === 403, `GET /admin/audit-log como alumno → 403 (${asStudentAudit.status})`);

  console.log("== S3) ACCESO DIRECTO A CONTENIDO NO AUTORIZADO ==");
  const deniedUnknown = await req("GET", "/student/class/cls-noexiste", tokB);
  ok(deniedUnknown.status === 403 || deniedUnknown.status === 404,
     `clase inexistente/no autorizada rechazada (${deniedUnknown.status})`);
  // registrar la denegación en auditoría
  await req("GET", "/admin/login-attempt-does-not-exist", tokB).catch(() => {});

  console.log("== S4) ANTI FUERZA BRUTA (rate limit login) ==");
  const bfEmail = `brute.${Date.now()}@test.local`;
  let last;
  for (let i = 0; i < 12; i++) {
    last = await req("POST", "/auth/login", null, { email: bfEmail, password: "mala" });
  }
  ok(last.status === 429, `12º intento seguido → 429 (${last.status})`);

  console.log("== S5) AUDITORÍA ==");
  const adminLogin = await req("POST", "/auth/login", null, { email: "prueba@aula.com", password: "123456" });
  const admin = adminLogin.data.token;
  const g = await req("POST", "/admin/groups", admin, { careerId: 8, name: `SEC-${Date.now()}` });
  await req("DELETE", `/admin/groups/${g.data.insertId}`, admin);
  const log = await req("GET", "/admin/audit-log?limit=50", admin);
  const actions = (log.data.entries || []).map((e) => e.action);
  ok(log.status === 200 && actions.includes("group.create"), `auditoría registra group.create`);
  ok(actions.includes("group.delete"), `auditoría registra group.delete`);
  ok(actions.includes("access_denied"), `auditoría registra access_denied`);

  console.log(`\nRESULTADO: ${pass} PASS / ${fail} FAIL`);
  process.exit(fail ? 1 : 0);
};

run().catch(e => { console.error("ERROR:", e); process.exit(1); });