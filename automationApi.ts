// ============================================================
// automationApi.ts — API PRIVADA de automatización de CAYCES HUB
//
// La usa el comando local `cayces` (en la PC del administrador) para:
//   1. Listar carreras (con inscritos), grupos y áreas temáticas
//   2. Publicar una clase con su enlace de Google Drive
//   3. Subir el examen post clase en GIFT (mismo importador parseGift)
//   4. Crear un simulacro por carrera en GIFT
//   5. Consultar lo último publicado
//
// Seguridad:
//   - Solo existe si la variable de entorno AUTOMATION_API_KEY está definida
//     (mínimo 32 caracteres). Sin ella, TODAS las rutas responden 404.
//   - La clave viaja en la cabecera "X-API-Key" y se compara en tiempo
//     constante. Hay límite de peticiones y bloqueo tras intentos fallidos.
//   - NO hay rutas para borrar contenido ni para leer o modificar alumnos
//     (solo se cuentan inscritos por carrera; nunca se devuelven sus datos).
//   - No crea usuarios ni accesos de administrador.
//   - Nunca sobrescribe: cada examen y cada simulacro se crea como NUEVO.
//     Una clase puede tener varios exámenes (uno por carrera o transversal).
// ============================================================
import express from "express";
import crypto from "crypto";
import {
  addClassExam,
  ensureSchemaV2,
  MAX_CLASS_EXAM_QUESTIONS,
  getPool,
  listGroups,
  listTeachers,
  saveGlobalExam,
  setClassCareers,
  setGroupsForClass,
  writeAudit,
} from "./db.ts";
import { parseGift } from "./src/lib/giftImport.ts";
import {
  CLASS_THEMATIC_AREAS,
  extractGoogleDriveFileId,
  normalizeClassThematicArea,
  normalizeTeacherName,
} from "./src/lib/classCatalog.ts";

const MAX_SIMULACRO_QUESTIONS = 500; // mismo tope que saveGlobalExam
const MESES = ["Ene", "Feb", "Mar", "Abr", "May", "Jun", "Jul", "Ago", "Sep", "Oct", "Nov", "Dic"];

type Req = express.Request;
type Res = express.Response;

function sha256(v: string): Buffer {
  return crypto.createHash("sha256").update(v, "utf8").digest();
}

function clientIp(req: Req): string {
  return req.ip || req.socket.remoteAddress || "unknown";
}

function plain(v: unknown): string {
  return String(v ?? "")
    .trim()
    .toLocaleLowerCase("es")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/\s+/g, " ");
}

/** "2026-12-15" o "15/12/2026" → "15 Dic 2026" (formato que lee el calendario). */
function formatClassDate(input: unknown): string | null {
  const s = String(input ?? "").trim();
  if (!s) return null;
  let d: number, m: number, y: number;
  let mm = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
  if (mm) { y = +mm[1]; m = +mm[2]; d = +mm[3]; }
  else if ((mm = s.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/))) { d = +mm[1]; m = +mm[2]; y = +mm[3]; }
  else if (/^\d{1,2}\s+[A-Za-záéíóú]+\s+\d{4}$/.test(s)) return s; // ya viene como "15 Dic 2026"
  else return null;
  if (m < 1 || m > 12 || d < 1 || d > 31) return null;
  return `${String(d).padStart(2, "0")} ${MESES[m - 1]} ${y}`;
}

function newClassKey(): string {
  return `class-${crypto.randomBytes(5).toString("hex")}`;
}

/** Preguntas de parseGift → formato que guarda el aula (igual que el panel). */
function giftToQuestions(qs: ReturnType<typeof parseGift>["questions"]) {
  return qs.map((q) => ({
    prompt: q.prompt,
    type: "multiple_choice" as const,
    options: q.options,
    correctAnswer: q.correctAnswer,
    legalBasis: q.legalBasis || "",
    explanation: q.explanation || "",
    difficulty: q.difficulty || "Basico",
    thematicArea: q.thematicArea || "",
  }));
}

