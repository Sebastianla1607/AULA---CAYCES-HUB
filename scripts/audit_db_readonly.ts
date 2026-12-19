/**
 * Auditoría MySQL/MariaDB estrictamente de solo lectura.
 * No imprime secretos ni datos personales.
 */
import fs from "node:fs";
import { fileURLToPath } from "node:url";
import * as db from "../db.ts";

type Result = { check: string; status: "OK" | "ERROR" | "WARNING"; details: string };
const results: Result[] = [];

async function check(name: string, fn: () => Promise<string>) {
  try {
    results.push({ check: name, status: "OK", details: await fn() });
  } catch (error: any) {
    results.push({ check: name, status: "ERROR", details: `${error?.code || ""} ${error?.message || error}`.trim() });
  }
}

async function scalar(sql: string): Promise<number> {
  const [rows]: any = await db.getPool().execute(sql);
  return Number(rows[0]?.total || 0);
}

function expectedTables(): string[] {
  const files = ["../sql/hostinger_mysql_schema.sql", "../sql/hostinger_mysql_addons.sql"];
  const names = new Set<string>();
  for (const relative of files) {
    const text = fs.readFileSync(fileURLToPath(new URL(relative, import.meta.url)), "utf8");
    for (const match of text.matchAll(/CREATE TABLE IF NOT EXISTS\s+`?([a-z0-9_]+)`?/gi)) names.add(match[1]);
  }
  return [...names].sort();
}

