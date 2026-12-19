// PRUEBA CRÍTICA DE GRUPOS (PROMPT 1 · puntos 30-31)
// Crea datos temporales por API, valida aislamiento A/B, rechazo 403,
// flags por recurso, cambio de grupo con historial intacto y LIMPIA todo.
const BASE = "http://localhost:3000/api";
let pass = 0, fail = 0;
const ok = (cond, label) => {
  if (cond) { pass++; console.log("  PASS:", label); }
  else { fail++; console.log("  FAIL:", label); }
};

async function req(method, path, token, body) {
  const res = await fetch(BASE + path, {
    method,
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  let data = null;
  try { data = await res.json(); } catch {}
  return { status: res.status, data };
}

function makeExamQuestions() {
  return Array.from({ length: 10 }, (_, i) => ({
    prompt: `Pregunta de verificación ${i + 1} (datos temporales)`,
    type: "multiple_choice",
    options: ["Opción A", "Opción B", "Opción C", "Opción D"],
    correctAnswer: "Opción A",
    legalBasis: "Prueba temporal",
    explanation: "Temporal",
    difficulty: "Basico",
  }));
}

const run = async () => {
  console.log("== 0) LOGIN ADMIN ==");
  const loginA = await req("POST", "/auth/login", null, { email: "prueba@aula.com", password: "123456" });
  console.log("DEBUG loginA.data:", JSON.stringify(loginA.data).slice(0, 200));
  ok(loginA.data?.success === true && !!loginA.data.token, "login primer intento (admin/alumno A)");
  const admin = loginA.data.token;
  const adminUserId = loginA.data.user?.id;
  ok(!!adminUserId, "admin user id existe");

  // Exponer código de activación en el registro para pruebas
  process.env.EXPOSE_ACTIVATION_CODE = "true";

  const emailB = `alumno.b.${Date.now()}@test.local`;
  const regB = await req("POST", "/auth/register", null, {
    fullName: "Alumno B Prueba", email: emailB, phone: "999888777",
    careerSlug: "medicina", password: "claveB123",
  });
  console.log("DEBUG regB:", JSON.stringify(regB.data).slice(0, 200));
    const code = regB.data?.activationCode || regB.data?.code;
  ok(!!code || regB.data?.success === true, `registro B (code=${code ? "sí" : "no"})`);

  // NUEVO FLUJO: el usuario se registra como "pending" y el ADMIN lo activa desde el panel.
  // Buscamos el userId del usuario B y lo activamos vía admin API.
  const usersList = await req("GET", "/admin/users", admin);
  const userB = (usersList.data?.users || []).find(u => u.email === emailB);
  ok(!!userB, "usuario B visible en panel admin");
  if (userB) {
    const act = await req("PUT", `/admin/users/${userB.id}/status`, admin, { status: "active" });
    ok(act.data?.success === true || act.status === 200, "admin activa cuenta de B");
  }

  const loginB = await req("POST", "/auth/login", null, { email: emailB, password: "claveB123" });
  console.log("DEBUG loginB:", JSON.stringify(loginB.data).slice(0, 200));
  ok(loginB.data?.success === true && !!loginB.data.token, "login B (tras activación admin)");
  const tokB = loginB.data.token;

  console.log("== 1) ESTADO INICIAL VACÍO (producción sin contenido) ==");
  const boot0 = await req("GET", "/student/bootstrap", admin);
  ok(boot0.status === 200 && Array.isArray(boot0.data.classes) && boot0.data.classes.length === 0, `alumno sin grupo ve 0 clases (${boot0.data.classes?.length})`);
  const areasCount = boot0.data.thematicAreas?.length ?? -1;
  ok(areasCount >= 7, `áreas estructurales presentes (${areasCount})`);

  console.log("== 2) CREAR CLASES Y GRUPOS TEMPORALES ==");
  const keys = [];
  for (let i = 1; i <= 4; i++) {
    const payload = {
      title: `TEST Clase 0${i}`,
      thematicArea: "Salud Pública",
      lecturer: "Temporal",
      videoUrl: `https://example.com/v${i}.mp4`,
      apuntesHtml: `<p>Apuntes clase 0${i}</p>`,
      documents: [{ title: `Norma TEST 0${i}`, code: `T-${i}`, type: "NTS", url: "#" }],
      ...(i <= 2 ? { exam: { title: `Examen TEST 0${i}`, timeLimitMinutes: 20, questions: makeExamQuestions() } } : {}),
    };
    const r = await req("POST", "/admin/classes", admin, payload);
    ok(r.data?.success === true && !!r.data.classKey, `crear clase 0${i}`);
    keys.push(r.data.classKey);
  }
  const [k1, k2, k3, k4] = keys;

  const gA = await req("POST", "/admin/groups", admin, { careerId: 8, name: "TEST Grupo A", description: "temporal" });
  const gB = await req("POST", "/admin/groups", admin, { careerId: 8, name: "TEST Grupo B", description: "temporal" });
  ok(gA.data?.success && gB.data?.success, "grupos A y B creados");
  const gidA = gA.data.insertId ?? gA.data.id;
  const gidB = gB.data.insertId ?? gB.data.id;

  const clsList = await req("GET", "/admin/classes", admin);
  const byKey = Object.fromEntries((clsList.data.classes || []).map(c => [c.classKey, c.id]));
  const idOf = (k) => byKey[k];

  console.log("== 3) ASIGNAR ALUMNOS Y CONTENIDO ==");
  await req("POST", `/admin/groups/${gidA}/students`, admin, { userId: adminUserId });
  await req("POST", `/admin/groups/${gidB}/students`, admin, { userId: loginB.data.user.id });
  await req("PUT", `/admin/groups/${gidA}/content`, admin, {
    items: [
      { classId: idOf(k1), canVideo: true, canSlides: true, canApuntes: true, canBaseLegal: false, canExam: true },
      { classId: idOf(k2), canVideo: true, canSlides: true, canApuntes: true, canBaseLegal: true, canExam: true },
    ],
  });
  await req("PUT", `/admin/groups/${gidB}/content`, admin, {
    items: [{ classId: idOf(k3) }, { classId: idOf(k4) }],
  });

  console.log("== 4) AISLAMIENTO A vs B ==");
  const bootA = await req("GET", "/student/bootstrap", admin);
  const keysA = (bootA.data.classes || []).map(c => c.id).sort();
  ok(keysA.length === 2 && keysA.includes(k1) && keysA.includes(k2), `A ve solo clases 01-02 (${keysA.join(",")})`);
  const bootB = await req("GET", "/student/bootstrap", tokB);
  const keysB = (bootB.data.classes || []).map(c => c.id).sort();
  ok(keysB.length === 2 && keysB.includes(k3) && keysB.includes(k4), `B ve solo clases 03-04 (${keysB.join(",")})`);

  const denied = await req("GET", `/student/class/${k3}`, admin);
  ok(denied.status === 403, `acceso directo de A a clase de B → 403 (${denied.status})`);
  const allowed = await req("GET", `/student/class/${k3}`, tokB);
  ok(allowed.status === 200 && allowed.data.class?.id === k3, `acceso legítimo de B a su clase → 200`);

  console.log("== 5) FLAGS POR RECURSO ==");
  const c1A = bootA.data.classes.find(c => c.id === k1);
  ok(Array.isArray(c1A.documents) && c1A.documents.length === 0, "GrupoA·Clase01 sin Base Legal (flag off)");
  const c2A = bootA.data.classes.find(c => c.id === k2);
  ok(Array.isArray(c2A.documents) && c2A.documents.length > 0, "GrupoA·Clase02 CON base legal");
  ok(Boolean(c1A.classExam), "examen visible cuando can_exam=on");

  console.log("== 6) CAMBIO DE GRUPO PRESERVA HISTORIAL ==");
  const userBId = loginB.data.user?.id;
  await req("POST", `/admin/users/${userBId}/group`, admin, { groupId: String(gidA) });
  const bootB2 = await req("GET", "/student/bootstrap", tokB);
  const keysB2 = (bootB2.data.classes || []).map(c => c.id).sort();
  ok(keysB2.length === 2 && keysB2.includes(k1) && keysB2.includes(k2), "B ahora ve clases del grupo A tras cambio");
  const hist = await req("GET", "/student/progress", tokB);
  ok(Array.isArray(hist.data?.progress?.examResults) || Array.isArray(hist.data?.examResults), "historial accesible tras cambio de grupo");

  console.log("== 7) LIMPIEZA TOTAL DE DATOS DE PRUEBA ==");
  for (const k of keys) await req("DELETE", `/admin/classes/${k}`, admin);
  await req("DELETE", `/admin/groups/${gidA}`, admin);
  await req("DELETE", `/admin/groups/${gidB}`, admin);
  const finalA = await req("GET", "/student/bootstrap", admin);
  ok(finalA.data.classes.length === 0, "catálogo vuelve a quedar vacío (sin demos)");

  console.log(`\nRESULTADO: ${pass} PASS / ${fail} FAIL`);
  process.exit(fail ? 1 : 0);
};

run().catch(e => { console.error("ERROR:", e); process.exit(1); });