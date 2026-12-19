#!/usr/bin/env node
// ============================================================
// cayces — comando local para publicar en CAYCES HUB sin abrir el navegador.
// No necesita instalar nada: solo Node.js 18 o superior.
//
// La dirección del aula y la clave se leen de un archivo PRIVADO en tu PC:
//   Windows:  C:\Users\<tu usuario>\.cayces.env
//   Mac/Linux: ~/.cayces.env
// con este contenido:
//   CAYCES_URL=https://caycestechnology.es
//   CAYCES_API_KEY=la-clave-secreta
// (Ese archivo no está en el repositorio ni en el servidor.)
// ============================================================
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const AYUDA = `
CAYCES HUB — comandos

  cayces carreras
      Lista carreras (con inscritos), grupos y áreas temáticas.

  cayces publicar-clase --titulo "..." --fecha 2026-12-15 --area "Salud Pública"
                        --carreras "Farmacia, Enfermería" --drive "https://drive.google.com/file/d/..."
                        [--docente "Liz Zevallos"] [--hora "7:00 pm"] [--duracion 120]
                        [--diapositivas "enlace del PDF en Drive"] [--seccion videoteca] [--borrador]
      Publica la clase en MIS CLASES (o en la Videoteca con --seccion videoteca).
      Con --borrador queda oculta para los alumnos. --carreras "todas" = transversal.

  cayces subir-examen --clase <claveClase> --gift examen.gift [--carrera "Obstetricia"] [--minutos 20] [--revisar]
      Agrega un examen post clase. Sin --carrera es TRANSVERSAL (todas las carreras).
      Una clase puede tener varios exámenes (uno por carrera). --revisar solo valida el GIFT.

  cayces examenes --clase <claveClase> --carpeta "C:\\ruta\\examenes" [--minutos 20] [--revisar]
      Sube un examen por cada carrera con inscritos usando <carrera>.gift de la carpeta
      (y transversal.gift si existe, para todas las carreras).

  cayces simulacro --carrera "Farmacia" --titulo "..." --gift simulacro.gift
                   [--minutos 120] [--abre "2026-12-19 08:00"] [--cierra "2026-12-21 23:59"] [--area "..."] [--borrador] [--revisar]
      Crea un simulacro visible solo para esa carrera. --abre = fecha/hora de apertura (hora Perú).

  cayces simulacros --titulo "Simulacro semana 3" --carpeta "C:\\ruta\\simulacros"
                    [--minutos 120] [--abre "2026-12-19 08:00"] [--cierra "2026-12-21 23:59"] [--borrador] [--revisar]
      Crea un simulacro por cada carrera CON inscritos, usando el archivo
      <carrera>.gift de la carpeta (ej. farmacia-y-bioquimica.gift o farmacia.gift).

  cayces ultimos [5]
      Muestra lo último publicado (clases y simulacros) para verificar.

  cayces mostrar-clase <claveClase>        Hace visible una clase en borrador.
  cayces mostrar-simulacro <claveSimulacro> Hace visible un simulacro en borrador.
`;

function loadConfig() {
  // Primero en tu carpeta de usuario; si no está, junto a este script.
  const homeFile = path.join(os.homedir(), ".cayces.env");
  const localFile = path.join(path.dirname(fileURLToPath(import.meta.url)), ".cayces.env");
  const file = fs.existsSync(homeFile) ? homeFile : (fs.existsSync(localFile) ? localFile : homeFile);
  const cfg = { CAYCES_URL: process.env.CAYCES_URL, CAYCES_API_KEY: process.env.CAYCES_API_KEY };
  if (fs.existsSync(file)) {
    for (const line of fs.readFileSync(file, "utf8").split(/\r?\n/)) {
      const m = line.match(/^\s*([A-Z_]+)\s*=\s*(.*?)\s*$/);
      if (m && !cfg[m[1]]) cfg[m[1]] = m[2].replace(/^["']|["']$/g, "");
    }
  }
  if (!cfg.CAYCES_URL || !cfg.CAYCES_API_KEY) {
    console.error(`Falta la configuración. Crea el archivo ${file} con:\nCAYCES_URL=https://caycestechnology.es\nCAYCES_API_KEY=tu-clave`);
    process.exit(2);
  }
  return { url: cfg.CAYCES_URL.replace(/\/+$/, ""), key: cfg.CAYCES_API_KEY };
}

function parseArgs(argv) {
  const out = { _: [] };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a.startsWith("--")) {
      const k = a.slice(2);
      const next = argv[i + 1];
      if (next === undefined || next.startsWith("--")) out[k] = true;
      else { out[k] = next; i++; }
    } else out._.push(a);
  }
  return out;
}

