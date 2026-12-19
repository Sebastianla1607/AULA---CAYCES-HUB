// Importa a "Mis clases" las clases migradas desde Moodle (clases.json).
// Uso en el servidor:  tsx importar-moodle.ts            → solo revisa (no guarda nada)
//                      tsx importar-moodle.ts --cargar   → crea clases y exámenes
// Es idempotente: recuerda lo ya importado en importados.json y no lo repite.
import fs from "fs";
import crypto from "crypto";

const HOME = process.env.HOME as string;
const APP = `${HOME}/domains/caycestechnology.es/hbuilds/current/nodejs`;
const ENV = `${HOME}/domains/caycestechnology.es/hbuilds/config/.env`;
for (const line of fs.readFileSync(ENV, "utf8").split(/\r?\n/)) {
  const m = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*?)\s*$/);
  if (m && !(m[1] in process.env)) process.env[m[1]] = m[2].replace(/^["']|["']$/g, "");
}

const db: any = await import(`${APP}/db.ts`);
const { normalizeClassThematicArea } = await import(`${APP}/src/lib/classCatalog.ts`);

const CARGAR = process.argv.includes("--cargar");
const MESES = ["Ene", "Feb", "Mar", "Abr", "May", "Jun", "Jul", "Ago", "Sep", "Oct", "Nov", "Dic"];
const fecha = (iso: string) => {
  const [y, m, d] = iso.split("-").map(Number);
  return `${String(d).padStart(2, "0")} ${MESES[m - 1]} ${y}`;
};

const clases = JSON.parse(fs.readFileSync(`${HOME}/h5pmig/clases.json`, "utf8"));
const doneFile = `${HOME}/h5pmig/importados.json`;
const done: Record<string, string> = fs.existsSync(doneFile) ? JSON.parse(fs.readFileSync(doneFile, "utf8")) : {};

await db.ensureSchemaV2();
const pool = db.getPool();
const [crs] = await pool.execute("SELECT id, slug FROM careers");
const careers = crs as any[];
const groups = (await db.listGroups()).filter((g: any) => !g.status || g.status === "active");
const groupsFor = (ids: string[]) =>
  groups
    .filter((g: any) => {
      const gi = Array.isArray(g.careerIds) && g.careerIds.length ? g.careerIds.map(String) : [String(g.careerId || "")];
      return !ids.length || gi.some((x: string) => ids.includes(x));
    })
    .map((g: any) => String(g.id));
const careerId = (slug: string | null) => (slug ? String(careers.find((c) => c.slug === slug)?.id || "") || null : null);

const norm = (t: string) => String(t || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, " ").trim();
const [exR] = await pool.execute(`SELECT title, class_date FROM classes WHERE section = 'mis_clases'`);
const existentes = new Set((exR as any[]).map((r) => norm(r.title)));
console.log(`Clases que ya hay en Mis clases: ${(exR as any[]).length}`);

let nC = 0, nE = 0, nQ = 0;
for (const c of clases) {
  if (done[c.moodle]) { console.log(`= ya importada: ${c.titulo}`); continue; }
  if (existentes.has(norm(c.titulo))) { console.log(`= ya existe en el aula: ${c.titulo}`); continue; }
  const area = normalizeClassThematicArea(c.area);
  const carIds = (c.carreras || []).map((s: string) => careerId(s)).filter(Boolean) as string[];
  const faltan = (c.carreras || []).filter((s: string) => !careerId(s));
  const grupos = groupsFor(carIds);
  const slides = c.diapositivas?.[0]?.url || null;
  console.log(`${CARGAR ? "+" : "?"} ${fecha(c.fecha)} | ${area} | ${carIds.length ? c.carreras.join(",") : "todas"}${faltan.length ? " (NO EXISTE: " + faltan.join(",") + ")" : ""} | grupos ${grupos.length} | ${c.titulo} | ex ${c.examenes.length}`);
  if (!area) { console.log("  ! área no reconocida, se omite"); continue; }
  if (!CARGAR) { nC++; nE += c.examenes.length; continue; }

  const classKey = `class-${crypto.randomBytes(5).toString("hex")}`;
  const [areaR] = await pool.execute(`SELECT id FROM thematic_areas WHERE name = ? LIMIT 1`, [area]);
  await pool.execute(
    `INSERT INTO classes (class_key, thematic_area_id, title, lecturer, role, class_date,
       class_time, duration_minutes, thematic_area, segmentation, status, video_url,
       embed_url, preview_thumbnail, slides_pdf_url, slides_pdf_name, lecturer_photo, section)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [classKey, (areaR as any[])[0]?.id ?? null, c.titulo, "", "", fecha(c.fecha), c.hora || "", 120,
      area, "Transversal (85%)", "recorded", c.video, null, null, slides, slides ? "Diapositivas de la clase" : null, null, "mis_clases"]
  );
  const [idR] = await pool.execute(`SELECT id FROM classes WHERE class_key = ? LIMIT 1`, [classKey]);
  const classId = String((idR as any[])[0].id);
  await db.setClassCareers(classId, carIds);
  if (grupos.length) await db.setGroupsForClass(classId, grupos);
  for (const e of c.examenes) {
    const r = await db.addClassExam(classId, {
      title: e.titulo,
      description: "Evalúa lo aprendido en esta clase.",
      timeLimitMinutes: e.minutos || 20,
      careerId: careerId(e.carrera),
      questions: e.preguntas.map((q: any) => ({
        prompt: q.prompt, type: "multiple_choice", options: q.options, correctAnswer: q.correctAnswer,
        legalBasis: "", explanation: q.explanation || "", difficulty: "Basico", thematicArea: area,
      })),
    });
    nE++; nQ += r?.questions ?? e.preguntas.length;
  }
  done[c.moodle] = classKey;
  fs.writeFileSync(doneFile, JSON.stringify(done, null, 1));
  nC++;
}
console.log(`\n${CARGAR ? "CARGADAS" : "REVISADAS (sin guardar)"}: clases=${nC} examenes=${nE}${CARGAR ? " preguntas=" + nQ : ""}`);
process.exit(0);
