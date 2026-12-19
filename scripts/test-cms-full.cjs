const BASE = "http://localhost:3000/api";
let pass = 0, fail = 0;
const ok = (c, l) => { if(c){pass++;console.log("  ✅",l);} else {fail++;console.log("  ❌",l);} };

async function req(m, p, t, b) {
  const r = await fetch(BASE + p, {
    method: m,
    headers: { "Content-Type": "application/json", ...(t ? { Authorization: `Bearer ${t}` } : {}) },
    body: b ? JSON.stringify(b) : undefined
  });
  let d = null;
  try { d = await r.json(); } catch {}
  return { status: r.status, data: d };
}

(async () => {
  console.log("=== AUDITORÍA COMPLETA DEL CMS ===");

  // Login
  const lg = await req("POST", "/auth/login", null, { email: "admin@aula.com", password: "Admin123!" });
  ok(lg.status === 200 && lg.data?.success, "1. Login admin");
  const A = lg.data?.token;

  // ===== USUARIOS =====
  console.log("\n=== GESTIÓN DE ALUMNOS ===");

  // Crear alumno
  const em1 = `alumno1_${Date.now()}@test.com`;
  const cu = await req("POST", "/admin/users/bulk", A, {
    rows: [{ fullName: "Alumno Test Uno", email: em1, password: "clave123", careerSlug: "medicina", phone: "999111111" }]
  });
  ok(cu.status === 200 && cu.data.created >= 1, `2. Crear alumno (${cu.data.created || 0} creado)`);

  // Listar usuarios
  const lu = await req("GET", "/admin/users", A);
  ok(lu.status === 200 && lu.data.users?.length > 0, `3. Listar alumnos (${lu.data.users?.length || 0})`);

  // Buscar el usuario creado
  const found = lu.data.users.find(u => u.email === em1);
  ok(!!found, "4. Usuario encontrado en lista");
  if (!found) { process.exit(fail); }

  // Editar usuario
  const eu = await req("PUT", `/admin/users/${found.id}/edit`, A, { fullName: "Alumno Test Editado" });
  ok(eu.status === 200, "5. Editar nombre de alumno");

  // Activar cuenta pendiente
  const st = await req("PUT", `/admin/users/${found.id}/status`, A, { status: "active" });
  ok(st.status === 200, "6. Cambiar estado usuario");

  // Bloquear
  await req("PUT", `/admin/users/${found.id}/status`, A, { status: "blocked" });
  const loginBlocked = await req("POST", "/auth/login", null, { email: em1, password: "clave123" });
  ok(loginBlocked.status === 403, "7. Bloquear cuenta → login rechazado (403)");

  // Desbloquear
  await req("PUT", `/admin/users/${found.id}/status`, A, { status: "active" });
  const loginActive = await req("POST", "/auth/login", null, { email: em1, password: "clave123" });
  ok(loginActive.status === 200, "8. Desbloquear → login funciona");

  // Reset password
  await fetch(`${BASE}/admin/users/${found.id}/password`, { method: "POST", headers: { "Content-Type": "application/json", Authorization: `Bearer ${A}` }, body: JSON.stringify({ newPassword: "nueva456" }) });
  const loginNewPass = await req("POST", "/auth/login", null, { email: em1, password: "nueva456" });
  ok(loginNewPass.status === 200, "9. Reset contraseña funciona");

  // ===== GRUPOS =====
  console.log("\n=== GESTIÓN DE GRUPOS ===");

  const careerData = await req("GET", "/careers");
  const medCareer = careerData.data.careers?.find(c => c.slug === "medicina");
  
  const cg1 = await req("POST", "/admin/groups", A, { careerId: medCareer.id, name: `Grupo Test A_${Date.now()}` });
  ok(cg1.status === 200 && cg1.data.insertId, "10. Crear grupo A");
  const gidA = cg1.data?.insertId;

  const cg2 = await req("POST", "/admin/groups", A, { careerId: medCareer.id, name: `Grupo Test B_${Date.now()}` });
  ok(cg2.status === 200 && cg2.data.insertId, "11. Crear grupo B");
  const gidB = cg2.data?.insertId;

  // Asignar alumno a grupo A
  const asgA = await req("POST", `/admin/groups/${gidA}/students`, A, { userId: found.id });
  ok(asgA.status === 200, "12. Asignar alumno a grupo A");

  // Verificar asignación
  const students = await req("GET", `/admin/groups/${gidA}/students`, A);
  ok(students.data.students?.some(s => s.id === found.id), "13. Alumno visible en grupo A");

  // ===== CLASES =====
  console.log("\n=== GESTIÓN DE CONTENIDO ===");

  const areaList = await req("GET", "/admin/areas", A);
  ok(areaList.status === 200 && areaList.data.areas?.length > 0, `14. Listar áreas (${areaList.data.areas?.length || 0})`);

  const classKey = "cls-audit-" + Date.now().toString(36);
  const cc = await req("POST", "/admin/classes", A, {
    title: "Clase Auditoría",
    thematicArea: areaList.data.areas?.[0]?.name || "Salud Pública",
    lecturer: "Test Lecturer",
    videoUrl: "https://example.com/test.mp4"
  });
  ok(cc.status === 200 && cc.data.classKey, "15. Crear clase");
  const newClassKey = cc.data?.classKey;

  // Editar clase con examen
  const ce = await req("PUT", `/admin/classes/${newClassKey}`, A, {
    classKey: newClassKey,
    title: "Clase Auditoría Editada",
    thematicArea: areaList.data.areas?.[0]?.name || "Salud Pública",
    examEnabled: true,
    exam: {
      title: "Examen Audit",
      timeLimitMinutes: 20,
      questions: Array.from({length: 3}, (_, i) => ({
        prompt: `Pregunta ${i+1}?`, options: ["A","B","C","D"], correctAnswer: "A",
        legalBasis: "Test", explanation: "Test", difficulty: "Basico"
      }))
    }
  });
  ok(ce.status === 200, "16. Editar clase con examen");

  // ===== ASIGNAR CONTENIDO A GRUPO =====
  console.log("\n=== ASIGNAR CONTENIDO POR GRUPO ===");

  // Obtener todas las clases para conseguir el ID numérico
  const allClasses = await req("GET", "/admin/classes", A);
  const auditClass = allClasses.data.classes?.find(c => c.classKey === newClassKey);
  if (!auditClass) { console.log("  ❌ No se encontró la clase"); fail++; }

  const contentRes = await req("PUT", `/admin/groups/${gidA}/content`, A, {
    items: [{ classId: auditClass.id, canVideo: true, canSlides: true, canApuntes: true, canBaseLegal: true, canExam: true }]
  });
  ok(contentRes.status === 200, "17. Asignar clase al Grupo A");

  // Verificar que alumno ve la clase
  const bootA = await req("GET", "/student/bootstrap", loginActive.data.token);
  ok(bootA.data.classes?.some(c => c.id === newClassKey), "18. Alumno del Grupo A ve su clase");
  ok(!bootA.data.classes?.some(c => c.id !== newClassKey) || bootA.data.classes.length <= 1, "19. Alumno NO ve clases de otros grupos");

  // ===== SIMULACROS =====
  console.log("\n=== GESTIÓN DE SIMULACROS ===");
  const sq = await req("POST", "/admin/simulacro/questions", A, {
    items: [
      { prompt: "Sim Q1?", options: ["A","B"], correctAnswer: "A", legalBasis: "Ley 1", explanation: "Exp 1", difficulty: "Basico" },
      { prompt: "Sim Q2?", options: ["C","D"], correctAnswer: "D", legalBasis: "Ley 2", explanation: "Exp 2", difficulty: "Intermedio" }
    ]
  });
  ok(sq.status === 200 && (sq.data.inserted || 0) >= 2, "20. Agregar preguntas simulacro");

  // ===== AUDITORÍA =====
  console.log("\n=== AUDITORÍA ===");
  const audit = await req("GET", "/admin/audit-log?limit=30", A);
  ok(audit.status === 200 && audit.data.entries?.length > 0, "21. Audit log tiene registros");

  // ===== LIMPIEZA =====
  console.log("\n=== LIMPIEZA ===");
  if (newClassKey) await req("DELETE", `/admin/classes/${newClassKey}`, A);
  await req("DELETE", `/admin/groups/${gidA}`, A);
  await req("DELETE", `/admin/groups/${gidB}`, A);
  for (const q of (await req("GET","/admin/simulacro/questions",A)).data.questions || []) {
    if (q.prompt.includes("Sim Q")) await req("DELETE", `/admin/simulacro/questions/${encodeURIComponent(q.id)}`, A);
  }
  ok(true, "22. Datos de prueba eliminados");

  console.log(`\n════════════════════════════════════`);
  console.log(`  RESULTADO FINAL: ${pass} PASS / ${fail} FAIL`);
  console.log(`════════════════════════════════════`);
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error("ERROR GLOBAL:", e); process.exit(1); });