function need(args, ...keys) {
  const missing = keys.filter((k) => !args[k] || args[k] === true);
  if (missing.length) { console.error(`Falta: ${missing.map((k) => "--" + k).join(", ")}\n${AYUDA}`); process.exit(2); }
}

function readGift(file) {
  if (!fs.existsSync(file)) { console.error(`No encuentro el archivo: ${file}`); process.exit(2); }
  return fs.readFileSync(file, "utf8").replace(/^\uFEFF/, "");
}

async function call(cfg, method, route, body) {
  let res;
  try {
    res = await fetch(cfg.url + "/api/automation" + route, {
      method,
      headers: { "X-API-Key": cfg.key, ...(body ? { "Content-Type": "application/json" } : {}) },
      body: body ? JSON.stringify(body) : undefined,
    });
  } catch (e) {
    console.error(`No pude conectar con ${cfg.url}: ${e.message}`); process.exit(1);
  }
  let data = {};
  try { data = await res.json(); } catch { /* respuesta no JSON */ }
  if (res.status === 404 && data.message === "No encontrado.") {
    console.error("El aula respondió 'No encontrado': revisa la clave (CAYCES_API_KEY) o que la API esté activada en el servidor.");
    process.exit(1);
  }
  if (!res.ok || data.success === false) {
    console.error(`✗ ${data.message || "Error " + res.status}`);
    if (Array.isArray(data.errores) && data.errores.length) showErrors(data.errores);
    process.exit(1);
  }
  return data;
}

function showErrors(errs) {
  console.log(`  Avisos del GIFT (${errs.length}):`);
  for (const e of errs.slice(0, 15)) console.log(`   - línea ${e.line}: ${e.reason}`);
  if (errs.length > 15) console.log(`   … y ${errs.length - 15} más`);
}