// ------------------------------------------------------------
// Consultas de solo lectura
// ------------------------------------------------------------
async function careersWithCounts() {
  const [rows] = await getPool().execute(
    `SELECT c.id, c.slug, c.name, c.short_name,
            (SELECT COUNT(*) FROM users u
              WHERE u.career_id = c.id AND u.role <> 'admin' AND u.status = 'active') AS inscritos
       FROM careers c ORDER BY c.name ASC`
  );
  return (rows as any[]).map((r) => ({
    id: String(r.id), slug: r.slug, nombre: r.name, corto: r.short_name || r.name,
    inscritos: Number(r.inscritos || 0),
  }));
}

async function resolveCareers(inputs: unknown): Promise<{ ok: any[]; missing: string[] }> {
  const list = (Array.isArray(inputs) ? inputs : String(inputs ?? "").split(","))
    .map((v) => String(v ?? "").trim()).filter(Boolean);
  const all = await careersWithCounts();
  const ok: any[] = [];
  const missing: string[] = [];
  for (const raw of list) {
    const p = plain(raw);
    const found = all.find((c) => c.id === raw || plain(c.slug) === p || plain(c.nombre) === p || plain(c.corto) === p)
      || all.filter((c) => plain(c.nombre).includes(p) || plain(c.corto).includes(p)).reduce(
        (acc: any, c: any, _i: number, arr: any[]) => (arr.length === 1 ? c : acc), null);
    if (found) { if (!ok.some((c) => c.id === found.id)) ok.push(found); }
    else missing.push(raw);
  }
  return { ok, missing };
}

async function activeGroupIdsForCareers(careerIds: string[]): Promise<string[]> {
  const groups = await listGroups().catch(() => [] as any[]);
  return groups
    .filter((g: any) => !g.status || g.status === "active")
    .filter((g: any) => {
      const ids = Array.isArray(g.careerIds) && g.careerIds.length ? g.careerIds.map(String) : [String(g.careerId || "")];
      return ids.some((id: string) => careerIds.includes(id));
    })
    .map((g: any) => String(g.id));
}

async function findClass(classKey: string) {
  const [rows] = await getPool().execute(
    `SELECT id, class_key, title FROM classes WHERE class_key = ? LIMIT 1`, [classKey]);
  return (rows as any[])[0] || null;
}

async function countRows(sql: string, params: any[]): Promise<number> {
  const [rows] = await getPool().execute(sql, params);
  return Number((rows as any[])[0]?.n || 0);
}

