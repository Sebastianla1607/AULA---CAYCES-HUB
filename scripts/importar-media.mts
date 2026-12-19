// Importa a CAYCES HUB los videos de normativa (Videoteca) y los simulacros por carrera migrados de Moodle.
// Uso: tsx importar-media.mts [--videos] [--simulacros] [--cargar]   (sin --cargar solo revisa)
import fs from "fs";
import crypto from "crypto";

const HOME = process.env.HOME as string;
const APP = `${HOME}/domains/caycestechnology.es/hbuilds/current/nodejs`;
for (const l of fs.readFileSync(`${HOME}/domains/caycestechnology.es/hbuilds/config/.env`, "utf8").split(/\r?\n/)) {
  const m = l.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*?)\s*$/);
  if (m && !(m[1] in process.env)) process.env[m[1]] = m[2].replace(/^["']|["']$/g, "");
}
const db: any = await import(`${APP}/db.ts`);
const { normalizeClassThematicArea } = await import(`${APP}/src/lib/classCatalog.ts`);

const CARGAR = process.argv.includes("--cargar");
const HACER_V = process.argv.includes("--videos");
const HACER_S = process.argv.includes("--simulacros");
const MESES = ["Ene", "Feb", "Mar", "Abr", "May", "Jun", "Jul", "Ago", "Sep", "Oct", "Nov", "Dic"];
const fecha = (iso: string) => { const [y, m, d] = iso.split("-").map(Number); return `${String(d).padStart(2, "0")} ${MESES[m - 1]} ${y}`; };
const norm = (t: string) => String(t || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]+/g, " ").trim();
const doneFile = `${HOME}/h5pmig/importados_media.json`;
const done: Record<string, string> = fs.existsSync(doneFile) ? JSON.parse(fs.readFileSync(doneFile, "utf8")) : {};
const guardar = () => fs.writeFileSync(doneFile, JSON.stringify(done, null, 1));

await db.ensureSchemaV2();
const pool = db.getPool();
// Carrera Veterinaria (nueva) y grupos propios de Tecnología Médica por especialidad.
const VET = "medicina-veterinaria";
let [crs] = await pool.execute("SELECT id, slug FROM careers");
if (!(crs as any[]).some((c) => c.slug === VET)) {
  console.log(`${CARGAR ? "+" : "?"} CARRERA Medicina Veterinaria`);
  if (CARGAR) { await db.createCareer({ name: "Medicina Veterinaria", shortName: "Veterinaria", icon: "PawPrint", color: "#0a8fa8" }); [crs] = await pool.execute("SELECT id, slug FROM careers"); }
}
const slugReal = (slug: string) => (slug === "veterinaria" ? VET : slug);
const GRUPOS: Record<string, string> = { terapia: "TM - Terapia Física y Rehabilitación", radiologia: "TM - Radiología" };
const grupoIds: Record<string, string> = {};
const [base] = await pool.execute(`SELECT id FROM career_groups WHERE status = 'active' ORDER BY created_at ASC LIMIT 1`);
const grupoBase = (base as any[])[0]?.id as string | undefined;
async function asegurarGrupo(nombre: string, carreraSlug: string) {
  const [g] = await pool.execute(`SELECT id FROM career_groups WHERE name = ? LIMIT 1`, [nombre]);
  if ((g as any[]).length) return String((g as any[])[0].id);
  console.log(`${CARGAR ? "+" : "?"} GRUPO ${nombre}`);
  if (!CARGAR) return "";
  const cid = String((crs as any[]).find((c) => c.slug === carreraSlug)?.id);
  const { insertId } = await db.createGroup({ careerIds: [cid], name: nombre, description: "Cohorte específica por especialidad", status: "active" });
  // Mismo acceso a clases que el grupo general, para que mover alumnos no les quite nada.
  if (grupoBase) await pool.execute(
    `INSERT IGNORE INTO group_class_access (group_id, class_id, can_video, can_slides, can_apuntes, can_base_legal, can_exam)
     SELECT ?, class_id, can_video, can_slides, can_apuntes, can_base_legal, can_exam FROM group_class_access WHERE group_id = ?`, [insertId, grupoBase]);
  return insertId;
}
if (HACER_S) for (const [k, nombre] of Object.entries(GRUPOS)) grupoIds[k] = await asegurarGrupo(nombre, "tecnologia-medica");
// Veterinaria también entra al grupo general vigente.
if (CARGAR && grupoBase) {
  const vid = (crs as any[]).find((c) => c.slug === VET)?.id;
  if (vid) await pool.execute(`INSERT IGNORE INTO career_group_careers (group_id, career_id) VALUES (?, ?)`, [grupoBase, vid]);
}
const careerId = (slug: string) => String((crs as any[]).find((c) => c.slug === slugReal(slug))?.id || "") || null;
const preguntas = (qs: any[], area: string) => qs.map((q) => ({
  prompt: q.prompt, type: "multiple_choice", options: q.options, correctAnswer: q.correctAnswer,
  legalBasis: "", explanation: q.explanation || "", difficulty: "Basico", thematicArea: area,
}));