const flag = (v) => v === true || v === "true" || v === "si" || v === "sí";

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const cmd = args._[0];
  if (!cmd || cmd === "ayuda" || cmd === "help" || args.help) { console.log(AYUDA); return; }
  const cfg = loadConfig();

  if (cmd === "carreras") {
    const d = await call(cfg, "GET", "/carreras");
    console.log("CARRERAS (inscritos activos)");
    for (const c of d.carreras) console.log(`  ${String(c.inscritos).padStart(4)}  ${c.nombre}   [${c.slug}]`);
    console.log("\nGRUPOS");
    for (const g of d.grupos) console.log(`  ${g.estado === "active" ? "●" : "○"} ${g.nombre} — ${g.carreras} (${g.alumnos} alumnos)`);
    console.log("\nÁREAS: " + d.areas.join(" | "));
    return;
  }

  if (cmd === "publicar-clase") {
    need(args, "titulo", "fecha", "area", "carreras", "drive");
    const d = await call(cfg, "POST", "/clases", {
      titulo: args.titulo, fecha: args.fecha, area: args.area,
      carreras: /^(todas|transversal)$/i.test(String(args.carreras).trim()) ? "__todas__" : String(args.carreras).split(","),
      enlaceDrive: args.drive, docente: args.docente, hora: args.hora, duracion: args.duracion,
      diapositivas: args.diapositivas === true ? undefined : args.diapositivas,
      seccion: args.seccion === true ? undefined : args.seccion,
      borrador: flag(args.borrador),
    });
    console.log(`✓ Clase creada: ${d.titulo}`);
    console.log(`  Clave: ${d.claveClase}   (úsala en: cayces subir-examen --clase ${d.claveClase} ...)`);
    console.log(`  Sección: ${d.seccion} · Fecha: ${d.fecha} · Área: ${d.area}${d.docente ? " · Docente: " + d.docente : ""}`);
    console.log(`  Carreras: ${d.carreras.join(", ")} · Grupos vinculados: ${d.gruposVinculados}`);
    console.log(`  Visible para alumnos: ${d.visibleParaAlumnos ? "SÍ" : "NO"}`);
    if (d.aviso) console.log(`  ⚠ ${d.aviso}`);
    return;
  }

  if (cmd === "subir-examen") {
    need(args, "clase", "gift");
    const d = await call(cfg, "POST", `/clases/${encodeURIComponent(args.clase)}/examen`, {
      gift: readGift(args.gift), minutos: args.minutos, titulo: args.titulo === true ? undefined : args.titulo,
      carrera: args.carrera === true ? undefined : args.carrera, soloRevisar: flag(args.revisar),
    });
    console.log(d.revision ? `✓ GIFT válido: ${d.preguntas} preguntas (no se subió nada)`
      : `✓ Examen subido para ${d.carrera}: ${d.preguntas} preguntas (clave ${d.claveExamen}) · exámenes en la clase: ${d.examenesEnLaClase}`);
    if (d.errores?.length) showErrors(d.errores);
    return;
  }

  if (cmd === "examenes") {
    need(args, "clase", "carpeta");
    const dir = String(args.carpeta);
    if (!fs.existsSync(dir)) { console.error(`No encuentro la carpeta: ${dir}`); process.exit(2); }
    const files = fs.readdirSync(dir).filter((f) => /\.(gift|txt)$/i.test(f));
    const norm = (x) => x.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/\.(gift|txt)$/, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
    const plan = [];
    const tf = files.find((f) => ["transversal", "todas"].includes(norm(f)));
    if (tf) plan.push({ carrera: undefined, nombre: "Transversal (todas)", file: tf });
    const { carreras } = await call(cfg, "GET", "/carreras");
    for (const c of carreras.filter((x) => x.inscritos > 0)) {
      const keys = [norm(c.slug), norm(c.nombre), norm(c.corto)];
      const f = files.find((x) => keys.includes(norm(x))) || files.find((x) => keys.some((k) => k.startsWith(norm(x)) && norm(x).length >= 4));
      if (f) plan.push({ carrera: c.id, nombre: c.nombre, file: f });
      else console.log(`· ${c.nombre} (${c.inscritos} inscritos): sin archivo .gift — omitido`);
    }
    let ok = 0;
    for (const p of plan) {
      const d = await call(cfg, "POST", `/clases/${encodeURIComponent(args.clase)}/examen`, {
        gift: readGift(path.join(dir, p.file)), minutos: args.minutos, carrera: p.carrera, soloRevisar: flag(args.revisar),
      });
      ok++;
      console.log(d.revision ? `✓ ${p.nombre}: ${p.file} válido (${d.preguntas} preguntas)` : `✓ ${p.nombre}: ${d.preguntas} preguntas · clave ${d.claveExamen}`);
      if (d.errores?.length) showErrors(d.errores);
    }
    if (!args.revisar) console.log(`\nExámenes subidos: ${ok}.`);
    return;
  }

  if (cmd === "simulacro") {
    need(args, "carrera", "titulo", "gift");
    const d = await call(cfg, "POST", "/simulacros", {
      carrera: args.carrera, titulo: args.titulo, gift: readGift(args.gift), minutos: args.minutos,
      abre: args.abre === true ? undefined : args.abre,
      cierra: args.cierra === true ? undefined : args.cierra,
      area: args.area === true ? undefined : args.area, borrador: flag(args.borrador), soloRevisar: flag(args.revisar),
    });
    if (d.revision) console.log(`✓ GIFT válido: ${d.preguntas} preguntas (no se subió nada)`);
    else {
      console.log(`✓ Simulacro creado para ${d.carrera}: ${d.titulo} (${d.preguntas} preguntas)`);
      console.log(`  Clave: ${d.claveSimulacro} · Visible: ${d.visibleParaAlumnos ? "SÍ" : "NO"} · Inscritos de la carrera: ${d.inscritosCarrera}`);
      if (d.aviso) console.log(`  ⚠ ${d.aviso}`);
    }
    if (d.errores?.length) showErrors(d.errores);
    return;
  }

  if (cmd === "simulacros") {
    need(args, "titulo", "carpeta");
    const dir = String(args.carpeta);
    if (!fs.existsSync(dir)) { console.error(`No encuentro la carpeta: ${dir}`); process.exit(2); }
    const files = fs.readdirSync(dir).filter((f) => f.toLowerCase().endsWith(".gift") || f.toLowerCase().endsWith(".txt"));
    const norm = (s) => s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/\.(gift|txt)$/, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
    const { carreras } = await call(cfg, "GET", "/carreras");
    const conInscritos = carreras.filter((c) => c.inscritos > 0);
    let creados = 0;
    for (const c of conInscritos) {
      const keys = [norm(c.slug), norm(c.nombre), norm(c.corto)];
      const f = files.find((x) => keys.includes(norm(x))) || files.find((x) => keys.some((k) => k.startsWith(norm(x)) && norm(x).length >= 4));
      if (!f) { console.log(`· ${c.nombre} (${c.inscritos} inscritos): sin archivo .gift en la carpeta — omitido`); continue; }
      const d = await call(cfg, "POST", "/simulacros", {
        carrera: c.id, titulo: `${args.titulo} — ${c.corto || c.nombre}`, gift: readGift(path.join(dir, f)),
        minutos: args.minutos, abre: args.abre === true ? undefined : args.abre,
        cierra: args.cierra === true ? undefined : args.cierra,
        borrador: flag(args.borrador), soloRevisar: flag(args.revisar),
      });
      if (d.revision) console.log(`✓ ${c.nombre}: ${f} válido (${d.preguntas} preguntas)`);
      else { creados++; console.log(`✓ ${c.nombre}: ${d.preguntas} preguntas · clave ${d.claveSimulacro}${d.visibleParaAlumnos ? "" : " (borrador)"}`); }
      if (d.errores?.length) showErrors(d.errores);
    }
    if (!args.revisar) console.log(`\nSimulacros creados: ${creados} de ${conInscritos.length} carreras con inscritos.`);
    return;
  }

  if (cmd === "ultimos") {
    const n = Number(args._[1] || args.n || 5);
    const d = await call(cfg, "GET", `/ultimos?n=${n}`);
    console.log("ÚLTIMAS CLASES");
    for (const c of d.clases) {
      console.log(`  ${c.visibleParaAlumnos ? "●" : "○ (borrador)"} ${c.fecha} · ${c.titulo}`);
      console.log(`     ${c.seccion} · clave ${c.claveClase} · ${c.carreras} · exámenes: ${c.examenes} (${c.preguntasExamen} preguntas)`);
    }
    console.log("\nÚLTIMOS SIMULACROS");
    for (const s of d.simulacros) {
      console.log(`  ${s.visibleParaAlumnos ? "●" : "○ (borrador)"} ${s.titulo} — ${s.carrera} · ${s.preguntas} preguntas · clave ${s.claveSimulacro}`);
    }
    return;
  }

  if (cmd === "prueba") {
    // Prueba completa en BORRADOR (invisible para alumnos).
    const gift = [
      "::P1:: PRUEBA API — ¿Qué significa UPSS? {", "=A. Unidad Productora de Servicios de Salud",
      "~B. Unidad Prestadora de Salud Sectorial", "~C. Unidad Pública de Servicios de Salud", "~D. Unidad Primaria de Servicios Sanitarios", "}", "",
      "::P2:: PRUEBA API — ¿Qué norma aprueba la NTS de Telesalud vigente? {", "~A. RM 308-2009/MINSA",
      "=B. RM 664-2025/MINSA", "~C. Ley 29973", "~D. NTS 127-MINSA", "}",
    ].join("\n");
    const { carreras } = await call(cfg, "GET", "/carreras");
    console.log(`1) Conexión OK. Carreras: ${carreras.length} · con inscritos: ${carreras.filter((c) => c.inscritos > 0).map((c) => `${c.corto} (${c.inscritos})`).join(", ")}`);
    const target = carreras.find((c) => c.inscritos > 0) || carreras[0];
    const cl = await call(cfg, "POST", "/clases", {
      titulo: "PRUEBA API - borrar", fecha: new Date().toISOString().slice(0, 10), area: "Salud Pública",
      carreras: [target.id], enlaceDrive: "https://drive.google.com/file/d/1PRUEBAprueba123456789/view", borrador: true,
    });
    console.log(`2) Clase de prueba creada (borrador): ${cl.claveClase} · visible: ${cl.visibleParaAlumnos ? "SÍ" : "NO"}`);
    const ex = await call(cfg, "POST", `/clases/${cl.claveClase}/examen`, { gift });
    console.log(`3) Examen post clase subido: ${ex.preguntas} preguntas`);
    const si = await call(cfg, "POST", "/simulacros", { carrera: target.id, titulo: "PRUEBA API - borrar", gift, borrador: true });
    console.log(`4) Simulacro de prueba creado para ${si.carrera} (borrador): ${si.claveSimulacro} · visible: ${si.visibleParaAlumnos ? "SÍ" : "NO"}`);
    const ul = await call(cfg, "GET", "/ultimos?n=3");
    const okC = ul.clases.some((c) => c.claveClase === cl.claveClase && c.preguntasExamen === ex.preguntas);
    const okS = ul.simulacros.some((s) => s.claveSimulacro === si.claveSimulacro);
    console.log(`5) Verificación en "últimos": clase ${okC ? "OK" : "NO ENCONTRADA"} · simulacro ${okS ? "OK" : "NO ENCONTRADO"}`);
    console.log(`\nPRUEBA ${okC && okS ? "SUPERADA ✓" : "CON PROBLEMAS ✗"}. Bórralas desde el panel (título "PRUEBA API - borrar").`);
    return;
  }

  if (cmd === "mostrar-clase") {
    const key = args._[1] || args.clase;
    if (!key) { console.error("Indica la clave de la clase."); process.exit(2); }
    const d = await call(cfg, "POST", `/clases/${encodeURIComponent(key)}/mostrar`);
    console.log(`✓ ${d.message || "Clase visible"} (grupos: ${d.gruposVinculados})`);
    return;
  }

  if (cmd === "mostrar-simulacro") {
    const key = args._[1] || args.simulacro;
    if (!key) { console.error("Indica la clave del simulacro."); process.exit(2); }
    const d = await call(cfg, "POST", `/simulacros/${encodeURIComponent(key)}/mostrar`);
    console.log(`✓ ${d.message || "Simulacro visible"}`);
    return;
  }

  console.error(`Comando desconocido: ${cmd}\n${AYUDA}`);
  process.exit(2);
}

main();