// ------------------------------------------------------------
// Escrituras (solo INSERT y "mostrar"; nunca DELETE de contenido)
// ------------------------------------------------------------
async function insertClass(p: {
  title: string; date: string; time: string; durationMinutes: number; thematicArea: string;
  videoUrl: string; lecturer: string; role: string; lecturerPhoto: string | null; status: string; section: string; slidesUrl?: string | null;
}): Promise<{ classKey: string; classId: string }> {
  await ensureSchemaV2();
  const classKey = newClassKey();
  const [areaR] = await getPool().execute(`SELECT id FROM thematic_areas WHERE name = ? LIMIT 1`, [p.thematicArea]);
  const areaId = (areaR as any[])[0]?.id ?? null;
  await getPool().execute(
    `INSERT INTO classes (class_key, thematic_area_id, title, lecturer, role, class_date,
       class_time, duration_minutes, thematic_area, segmentation, status, video_url,
       embed_url, preview_thumbnail, slides_pdf_url, slides_pdf_name, lecturer_photo, section)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [classKey, areaId, p.title, p.lecturer, p.role, p.date, p.time, p.durationMinutes,
      p.thematicArea, "Transversal (85%)", p.status, p.videoUrl, null, null, p.slidesUrl || null, p.slidesUrl ? "Diapositivas de la clase" : null, p.lecturerPhoto, p.section]
  );
  const [idR] = await getPool().execute(`SELECT id FROM classes WHERE class_key = ? LIMIT 1`, [classKey]);
  return { classKey, classId: String((idR as any[])[0].id) };
}

// ------------------------------------------------------------
// Router
// ------------------------------------------------------------
export function createAutomationRouter(): express.Router {
  const router = express.Router();
  const rawKey = String(process.env.AUTOMATION_API_KEY || "").trim();
  const enabled = rawKey.length >= 32;
  const keyHash = enabled ? sha256(rawKey) : null;

  const hits = new Map<string, number[]>();   // 60 peticiones / minuto por IP
  const fails = new Map<string, number[]>();  // 10 claves erróneas / 15 min por IP → bloqueo

  function within(map: Map<string, number[]>, ip: string, windowMs: number): number[] {
    const now = Date.now();
    const recent = (map.get(ip) || []).filter((t) => now - t < windowMs);
    map.set(ip, recent);
    if (map.size > 5000) for (const [k, v] of map) if (!v.length) map.delete(k);
    return recent;
  }

  router.use((req: Req, res: Res, next) => {
    res.setHeader("Cache-Control", "no-store");
    res.setHeader("X-Robots-Tag", "noindex");
    if (!enabled || !keyHash) return res.status(404).json({ success: false, message: "No encontrado." });
    const ip = clientIp(req);
    const failed = within(fails, ip, 15 * 60 * 1000);
    if (failed.length >= 10) return res.status(429).json({ success: false, message: "Demasiados intentos fallidos. Espera 15 minutos." });
    const recent = within(hits, ip, 60 * 1000);
    if (recent.length >= 60) return res.status(429).json({ success: false, message: "Demasiadas peticiones. Espera un minuto." });
    recent.push(Date.now());
    const given = String(req.headers["x-api-key"] || "");
    if (!given || !crypto.timingSafeEqual(sha256(given), keyHash)) {
      failed.push(Date.now());
      // Misma respuesta que una ruta inexistente: no revela que la API existe.
      return res.status(404).json({ success: false, message: "No encontrado." });
    }
    next();
  });

  const audit = (req: Req, action: string, entityId: string, meta: any) =>
    writeAudit({ userId: null, action: `automation.${action}`, entity: "automation", entityId, meta, ip: req.ip || null })
      .catch(() => {});

  const wrap = (fn: (req: Req, res: Res) => Promise<any>) => async (req: Req, res: Res) => {
    try { await fn(req, res); }
    catch (err: any) {
      console.error("[automation]", err?.message || err);
      res.status(500).json({ success: false, message: "Error interno al procesar la petición." });
    }
  };

  // 1) Carreras, grupos y áreas ------------------------------------------
  router.get("/carreras", wrap(async (_req, res) => {
    const careers = await careersWithCounts();
    const groups = await listGroups().catch(() => [] as any[]);
    res.json({
      success: true,
      carreras: careers,
      grupos: groups.map((g: any) => ({
        id: String(g.id), nombre: g.name, estado: g.status || "active",
        carreras: g.careerNames || g.careerName, alumnos: Number(g.studentsCount ?? g.students_count ?? 0),
      })),
      areas: CLASS_THEMATIC_AREAS,
    });
  }));

  // 2) Publicar clase ------------------------------------------------------
  router.post("/clases", wrap(async (req, res) => {
    const b = req.body || {};
    const title = String(b.titulo || "").trim();
    if (!title) return res.status(400).json({ success: false, message: "Falta el título de la clase." });
    if (title.length > 400) return res.status(400).json({ success: false, message: "El título es demasiado largo." });
    const date = formatClassDate(b.fecha);
    if (!date) return res.status(400).json({ success: false, message: "Fecha inválida. Usa AAAA-MM-DD, por ejemplo 2026-12-15." });
    const link = String(b.enlaceDrive || "").trim();
    if (!extractGoogleDriveFileId(link)) {
      return res.status(400).json({ success: false, message: "El enlace no parece de Google Drive (debe ser del tipo https://drive.google.com/file/d/…)." });
    }
    const area = normalizeClassThematicArea(b.area);
    if (!area) return res.status(400).json({ success: false, message: `Área inválida. Usa una de: ${CLASS_THEMATIC_AREAS.join(" | ")}` });
    // "todas" / "transversal" = visible para todas las carreras.
    const transversal = typeof b.carreras === "string" && /^(__todas__|todas|transversal)$/i.test(b.carreras.trim());
    const { ok: careers, missing } = transversal ? { ok: [] as any[], missing: [] as string[] } : await resolveCareers(b.carreras);
    if (missing.length) return res.status(400).json({ success: false, message: `No reconozco estas carreras: ${missing.join(", ")}` });
    if (!transversal && !careers.length) return res.status(400).json({ success: false, message: "Indica al menos una carrera (o \"todas\")." });

    let lecturer = String(b.docente || "").trim();
    let role = String(b.especialidad || "").trim();
    let lecturerPhoto: string | null = null;
    if (lecturer) {
      const target = normalizeTeacherName(lecturer);
      const teachers = await listTeachers().catch(() => [] as any[]);
      const t = teachers.find((x: any) => normalizeTeacherName(x.name) === target)
        || teachers.find((x: any) => { const n = normalizeTeacherName(x.name); return n.includes(target) || target.includes(n); });
      if (t) { lecturer = t.name; role = role || t.specialty || ""; lecturerPhoto = t.avatarUrl || null; }
    }

    const draft = Boolean(b.borrador);
    const section = String(b.seccion || "mis_clases").toLowerCase().replace(/[\s-]+/g, "_") === "videoteca" ? "videoteca" : "mis_clases";
    const slidesUrl = String(b.diapositivas || "").trim();
    if (slidesUrl && !/^https:\/\//i.test(slidesUrl)) {
      return res.status(400).json({ success: false, message: "El enlace de diapositivas debe empezar con https://" });
    }
    const { classKey, classId } = await insertClass({
      title, date, time: String(b.hora || "").trim().slice(0, 60),
      durationMinutes: Math.min(Math.max(Number(b.duracion) || 120, 10), 600),
      thematicArea: area, videoUrl: link, lecturer, role, lecturerPhoto, status: "recorded",
      section, slidesUrl: slidesUrl || null,
    });
    await setClassCareers(classId, careers.map((c) => c.id));
    let groups: string[] = [];
    if (!draft) {
      groups = transversal
        ? (await listGroups().catch(() => [] as any[])).filter((g: any) => !g.status || g.status === "active").map((g: any) => String(g.id))
        : await activeGroupIdsForCareers(careers.map((c) => c.id));
      if (groups.length) await setGroupsForClass(classId, groups);
    }
    audit(req, "class.create", classKey, { title, draft, careers: careers.map((c) => c.nombre) });
    res.json({
      success: true, claveClase: classKey, titulo: title, fecha: date, area, docente: lecturer || null,
      seccion: section === "mis_clases" ? "Mis clases" : "Videoteca",
      carreras: transversal ? ["Transversal (todas)"] : careers.map((c) => c.nombre), gruposVinculados: groups.length,
      visibleParaAlumnos: !draft && groups.length > 0,
      aviso: draft ? "Guardada como BORRADOR: los alumnos no la ven hasta usar 'mostrar'."
        : groups.length === 0 ? "No hay grupos activos de esas carreras: los alumnos aún no la verán." : undefined,
    });
  }));

  // Mostrar a los alumnos una clase guardada como borrador
  router.post("/clases/:classKey/mostrar", wrap(async (req, res) => {
    const cls = await findClass(String(req.params.classKey));
    if (!cls) return res.status(404).json({ success: false, message: "No existe una clase con esa clave." });
    const linked = await countRows(`SELECT COUNT(*) AS n FROM group_class_access WHERE class_id = ?`, [cls.id]);
    if (linked > 0) return res.json({ success: true, message: "La clase ya era visible.", gruposVinculados: linked });
    const [cr] = await getPool().execute(`SELECT career_id FROM class_career_access WHERE class_id = ?`, [cls.id]);
    const careerIds = (cr as any[]).map((r) => String(r.career_id));
    const groups = careerIds.length
      ? await activeGroupIdsForCareers(careerIds)
      : (await listGroups().catch(() => [] as any[])).filter((g: any) => !g.status || g.status === "active").map((g: any) => String(g.id));
    if (!groups.length) return res.status(409).json({ success: false, message: "No hay grupos activos para las carreras de esta clase." });
    await setGroupsForClass(cls.id, groups);
    audit(req, "class.show", cls.class_key, { groups: groups.length });
    res.json({ success: true, claveClase: cls.class_key, gruposVinculados: groups.length });
  }));

  // 3) Examen post clase (GIFT). Una clase puede tener varios: uno transversal
  //    y/o uno por carrera. Nunca reemplaza un examen existente.
  router.post("/clases/:classKey/examen", wrap(async (req, res) => {
    const b = req.body || {};
    const cls = await findClass(String(req.params.classKey));
    if (!cls) return res.status(404).json({ success: false, message: "No existe una clase con esa clave." });
    let career: any = null;
    const careerArg = String(b.carrera || "").trim();
    if (careerArg && !/^(transversal|todas)$/i.test(careerArg)) {
      const { ok, missing } = await resolveCareers([careerArg]);
      if (missing.length || ok.length !== 1) return res.status(400).json({ success: false, message: `No reconozco la carrera: ${careerArg}` });
      career = ok[0];
    }
    const parsed = parseGift(String(b.gift || ""));
    if (!parsed.questions.length) {
      return res.status(400).json({ success: false, message: "No se encontró ninguna pregunta válida en el GIFT.", errores: parsed.errors });
    }
    if (parsed.questions.length > MAX_CLASS_EXAM_QUESTIONS) {
      return res.status(400).json({ success: false, message: `Máximo ${MAX_CLASS_EXAM_QUESTIONS} preguntas por examen (llegaron ${parsed.questions.length}).` });
    }
    if (b.soloRevisar) {
      return res.json({ success: true, revision: true, preguntas: parsed.questions.length, errores: parsed.errors });
    }
    const title = String(b.titulo || (career ? `Examen ${career.corto || career.nombre}: ${cls.title}` : `Examen de la clase: ${cls.title}`)).slice(0, 400);
    const created = await addClassExam(cls.id, {
      title,
      description: String(b.descripcion || "Evalúa lo aprendido en esta clase."),
      timeLimitMinutes: Math.min(Math.max(Number(b.minutos) || 20, 5), 180),
      careerId: career ? career.id : null,
      questions: giftToQuestions(parsed.questions),
    });
    const total = await countRows(`SELECT COUNT(*) AS n FROM class_exams WHERE class_id = ?`, [cls.id]);
    audit(req, "class_exam.create", cls.class_key, { questions: created.questions, career: career?.nombre || "transversal" });
    res.json({
      success: true, claveClase: cls.class_key, claveExamen: created.examKey, titulo: title,
      carrera: career ? career.nombre : "Transversal (todas)", preguntas: created.questions,
      examenesEnLaClase: total, errores: parsed.errors,
    });
  }));

  // 4) Simulacro por carrera (GIFT) -------------------------------------
  router.post("/simulacros", wrap(async (req, res) => {
    const b = req.body || {};
    const title = String(b.titulo || "").trim();
    if (!title) return res.status(400).json({ success: false, message: "Falta el título del simulacro." });
    const { ok: careers, missing } = await resolveCareers([b.carrera].filter(Boolean));
    if (missing.length || careers.length !== 1) {
      return res.status(400).json({ success: false, message: `Indica UNA carrera válida${missing.length ? ` (no reconozco: ${missing.join(", ")})` : ""}.` });
    }
    const parsed = parseGift(String(b.gift || ""));
    if (!parsed.questions.length) {
      return res.status(400).json({ success: false, message: "No se encontró ninguna pregunta válida en el GIFT.", errores: parsed.errors });
    }
    if (parsed.questions.length > MAX_SIMULACRO_QUESTIONS) {
      return res.status(400).json({ success: false, message: `Máximo ${MAX_SIMULACRO_QUESTIONS} preguntas por simulacro.` });
    }
    if (b.soloRevisar) {
      return res.json({ success: true, revision: true, preguntas: parsed.questions.length, errores: parsed.errors });
    }
    const area = b.area ? normalizeClassThematicArea(b.area) : null;
    if (b.area && !area) return res.status(400).json({ success: false, message: `Área inválida. Usa una de: ${CLASS_THEMATIC_AREAS.join(" | ")}` });
    const draft = Boolean(b.borrador);
    const career = careers[0];
    // Sin examKey → saveGlobalExam SIEMPRE crea uno nuevo (nunca reemplaza otro).
    const { examKey } = await saveGlobalExam({
      title: title.slice(0, 400),
      description: String(b.descripcion || `Simulacro para ${career.nombre}`),
      thematicArea: area || "Mezcla de áreas",
      timeLimitMinutes: Math.min(Math.max(Number(b.minutos) || 15, 5), 600),
      status: draft ? "hidden" : "active",
      audienceCareerId: career.id,
      opensAt: b.abre ? String(b.abre) : undefined,
      closesAt: b.cierra ? String(b.cierra) : undefined,
      questions: giftToQuestions(parsed.questions),
    });
    audit(req, "simulacro.create", examKey, { title, career: career.nombre, draft, questions: parsed.questions.length });
    res.json({
      success: true, claveSimulacro: examKey, titulo: title, carrera: career.nombre,
      inscritosCarrera: career.inscritos, preguntas: parsed.questions.length, errores: parsed.errors,
      visibleParaAlumnos: !draft, abre: b.abre || null, cierra: b.cierra || null,
      aviso: draft ? "Guardado como BORRADOR (oculto): usa 'mostrar' para publicarlo." : undefined,
    });
  }));

  router.post("/simulacros/:examKey/mostrar", wrap(async (req, res) => {
    const key = String(req.params.examKey);
    const [rows] = await getPool().execute(`SELECT id, status FROM exams WHERE exam_key = ? LIMIT 1`, [key]);
    const ex = (rows as any[])[0];
    if (!ex) return res.status(404).json({ success: false, message: "No existe un simulacro con esa clave." });
    if (ex.status !== "hidden") return res.json({ success: true, message: "El simulacro ya era visible.", estado: ex.status });
    await getPool().execute(`UPDATE exams SET status = 'active' WHERE id = ?`, [ex.id]);
    audit(req, "simulacro.show", key, {});
    res.json({ success: true, claveSimulacro: key, estado: "active" });
  }));

  // 5) Lo último publicado ---------------------------------------------
  router.get("/ultimos", wrap(async (req, res) => {
    await ensureSchemaV2();
    const n = Math.min(Math.max(Number(req.query.n) || 5, 1), 30);
    const [cRows] = await getPool().execute(
      `SELECT c.id, c.class_key, c.title, c.class_date, c.thematic_area, c.lecturer, c.video_url, c.created_at, c.section,
              (SELECT COUNT(*) FROM class_exams ce WHERE ce.class_id = c.id) AS examenes,
              (SELECT COUNT(*) FROM group_class_access g WHERE g.class_id = c.id) AS grupos,
              (SELECT COUNT(*) FROM class_questions q JOIN class_exams e ON e.id = q.class_exam_id WHERE e.class_id = c.id) AS preguntas,
              (SELECT GROUP_CONCAT(ca.name ORDER BY ca.name SEPARATOR ', ')
                 FROM class_career_access x JOIN careers ca ON ca.id = x.career_id WHERE x.class_id = c.id) AS carreras
         FROM classes c ORDER BY c.created_at DESC, c.id DESC LIMIT ${n}`
    );
    const [eRows] = await getPool().execute(
      `SELECT e.exam_key, e.title, e.status, e.created_at, ca.name AS carrera,
              (SELECT COUNT(*) FROM exam_questions q WHERE q.exam_id = e.id) AS preguntas
         FROM exams e LEFT JOIN careers ca ON ca.id = e.audience_career_id
        ORDER BY e.created_at DESC LIMIT ${n}`
    );
    res.json({
      success: true,
      clases: (cRows as any[]).map((r) => ({
        claveClase: r.class_key, titulo: r.title, fecha: r.class_date, area: r.thematic_area,
        docente: r.lecturer || null, enlace: r.video_url || null, carreras: r.carreras || "(todas)",
        visibleParaAlumnos: Number(r.grupos) > 0, preguntasExamen: Number(r.preguntas || 0), creada: r.created_at,
        seccion: r.section === "videoteca" ? "Videoteca" : "Mis clases", examenes: Number(r.examenes || 0),
      })),
      simulacros: (eRows as any[]).map((r) => ({
        claveSimulacro: r.exam_key, titulo: r.title, carrera: r.carrera || "(todas)",
        estado: r.status, visibleParaAlumnos: r.status !== "hidden", preguntas: Number(r.preguntas || 0), creado: r.created_at,
      })),
    });
  }));

  // Cualquier otra ruta o método (incluido DELETE) → 404
  router.use((_req: Req, res: Res) => res.status(404).json({ success: false, message: "No encontrado." }));
  return router;
}
