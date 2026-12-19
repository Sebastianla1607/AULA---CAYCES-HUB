const { Pool } = require("pg");
require("dotenv").config();

const pool = new Pool({
  host: process.env.DB_HOST,
  port: Number(process.env.DB_PORT),
  user: process.env.DB_USER,
  password: process.env.DB_PASSWORD,
  database: process.env.DB_NAME,
  ssl: { rejectUnauthorized: false },
});

async function run() {
  let pass = 0, fail = 0;
  const ok = (c, l) => { if(c){pass++;console.log("  ✅",l);} else {fail++;console.log("  ❌",l);} };
  const try_ = async (label, fn) => {
    try { await fn(); ok(true,label); } catch(e) { ok(false, `${label} → ${e.message}`); }
  };

  console.log("=== AUDITORÍA DIRECTA A SUPABASE ===");

  await try_("1. Conexión BD", async () => {
    const r = await pool.query("SELECT 1");
  });

  let userId;
  await try_("2. Crear usuario directo en BD", async () => {
    const career = await pool.query("SELECT id FROM careers WHERE slug='medicina' LIMIT 1");
    if (!career.rows[0]) throw new Error("No hay carreras");
    const r = await pool.query(
      `INSERT INTO users (full_name,email,phone,career_id,password_hash,salt,status,role)
       VALUES ($1,$2,$3,$4,$5,$6,'active','student') RETURNING id`,
      ["Test Alumno", `audit_${Date.now()}@t.com`, "999", career.rows[0].id, "fakehash", "fakesalt"]
    );
    userId = r.rows[0].id;
  });

  let groupId;
  await try_("3. Crear grupo", async () => {
    const career = await pool.query("SELECT id FROM careers WHERE slug='medicina' LIMIT 1");
    const r = await pool.query(
      `INSERT INTO career_groups (career_id,name) VALUES ($1,$2) RETURNING id`,
      [career.rows[0].id, `AuditGrupo_${Date.now()}`]
    );
    groupId = r.rows[0].id;
  });

  let classId, classKey;
  await try_("4. Crear clase", async () => {
    const area = await pool.query("SELECT id FROM thematic_areas LIMIT 1");
    classKey = "cls-" + Date.now().toString(36);
    const r = await pool.query(
      `INSERT INTO classes (class_key,title,thematic_area,thematic_area_id)
       VALUES ($1,$2,$3,$4) RETURNING id`,
      [classKey, "Audit Clase Test", "Salud Pública", area.rows[0]?.id || null]
    );
    classId = r.rows[0].id;
  });

  await try_("5. Asignar usuario a grupo", async () => {
    await pool.query(`INSERT INTO user_groups (user_id,group_id) VALUES ($1,$2)`, [userId, groupId]);
  });

  await try_("6. Dar acceso grupo→clase", async () => {
    await pool.query(
      `INSERT INTO group_class_access (group_id,class_id) VALUES ($1,$2)`,
      [groupId, classId]
    );
  });

  let examId;
  await try_("7. Crear examen de clase", async () => {
    const r = await pool.query(
      `INSERT INTO class_exams (exam_key,class_id,title,time_limit_minutes) VALUES ($1,$2,$3,$4) RETURNING id`,
      ["audit-exam-" + Date.now(), classId, "Examen Audit", 20]
    );
    examId = r.rows[0].id;
  });

  await try_("8. Crear pregunta", async () => {
    await pool.query(
      `INSERT INTO class_questions (class_exam_id,question_key,prompt,options,correct_answer,difficulty,q_order)
       VALUES ($1,$2,$3,$4,$5,$6,$7)`,
      [examId, "audit-q-1", "Test?", JSON.stringify(["A","B"]), "A", "Basico", 1]
    );
  });

  await try_("9. Crear apunte", async () => {
    await pool.query(`INSERT INTO class_apuntes (class_id,html_content) VALUES ($1,$2)`, [classId, "<p>Test</p>"]);
  });

  await try_("10. Crear documento base legal", async () => {
    await pool.query(
      `INSERT INTO class_documents (class_id,title,doc_code,doc_url) VALUES ($1,$2,$3,$4)`,
      [classId, "NTS Test", "NTS-T", "#"]
    );
  });

  console.log("\n=== LIMPIEZA ===");
  if (userId) await pool.query("DELETE FROM users WHERE id=$1", [userId]).catch(()=>{});
  if (groupId) await pool.query("DELETE FROM career_groups WHERE id=$1", [groupId]).catch(()=>{});
  if (classId) await pool.query("DELETE FROM classes WHERE id=$1", [classId]).catch(()=>{});
  console.log("Limpieza OK");

  console.log(`\nRESULTADO: ${pass} PASS / ${fail} FAIL`);
  await pool.end();
  process.exit(fail ? 1 : 0);
}

run();