async function run() {
  await check("Conexión y servidor", async () => {
    const [rows]: any = await db.getPool().query("SELECT VERSION() AS version, DATABASE() AS db");
    return `MariaDB/MySQL ${rows[0].version}; base activa confirmada`;
  });

  let actualTables: string[] = [];
  await check("Tablas requeridas", async () => {
    const [rows]: any = await db.getPool().query(
      "SELECT table_name FROM information_schema.tables WHERE table_schema = DATABASE() ORDER BY table_name"
    );
    actualTables = rows.map((row: any) => String(row.TABLE_NAME || row.table_name));
    const missing = expectedTables().filter((name) => !actualTables.includes(name));
    if (missing.length) throw new Error(`Faltan: ${missing.join(", ")}`);
    return `${actualTables.length} tablas presentes; no falta ninguna tabla del esquema importado`;
  });

  await check("Estructura de users", async () => {
    const required = ["id", "full_name", "email", "phone", "career_id", "password_hash", "salt", "status", "role", "created_at"];
    const [rows]: any = await db.getPool().query(
      "SELECT column_name FROM information_schema.columns WHERE table_schema = DATABASE() AND table_name = 'users'"
    );
    const columns = rows.map((row: any) => String(row.COLUMN_NAME || row.column_name));
    const missing = required.filter((name) => !columns.includes(name));
    if (missing.length) throw new Error(`Columnas ausentes: ${missing.join(", ")}`);
    return `${required.length} columnas críticas verificadas`;
  });

  const integrityChecks: Array<[string, string]> = [
    ["Correos duplicados", "SELECT COUNT(*) AS total FROM (SELECT email FROM users GROUP BY LOWER(email) HAVING COUNT(*) > 1) d"],
    ["Usuarios con carrera inexistente", "SELECT COUNT(*) AS total FROM users u LEFT JOIN careers c ON c.id=u.career_id WHERE u.career_id IS NOT NULL AND c.id IS NULL"],
    ["Sesiones con usuario inexistente", "SELECT COUNT(*) AS total FROM sessions s LEFT JOIN users u ON u.id=s.user_id WHERE u.id IS NULL"],
    ["Grupos con carrera inexistente", "SELECT COUNT(*) AS total FROM career_groups g LEFT JOIN careers c ON c.id=g.career_id WHERE c.id IS NULL"],
    ["Asignaciones usuario-grupo inválidas", "SELECT COUNT(*) AS total FROM user_groups ug LEFT JOIN users u ON u.id=ug.user_id LEFT JOIN career_groups g ON g.id=ug.group_id WHERE u.id IS NULL OR g.id IS NULL"],
    ["Asignaciones grupo-carrera inválidas", "SELECT COUNT(*) AS total FROM career_group_careers gc LEFT JOIN career_groups g ON g.id=gc.group_id LEFT JOIN careers c ON c.id=gc.career_id WHERE g.id IS NULL OR c.id IS NULL"],
    ["Roles de usuario inválidos", "SELECT COUNT(*) AS total FROM users WHERE role NOT IN ('admin','student') OR role IS NULL"],
    ["Estados de usuario inválidos", "SELECT COUNT(*) AS total FROM users WHERE status NOT IN ('pending','active','blocked') OR status IS NULL"],
    ["Hashes de contraseña incompletos", "SELECT COUNT(*) AS total FROM users WHERE CHAR_LENGTH(password_hash) <> 128 OR CHAR_LENGTH(salt) <> 32"],
  ];
  for (const [name, sql] of integrityChecks) {
    await check(name, async () => {
      const total = await scalar(sql);
      if (total !== 0) throw new Error(`${total} registro(s) inválido(s)`);
      return "0 registros inválidos";
    });
  }

  await check("Estado físico de tablas", async () => {
    if (!actualTables.length) throw new Error("No se pudo obtener la lista de tablas");
    const quoted = actualTables.map((name) => `\`${name.replaceAll("`", "``")}\``).join(",");
    const [rows]: any = await db.getPool().query(`CHECK TABLE ${quoted} QUICK`);
    const bad = rows.filter((row: any) => String(row.Msg_type || row.msg_type).toLowerCase() !== "status" || String(row.Msg_text || row.msg_text).toLowerCase() !== "ok");
    if (bad.length) throw new Error(`${bad.length} resultado(s) no OK`);
    return `${actualTables.length} tablas reportan OK`;
  });

  const smoke: Array<[string, () => Promise<any>]> = [
    ["Carreras", db.listCareers],
    ["Usuarios", db.listAllUsers],
    ["Grupos", () => db.listGroups()],
    ["Áreas temáticas", db.adminListAreas],
    ["Clases", db.adminListClasses],
    ["Exámenes", db.listGlobalExams],
    ["Biblioteca", db.listLibraryAdmin],
    ["H5P", db.listH5PAdmin],
    ["Mazos de flashcards", db.listDecksAdmin],
    ["Temas de flashcards", () => db.listFlashcardTopicsAdmin()],
    ["Lotes clínicos", db.listClinicalBatchesAdmin],
    ["CMS", db.getCmsAdmin],
    ["Estadísticas", db.getSystemStats],
    ["Docentes", db.adminListTeachers],
    ["Banqueos", db.adminListBanqueoSessions],
    ["Temas clínicos", () => db.listClinicalTopicsAdmin()],
    ["Recursos visuales", db.listLoginVisualAssets],
  ];
  for (const [name, fn] of smoke) {
    await check(`Consulta de aplicación: ${name}`, async () => {
      const value = await fn();
      const count = Array.isArray(value) ? value.length : value && typeof value === "object" ? Object.keys(value).length : 0;
      return `consulta ejecutada (${count} resultado(s)/secciones)`;
    });
  }

  await check("Tabla usada por flashcards avanzadas", async () => {
    await db.getPool().query("SELECT 1 FROM flashcards LIMIT 0");
    return "tabla flashcards disponible";
  });
  await check("Orden de diapositivas por día", async () => {
    await db.getPool().query("SELECT id FROM class_slides ORDER BY (day_id IS NULL) ASC, day_id ASC, slide_number ASC LIMIT 1");
    return "consulta compatible";
  });

  console.table(results);
  const errors = results.filter((item) => item.status === "ERROR");
  console.log(JSON.stringify({ checks: results.length, ok: results.length - errors.length, errors: errors.length }, null, 2));
  process.exitCode = errors.length ? 2 : 0;
}

run()
  .catch((error) => {
    console.error("[audit-db-readonly]", error?.message || error);
    process.exitCode = 1;
  })
  .finally(async () => {
    try { await db.getPool().end(); } catch { /* noop */ }
  });
