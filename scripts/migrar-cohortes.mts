// Recrea en CAYCES HUB los grupos (cohortes) de Moodle: GRUPO <letra> - <carrera>, asigna a cada alumno
// y habilita en "Mis clases" solo las clases que su cohorte veía en Moodle. El resto del contenido
// (videoteca, etc.) queda disponible para todos los grupos.
// Uso: tsx migrar-cohortes.mts [--cargar]   (sin --cargar solo muestra el plan)
import fs from "fs";

const HOME = process.env.HOME as string;
const APP = `${HOME}/domains/caycestechnology.es/hbuilds/current/nodejs`;
for (const l of fs.readFileSync(`${HOME}/domains/caycestechnology.es/hbuilds/config/.env`, "utf8").split(/\r?\n/)) {
  const m = l.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*?)\s*$/);
  if (m && !(m[1] in process.env)) process.env[m[1]] = m[2].replace(/^["']|["']$/g, "");
}
const db: any = await import(`${APP}/db.ts`);
const p = db.getPool();
const CARGAR = process.argv.includes("--cargar");
const d = JSON.parse(fs.readFileSync(`${HOME}/h5pmig/cohortes.json`, "utf8"));
const norm = (t: string) => String(t || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, " ").trim();

// --- Aula: carreras, usuarios, grupo base, clases
const [crs] = await p.execute(`SELECT id, slug, name FROM careers`);
const careerBySlug = new Map((crs as any[]).map((c) => [c.slug, c]));
const [us] = await p.execute(`SELECT u.id, LOWER(TRIM(u.email)) e, u.full_name n, u.role, c.slug car FROM users u LEFT JOIN careers c ON c.id = u.career_id`);
const users = (us as any[]).filter((u) => u.role !== "admin");
const byEmail = new Map(users.map((u) => [u.e, u]));
const byName = new Map(users.map((u) => [norm(u.n), u]));
const byLocal = new Map(users.map((u) => [u.e.split("@")[0], u]));
const [base] = await p.execute(`SELECT id, name FROM career_groups WHERE name = 'GRUPO A MARZO' LIMIT 1`);
const baseId = String((base as any[])[0].id);
const [cls] = await p.execute(`SELECT id, class_key k, section FROM classes`);
const classByKey = new Map((cls as any[]).map((c) => [c.k, c]));
const [baseAcc] = await p.execute(`SELECT x.class_id, a.section, a.class_key k FROM group_class_access x JOIN classes a ON a.id = x.class_id WHERE x.group_id = ?`, [baseId]);
const migradas = new Set(Object.keys(d.clases));
// Contenido común para todos: todo lo que no es "Mis clases" + las clases de Mis clases creadas directamente en el aula.
const comunes = (baseAcc as any[]).filter((r) => r.section !== "mis_clases" || !migradas.has(r.k)).map((r) => String(r.class_id));

// --- Cohortes Moodle -> clave de grupo (letra + carrera/especialidad)
const letra = (n: string) => (n.match(/grupo\s+([a-z])\b/i)?.[1] || "?").toUpperCase();
const especialidad = (n: string) => { const s = norm(n); return s.includes("radiolog") ? "TM RADIOLOGÍA" : s.includes("terapia") ? "TM TERAPIA FÍSICA" : s.includes("lab") ? "TM LABORATORIO CLÍNICO" : null; };
const carreraCohorte = (c: any) => { const s = norm(c.nombre); if (s.includes("veterin")) return "medicina-veterinaria"; if (especialidad(c.nombre)) return "tecnologia-medica"; return c.carreras.length === 1 ? c.carreras[0] : null; };
const clasesDeCohorte = new Map<number, Set<string>>();
for (const [k, c] of Object.entries<any>(d.clases)) for (const id of c.cohortes || []) { if (!clasesDeCohorte.has(id)) clasesDeCohorte.set(id, new Set()); clasesDeCohorte.get(id)!.add(k); }

type G = { nombre: string; car: string; clases: Set<string>; alumnos: Map<string, any>; cohortes: string[] };
const grupos = new Map<string, G>();
const grupo = (L: string, car: string, esp: string | null) => {
  const nombre = `GRUPO ${L} - ${esp || String(careerBySlug.get(car)?.name || car).toUpperCase()}`;
  if (!grupos.has(nombre)) grupos.set(nombre, { nombre, car, clases: new Set(), alumnos: new Map(), cohortes: [] });
  return grupos.get(nombre)!;
};
// 1) Un grupo por cohorte con las clases que esa cohorte veía.
for (const c of d.cohortes) {
  const car = carreraCohorte(c); if (!car || !c.miembros.length) continue;
  const g = grupo(letra(c.nombre), car, especialidad(c.nombre));
  g.cohortes.push(c.nombre); for (const k of clasesDeCohorte.get(c.id) || []) g.clases.add(k);
}
// 2) Alumnos: por correo, luego usuario/nombre. Se ubican en el grupo de su letra y de SU carrera en el aula.
const sinCuenta: string[] = [], ajustes: string[] = [], asignado = new Map<string, string>();
const orden = [...d.cohortes].sort((a: any, b: any) => letra(a.nombre).localeCompare(letra(b.nombre)));
for (const c of orden) {
  const L = letra(c.nombre);
  for (const m of c.miembros) {
    const u = byEmail.get(m.e) || byLocal.get(String(m.u).toLowerCase()) || byName.get(norm(m.n));
    if (!u) { if (m.u !== "cayces") sinCuenta.push(`${m.n} (${m.e}) - ${c.nombre}`); continue; }
    if (asignado.has(u.id)) { ajustes.push(`${u.n}: estaba también en ${c.nombre}; se mantiene ${asignado.get(u.id)}`); continue; }
    const carC = carreraCohorte(c);
    const esp = u.car === "tecnologia-medica" ? especialidad(c.nombre) : null;
    const g = grupo(L, u.car, esp);
    if (carC && carC !== u.car) { ajustes.push(`${u.n}: cohorte ${c.nombre} pero en el aula es ${u.car} -> ${g.nombre}`); for (const k of clasesDeCohorte.get(c.id) || []) g.clases.add(k); }
    g.alumnos.set(u.id, u); asignado.set(u.id, g.nombre);
  }
}

// --- Plan
const ordenados = [...grupos.values()].sort((a, b) => a.nombre.localeCompare(b.nombre));
for (const g of ordenados) console.log(`${g.nombre.padEnd(42)} alumnos=${String(g.alumnos.size).padStart(2)} clases_propias=${g.clases.size}`);
console.log(`\nGrupos: ${ordenados.length} | alumnos ubicados: ${asignado.size} | contenido común por grupo: ${comunes.length}`);
const quedan = users.filter((u) => !asignado.has(u.id));
console.log(`\nSe quedan en GRUPO A MARZO (sin cohorte en Moodle): ${quedan.length}\n  ` + quedan.map((u) => `${u.n} <${u.e}>`).join("\n  "));
console.log(`\nAjustes:\n  ` + ajustes.join("\n  "));
console.log(`\nSin cuenta en el aula:\n  ` + sinCuenta.join("\n  "));

if (CARGAR) {
  const resumen: any[] = [];
  for (const g of ordenados) {
    const car = careerBySlug.get(g.car); if (!car) throw new Error(`carrera ${g.car}`);
    const [ex] = await p.execute(`SELECT id FROM career_groups WHERE name = ? LIMIT 1`, [g.nombre]);
    let gid = (ex as any[])[0]?.id ? String((ex as any[])[0].id) : "";
    if (!gid) gid = (await db.createGroup({ careerIds: [String(car.id)], name: g.nombre, description: `Migrado de Moodle: ${g.cohortes.join(", ") || "por carrera"}`, status: "active" })).insertId;
    const ids = [...new Set([...comunes, ...[...g.clases].map((k) => String(classByKey.get(k)?.id || "")).filter(Boolean)])];
    await p.execute(`DELETE FROM group_class_access WHERE group_id = ?`, [gid]);
    for (const cid of ids) await p.execute(
      `INSERT INTO group_class_access (group_id, class_id, can_video, can_slides, can_apuntes, can_base_legal, can_exam) VALUES (?, ?, TRUE, TRUE, TRUE, TRUE, TRUE)`, [gid, cid]);
    for (const u of g.alumnos.values()) await db.assignUserToGroup(u.id, gid);
    resumen.push({ g: g.nombre, id: gid, alumnos: g.alumnos.size, clases: ids.length });
  }
  fs.writeFileSync(`${HOME}/h5pmig/grupos_migrados.json`, JSON.stringify(resumen, null, 1));
  console.log(`\nCARGADO: ${resumen.length} grupos`);
}
process.exit(0);