if (HACER_V) {
  const videos = JSON.parse(fs.readFileSync(`${HOME}/h5pmig/videos.json`, "utf8"));
  const [ex] = await pool.execute(`SELECT title FROM classes WHERE section = 'videoteca'`);
  const existentes = new Set((ex as any[]).map((r) => norm(r.title)));
  const grupos = (await db.listGroups()).filter((g: any) => !g.status || g.status === "active").map((g: any) => String(g.id));
  let n = 0;
  for (const v of videos) {
    const k = `v${v.moodle}`;
    if (done[k] || existentes.has(norm(v.titulo))) { console.log(`= ya existe: ${v.titulo}`); continue; }
    const area = normalizeClassThematicArea(v.area);
    console.log(`${CARGAR ? "+" : "?"} VIDEO | ${area} | ${v.titulo}`);
    if (!CARGAR) { n++; continue; }
    const classKey = `class-${crypto.randomBytes(5).toString("hex")}`;
    const [areaR] = await pool.execute(`SELECT id FROM thematic_areas WHERE name = ? LIMIT 1`, [area]);
    await pool.execute(
      `INSERT INTO classes (class_key, thematic_area_id, title, lecturer, role, class_date, class_time, duration_minutes, thematic_area,
         segmentation, status, video_url, embed_url, preview_thumbnail, slides_pdf_url, slides_pdf_name, lecturer_photo, section)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [classKey, (areaR as any[])[0]?.id ?? null, v.titulo, "CAYCES", "Video educativo - Normativa MINSA", fecha(v.fecha), "", 20, area,
        "Transversal (85%)", "recorded", v.video, null, null, null, null, null, "videoteca"]
    );
    const [idR] = await pool.execute(`SELECT id FROM classes WHERE class_key = ? LIMIT 1`, [classKey]);
    const classId = String((idR as any[])[0].id);
    await db.setClassCareers(classId, []);
    if (grupos.length) await db.setGroupsForClass(classId, grupos);
    done[k] = classKey; guardar(); n++;
  }
  console.log(`VIDEOS ${CARGAR ? "cargados" : "por cargar"}: ${n}`);
}

if (HACER_S) {
  const sims = JSON.parse(fs.readFileSync(`${HOME}/h5pmig/simulacros.json`, "utf8"));
  const [ex] = await pool.execute(`SELECT title, audience_career_id c FROM exams`);
  const existentes = new Set((ex as any[]).map((r) => `${norm(r.title)}|${r.c ?? ""}`));
  let n = 0, q = 0;
  const porCarrera: Record<string, number> = {};
  for (const s of sims) {
    const k = `s${s.moodle}`;
    const cid = careerId(s.carrera);
    if (!cid) { console.log(`! carrera no existe en el aula: ${s.carrera} (${s.titulo})`); continue; }
    if (done[k] || existentes.has(`${norm(s.titulo)}|${cid}`)) { console.log(`= ya existe: ${s.carrera} | ${s.titulo}`); continue; }
    const et = s.grupo ? `${s.carrera}/${s.grupo}` : s.carrera; porCarrera[et] = (porCarrera[et] || 0) + 1;
    if (CARGAR) {
      const { examKey } = await db.saveGlobalExam({
        title: s.titulo.slice(0, 400), description: `Simulacro para ${s.carrera}`, thematicArea: "Mezcla de áreas",
        timeLimitMinutes: Math.min(Math.max(s.minutos || 120, 5), 600), status: s.visible ? "active" : "hidden",
        audienceCareerId: cid, opensAt: s.abre || undefined, closesAt: s.cierra || undefined,
        questions: preguntas(s.preguntas, "Mezcla de áreas"),
      });
      if (s.grupo && grupoIds[s.grupo]) {
        await db.ensureExamGroupColumn();
        await pool.execute(`UPDATE exams SET audience_group_id = ? WHERE exam_key = ?`, [grupoIds[s.grupo], examKey]);
      }
      done[k] = examKey; guardar();
    }
    n++; q += s.preguntas.length;
  }
  console.log(`SIMULACROS ${CARGAR ? "cargados" : "por cargar"}: ${n} (preguntas ${q}) ${JSON.stringify(porCarrera)}`);
}
process.exit(0);
