// ============================================================
// DB.TS — MYSQL / MARIADB (HOSTINGER)
// El adaptador convierte las expresiones PostgreSQL heredadas que aún usan
// algunas consultas del proyecto.
// ============================================================
import mysql from "mysql2/promise";
import dotenv from "dotenv";
import crypto from "crypto";

dotenv.config();

let pool: mysql.Pool | null = null;

/** Convierte las extensiones PostgreSQL aún presentes en consultas históricas. */
export function adaptSql(sql: string): { sql: string; returnsId: boolean } {
  const returnsId = /\sRETURNING\s+id\s*;?\s*$/i.test(sql);
  let out = sql.replace(/\sRETURNING\s+id\s*;?\s*$/i, "");
  out = out.replace(/\bILIKE\b/gi, "LIKE");
  out = out.replace(/\?::(uuid\[\]|text\[\]|uuid|text|jsonb|date|int)/gi, (match) => {
    if (/date/i.test(match)) return "DATE(?)";
    if (/int/i.test(match)) return "CAST(? AS SIGNED)";
    return "?";
  });
  out = out.replace(/'\[\]'::jsonb/gi, "JSON_ARRAY()");
  out = out.replace(/NOW\(\) \+ \(CAST\(\? AS SIGNED\) \* INTERVAL '1 day'\)/gi, "DATE_ADD(NOW(), INTERVAL ? DAY)");
  out = out.replace(/\(DATE\(\?\) \+ INTERVAL '1 day'\)/gi, "DATE_ADD(DATE(?), INTERVAL 1 DAY)");
  out = out.replace(/EXTRACT\(EPOCH FROM \(NOW\(\) - started_at\)\)::int/gi, "TIMESTAMPDIFF(SECOND, started_at, NOW())");
  out = out.replace(/\bRANDOM\(\)/gi, "RAND()");
  out = out.replace(/COALESCE\((\w+), JSON_ARRAY\(\)\) \|\| \?/gi, "JSON_ARRAY_APPEND(COALESCE($1, JSON_ARRAY()), '$', CAST(? AS JSON))");
  if (/ON\s+CONFLICT[\s\S]*?DO\s+NOTHING/i.test(out)) {
    out = out.replace(/^\s*INSERT\s+INTO/i, (part) => part.replace(/INSERT\s+INTO/i, "INSERT IGNORE INTO"));
    out = out.replace(/\s+ON\s+CONFLICT(?:\s*\([^)]*\))?\s+DO\s+NOTHING/gi, "");
  }
  out = out.replace(/ON\s+CONFLICT(?:\s*\([^)]*\))?\s+DO\s+UPDATE\s+SET/gi, "ON DUPLICATE KEY UPDATE");
  out = out.replace(/EXCLUDED\.([a-z_]+)/gi, "VALUES($1)");
  return { sql: out, returnsId };
}

// MySQL almacena listas de etiquetas, carreras y grupos como JSON.
function mysqlJsonArray(value: unknown): string {
  let items: unknown[] = [];
  if (Array.isArray(value)) items = value;
  else if (typeof value === "string" && value.trim()) {
    try {
      const parsed = JSON.parse(value);
      if (Array.isArray(parsed)) items = parsed;
    } catch { items = [value]; }
  }
  return JSON.stringify(items.map(item => String(item ?? "")));
}

export function getPool(): any {
  if (!pool) {
    pool = mysql.createPool({
      host: process.env.DB_HOST || "localhost",
      port: Number(process.env.DB_PORT || 3306),
      user: process.env.DB_USER || "root",
      password: process.env.DB_PASSWORD || "",
      database: process.env.DB_NAME || "cayces_aula",
      waitForConnections: true,
      connectionLimit: Number(process.env.DB_CONNECTION_LIMIT || 5),
      queueLimit: 0,
      connectTimeout: 10000,
      charset: "utf8mb4",
    });
    (pool as any).execute = async (sql: string, params: any[] = []) => {
      const adapted = adaptSql(sql);
      for (let attempt = 0; attempt < 3; attempt++) {
        try {
          const [rows, fields] = await (pool as mysql.Pool).query(adapted.sql, params);
          if (adapted.returnsId && !Array.isArray(rows)) return [[{ id: (rows as mysql.ResultSetHeader).insertId }], fields];
          return [rows, fields];
        } catch (err: any) {
          const isTimeout = ["ETIMEDOUT", "ECONNREFUSED", "PROTOCOL_CONNECTION_LOST"].includes(err.code);
          if (isTimeout && attempt < 2) {
            await new Promise(r => setTimeout(r, 500 * (attempt + 1)));
            continue;
          }
          throw err;
        }
      }
    };
  }
  return pool;
}

export async function testDatabaseConnection(): Promise<boolean> {
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const c = await getPool().getConnection();
      await c.query("SELECT 1");
      c.release();
      return true;
    } catch (err) {
      if (attempt < 2) await new Promise(r => setTimeout(r, 1000 * (attempt + 1)));
    }
  }
  console.error("[DB] No se pudo conectar a MySQL tras reintentos.");
  return false;
}

export function hashPassword(password: string): { hash: string; salt: string } {
  const salt = crypto.randomBytes(16).toString("hex");
  const hash = crypto.scryptSync(password, salt, 64).toString("hex");
  return { hash, salt };
}

export function verifyPassword(password: string, salt: string, expectedHash: string): boolean {
  const hash = crypto.scryptSync(password, salt, 64).toString("hex");
  const a = Buffer.from(hash, "hex");
  const b = Buffer.from(expectedHash, "hex");
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

export function generateActivationCode(): string {
  return crypto.randomInt(100000, 999999).toString();
}

export function generateSessionToken(): string {
  return crypto.randomBytes(48).toString("hex");
}

const slugify = (s: string) =>
  s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 100);

const newClassKey = () => "cls-" + crypto.randomBytes(4).toString("hex");

const b = (v: any): boolean => Boolean(v === 1 || v === true || v === "1");
const safeJsonParse = (v: any, fallback: any = null) => {
  if (v === null || v === undefined) return fallback;
  if (typeof v === "object") return v;
  try { return JSON.parse(v); } catch { return fallback; }
};

export async function findCareerBySlug(slug: string) {
  const [rows] = await getPool().execute("SELECT * FROM careers WHERE slug = ? LIMIT 1", [slug]);
  return (rows as any[])[0] || null;
}

export async function listCareers() {
  const [rows] = await getPool().execute("SELECT * FROM careers ORDER BY name ASC");
  return (rows as any[]).map((r) => ({
    id: r.id, slug: r.slug, name: r.name, shortName: r.short_name,
    color: r.color, gradient: r.gradient, icon: r.icon, description: r.description || "",
  }));
}

export async function createCareer(d: { name: string; shortName?: string; icon?: string; color?: string; gradient?: string; description?: string }) {
  const slug = slugify(d.name);
  if (!slug) throw new Error("Nombre de carrera inválido.");
  const newRowId = crypto.randomUUID();
  await getPool().execute(
    `INSERT INTO careers (id, slug, name, short_name, icon, color, gradient, description)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    [newRowId, slug, d.name.trim(), d.shortName?.trim() || d.name.trim(), d.icon || "Stethoscope",
     d.color || "#13aacd", d.gradient || "from-cyan-600 to-sky-400", d.description || ""]
  );
  return { insertId: newRowId };
}

export async function updateCareer(id: string, d: { name?: string; shortName?: string; icon?: string; color?: string; gradient?: string; description?: string }) {
  const fields: Record<string, any> = {
    name: d.name?.trim(), short_name: d.shortName?.trim(), icon: d.icon,
    color: d.color, gradient: d.gradient, description: d.description,
  };
  if (d.name?.trim()) fields.slug = slugify(d.name);
  const sets: string[] = [];
  const vals: any[] = [];
  for (const [k, v] of Object.entries(fields)) {
    if (v !== undefined) { sets.push(`${k} = ?`); vals.push(v); }
  }
  if (!sets.length) return;
  vals.push(id);
  await getPool().execute(`UPDATE careers SET ${sets.join(", ")} WHERE id = ?`, vals);
}

export async function deleteCareer(id: string): Promise<{ ok: boolean; reason?: string }> {
  const [inUse]: any = await getPool().execute(
    `SELECT
       (SELECT COUNT(*) FROM users WHERE career_id = ?) AS users_count,
       (SELECT COUNT(*) FROM career_groups WHERE career_id = ?) AS groups_count`,
    [id, id]
  );
  const row = (inUse as any[])[0];
  if (Number(row?.users_count || 0) > 0 || Number(row?.groups_count || 0) > 0) {
    return { ok: false, reason: "No se puede eliminar: hay alumnos o grupos asociados a esta carrera." };
  }
  await getPool().execute("DELETE FROM careers WHERE id = ?", [id]);
  return { ok: true };
}

export async function findUserByEmail(email: string) {
  const [rows] = await getPool().execute("SELECT * FROM users WHERE email = ? LIMIT 1", [email]);
  return (rows as any[])[0] || null;
}

export async function findUserByToken(token: string) {
  await ensureSchemaV2().catch(() => {});
  const [rows] = await getPool().execute(
    `SELECT u.*, ${DEMO_SECONDS_SQL}, c.name AS career_name, c.slug AS career_slug, c.color AS career_color,
            c.gradient AS career_gradient, c.icon AS career_icon
     FROM sessions s
     JOIN users u ON u.id = s.user_id
     JOIN careers c ON c.id = u.career_id
     WHERE s.token = ? AND (s.expires_at IS NULL OR s.expires_at > NOW())
     LIMIT 1`,
    [token]
  );
  return (rows as any[])[0] || null;
}

export async function updateUserPassword(userId: string, password: string): Promise<boolean> {
  const { hash, salt } = hashPassword(password);
  await getPool().execute(
    `UPDATE users SET password_hash = ?, salt = ? WHERE id = ?`,
    [hash, salt, userId]
  );
  return true;
}

export async function listAllUsers() {
  const [rows] = await getPool().execute(
    `SELECT u.id, u.full_name, u.email, u.phone, u.status,
            c.name AS career_name, c.color AS career_color, u.created_at
     FROM users u JOIN careers c ON c.id = u.career_id
     ORDER BY u.id`
  );
  return rows;
}

// ============================================================
// PROGRESO POR ALUMNO
// ============================================================

export async function getStudentProgress(userId: string) {
  const [rows] = await getPool().execute(
    `SELECT progress_json FROM student_progress WHERE user_id = ? LIMIT 1`,
    [userId]
  );
  const row = (rows as any[])[0];
  if (!row) return null;
  try {
    return typeof row.progress_json === "string" ? JSON.parse(row.progress_json) : row.progress_json;
  } catch {
    return null;
  }
}

export async function saveStudentProgress(userId: string, progress: any): Promise<boolean> {
  const json = JSON.stringify(progress);
  await getPool().execute(
    `INSERT INTO student_progress (user_id, progress_json) VALUES (?, ?)
     ON DUPLICATE KEY UPDATE progress_json = VALUES(progress_json), updated_at = NOW()`,
    [userId, json]
  );
  return true;
}

// ============================================================
// PRUEBAS GRATUITAS
// Las restricciones se calculan en el servidor y se vuelven a validar en cada
// endpoint de contenido. Una tarjeta bloqueada en React no es una barrera de
// seguridad: esta política sí lo es.
// ============================================================
export type FreeTrialPolicy = {
  isTrial: true;
  status: "pending" | "active" | "finished" | "disabled";
  effectiveStatus: "pending" | "active" | "finished" | "disabled";
  requestedAt: string | null;
  activatedAt: string | null;
  expiresAt: string | null;
  lastAccessAt: string | null;
  assignedClassKey: string | null;
  assignedFlashcardDeckKey: string | null;
  assignedClinicalTopicId: string | null;
  assignedH5pContentKey: string | null;
  assignedBanqueoSessionId: string | null;
  assignedExamKey: string | null;
  startedClassKey: string | null;
  startedClassAt: string | null;
  openedContent: Array<{ type: string; key: string; openedAt: string }>;
};

export async function isFreeTrialStorageReady(): Promise<boolean> {
  try {
    const [rows] = await getPool().execute(
      `SELECT table_name FROM information_schema.tables
       WHERE table_schema = DATABASE() AND table_name IN ('free_trial_accounts', 'free_trial_settings')`
    );
    return (rows as any[]).length === 2;
  } catch {
    return false;
  }
}

function toFreeTrialPolicy(row: any): FreeTrialPolicy | null {
  if (!row) return null;
  const status = String(row.status || "pending") as FreeTrialPolicy["status"];
  const expiresAt = row.expires_at ? new Date(row.expires_at) : null;
  const effectiveStatus = status === "active" && expiresAt && expiresAt.getTime() <= Date.now()
    ? "finished"
    : status;
  let openedContent: FreeTrialPolicy["openedContent"] = [];
  try {
    const raw = typeof row.opened_content_json === "string" ? JSON.parse(row.opened_content_json) : row.opened_content_json;
    if (Array.isArray(raw)) openedContent = raw.filter((item) => item && typeof item.type === "string" && typeof item.key === "string").slice(-100);
  } catch { /* conserva arreglo vacío si existe contenido histórico inválido */ }
  return {
    isTrial: true,
    status,
    effectiveStatus,
    requestedAt: row.requested_at ? new Date(row.requested_at).toISOString() : null,
    activatedAt: row.activated_at ? new Date(row.activated_at).toISOString() : null,
    expiresAt: row.expires_at ? new Date(row.expires_at).toISOString() : null,
    lastAccessAt: row.last_access_at ? new Date(row.last_access_at).toISOString() : null,
    assignedClassKey: row.assigned_class_key || row.default_class_key || null,
    assignedFlashcardDeckKey: row.assigned_flashcard_deck_key || row.default_flashcard_deck_key || null,
    assignedClinicalTopicId: row.assigned_clinical_topic_id || row.default_clinical_topic_id || null,
    assignedH5pContentKey: row.assigned_h5p_content_key || row.default_h5p_content_key || null,
    assignedBanqueoSessionId: String(row.assigned_banqueo_session_id || row.default_banqueo_session_id || "") || null,
    assignedExamKey: row.assigned_exam_key || row.default_exam_key || null,
    startedClassKey: row.started_class_key || null,
    startedClassAt: row.started_class_at ? new Date(row.started_class_at).toISOString() : null,
    openedContent,
  };
}

// Desde dic-2026 la "prueba gratuita por contenido" fue REEMPLAZADA por el
// acceso DEMO de 48 h (users.access_type = 'demo'). Las tablas antiguas se
// conservan intactas, pero ya no restringen a nadie.
export const LEGACY_FREE_TRIAL_ENABLED = false;

export async function getFreeTrialPolicy(userId: string): Promise<FreeTrialPolicy | null> {
  if (!LEGACY_FREE_TRIAL_ENABLED) return null;
  if (!(await isFreeTrialStorageReady())) return null;
  const [rows] = await getPool().execute(
    `SELECT t.*, s.default_class_key, s.default_flashcard_deck_key, s.default_clinical_topic_id,
            s.default_h5p_content_key, s.default_banqueo_session_id, s.default_exam_key
       FROM free_trial_accounts t
       CROSS JOIN free_trial_settings s
      WHERE t.user_id = ? LIMIT 1`,
    [userId]
  );
  const policy = toFreeTrialPolicy((rows as any[])[0]);
  if (policy?.status === "active" && policy.effectiveStatus === "finished") {
    await getPool().execute(
      `UPDATE free_trial_accounts SET status = 'finished', finished_at = COALESCE(finished_at, NOW()), updated_at = NOW()
        WHERE user_id = ? AND status = 'active'`, [userId]
    );
  }
  return policy;
}

export async function canFreeTrialOpen(userId: string, type: "class" | "flashcard" | "clinical" | "h5p" | "banqueo" | "exam", key: string): Promise<{ allowed: boolean; policy: FreeTrialPolicy | null }> {
  const policy = await getFreeTrialPolicy(userId);
  if (!policy) return { allowed: true, policy: null };
  if (policy.effectiveStatus !== "active") return { allowed: false, policy };
  const allowedKey = {
    class: policy.assignedClassKey,
    flashcard: policy.assignedFlashcardDeckKey,
    clinical: policy.assignedClinicalTopicId,
    h5p: policy.assignedH5pContentKey,
    banqueo: policy.assignedBanqueoSessionId,
    exam: policy.assignedExamKey,
  }[type];
  return { allowed: Boolean(allowedKey && String(allowedKey) === String(key)), policy };
}

export async function recordFreeTrialContentOpen(userId: string, type: string, key: string): Promise<void> {
  if (!(await isFreeTrialStorageReady())) return;
  const event = JSON.stringify({ type: String(type).slice(0, 30), key: String(key).slice(0, 160), openedAt: new Date().toISOString() });
  await getPool().execute(
    `UPDATE free_trial_accounts
        SET last_access_at = NOW(),
            started_class_key = CASE WHEN ? = 'class' THEN COALESCE(started_class_key, ?) ELSE started_class_key END,
            started_class_at = CASE WHEN ? = 'class' THEN COALESCE(started_class_at, NOW()) ELSE started_class_at END,
            opened_content_json = COALESCE(opened_content_json, '[]'::jsonb) || ?::jsonb,
            updated_at = NOW()
      WHERE user_id = ? AND status = 'active'`,
    [type, key, type, `[${event}]`, userId]
  );
}

export async function getFreeTrialSettings() {
  if (!(await isFreeTrialStorageReady())) return null;
  const [rows] = await getPool().execute(`SELECT * FROM free_trial_settings WHERE singleton = TRUE LIMIT 1`);
  return (rows as any[])[0] || null;
}

export async function saveFreeTrialSettings(input: Record<string, any>) {
  if (!(await isFreeTrialStorageReady())) throw new Error("Falta ejecutar la migración de pruebas gratuitas de MySQL.");
  const data = {
    defaultClassKey: input.defaultClassKey || null,
    defaultFlashcardDeckKey: input.defaultFlashcardDeckKey || null,
    defaultClinicalTopicId: input.defaultClinicalTopicId || null,
    defaultH5pContentKey: input.defaultH5pContentKey || null,
    defaultBanqueoSessionId: input.defaultBanqueoSessionId ? Number(input.defaultBanqueoSessionId) : null,
    defaultExamKey: input.defaultExamKey || null,
    defaultDurationDays: Math.min(90, Math.max(1, Number(input.defaultDurationDays) || 7)),
  };
  await getPool().execute(
    `INSERT INTO free_trial_settings (singleton, default_class_key, default_flashcard_deck_key, default_clinical_topic_id, default_h5p_content_key, default_banqueo_session_id, default_exam_key, default_duration_days, updated_at)
     VALUES (TRUE, ?, ?, ?, ?, ?, ?, ?, NOW())
     ON DUPLICATE KEY UPDATE
       default_class_key = VALUES(default_class_key),
       default_flashcard_deck_key = VALUES(default_flashcard_deck_key),
       default_clinical_topic_id = VALUES(default_clinical_topic_id),
       default_h5p_content_key = VALUES(default_h5p_content_key),
       default_banqueo_session_id = VALUES(default_banqueo_session_id),
       default_exam_key = VALUES(default_exam_key),
       default_duration_days = VALUES(default_duration_days),
       updated_at = NOW()`,
    [data.defaultClassKey, data.defaultFlashcardDeckKey, data.defaultClinicalTopicId, data.defaultH5pContentKey, data.defaultBanqueoSessionId, data.defaultExamKey, data.defaultDurationDays]
  );
}

export async function listFreeTrialAccounts(filters: { search?: string; status?: string; from?: string; to?: string } = {}) {
  if (!(await isFreeTrialStorageReady())) return [];
  const values: any[] = [];
  const terms: string[] = [];
  if (filters.search?.trim()) {
    values.push(`%${filters.search.trim()}%`);
    terms.push(`(u.full_name ILIKE ? OR u.email ILIKE ? OR u.phone ILIKE ?)`);
    values.push(values[values.length - 1], values[values.length - 1]);
  }
  if (filters.status && ["pending", "active", "finished", "disabled"].includes(filters.status)) {
    values.push(filters.status);
    terms.push(`t.status = ?`);
  }
  if (/^\d{4}-\d{2}-\d{2}$/.test(String(filters.from || ""))) {
    values.push(filters.from);
    terms.push(`t.requested_at >= ?::date`);
  }
  if (/^\d{4}-\d{2}-\d{2}$/.test(String(filters.to || ""))) {
    values.push(filters.to);
    terms.push(`t.requested_at < (?::date + INTERVAL '1 day')`);
  }
  const [rows] = await getPool().execute(
    `SELECT t.*, u.full_name, u.email, u.phone, c.name AS career_name
       FROM free_trial_accounts t
       JOIN users u ON u.id = t.user_id
       LEFT JOIN careers c ON c.id = u.career_id
       ${terms.length ? `WHERE ${terms.join(" AND ")}` : ""}
       ORDER BY t.requested_at DESC`,
    values
  );
  return (rows as any[]).map((row) => ({ ...toFreeTrialPolicy(row), userId: row.user_id, fullName: row.full_name, email: row.email, phone: row.phone, careerName: row.career_name || "", adminNote: row.admin_note || "" }));
}

export async function saveFreeTrialAccount(userId: string, input: Record<string, any>) {
  if (!(await isFreeTrialStorageReady())) throw new Error("Falta ejecutar la migración de pruebas gratuitas de MySQL.");
  const status = ["pending", "active", "finished", "disabled"].includes(String(input.status)) ? String(input.status) : "pending";
  const duration = Math.min(90, Math.max(1, Number(input.durationDays) || 7));
  await getPool().execute(
    `INSERT INTO free_trial_accounts (user_id, status, activated_at, expires_at, finished_at, disabled_at, assigned_class_key, assigned_flashcard_deck_key, assigned_clinical_topic_id, assigned_h5p_content_key, assigned_banqueo_session_id, assigned_exam_key, admin_note, updated_at)
     VALUES (?, ?, CASE WHEN ? = 'active' THEN NOW() ELSE NULL END, CASE WHEN ? = 'active' THEN DATE_ADD(NOW(), INTERVAL ? DAY) ELSE NULL END, CASE WHEN ? = 'finished' THEN NOW() ELSE NULL END, CASE WHEN ? = 'disabled' THEN NOW() ELSE NULL END, ?, ?, ?, ?, ?, ?, ?, NOW())
     ON DUPLICATE KEY UPDATE
       activated_at = CASE WHEN VALUES(status) = 'active' AND status <> 'active' THEN NOW() ELSE activated_at END,
       expires_at = CASE WHEN VALUES(status) = 'active' THEN DATE_ADD(NOW(), INTERVAL ? DAY) ELSE expires_at END,
       finished_at = CASE WHEN VALUES(status) = 'finished' THEN NOW() ELSE finished_at END,
       disabled_at = CASE WHEN VALUES(status) = 'disabled' THEN NOW() ELSE disabled_at END,
       assigned_class_key = VALUES(assigned_class_key),
       assigned_flashcard_deck_key = VALUES(assigned_flashcard_deck_key),
       assigned_clinical_topic_id = VALUES(assigned_clinical_topic_id),
       assigned_h5p_content_key = VALUES(assigned_h5p_content_key),
       assigned_banqueo_session_id = VALUES(assigned_banqueo_session_id),
       assigned_exam_key = VALUES(assigned_exam_key),
       admin_note = VALUES(admin_note),
       updated_at = NOW(),
       status = VALUES(status)`,
    [userId, status, status, status, duration, status, status, input.assignedClassKey || null, input.assignedFlashcardDeckKey || null, input.assignedClinicalTopicId || null, input.assignedH5pContentKey || null, input.assignedBanqueoSessionId ? Number(input.assignedBanqueoSessionId) : null, input.assignedExamKey || null, String(input.adminNote || "").slice(0, 2000), duration]
  );
}

export async function requestFreeTrialByEmail(email: string): Promise<void> {
  if (!(await isFreeTrialStorageReady())) return;
  const [users] = await getPool().execute(`SELECT id FROM users WHERE LOWER(email) = LOWER(?) LIMIT 1`, [email]);
  const user = (users as any[])[0];
  if (!user) return; // respuesta neutra: nunca revela si un correo está registrado
  await getPool().execute(
    `INSERT INTO free_trial_accounts (user_id, status, requested_at, updated_at)
     VALUES (?, 'pending', NOW(), NOW())
     ON DUPLICATE KEY UPDATE
       requested_at = CASE WHEN free_trial_accounts.status = 'pending' THEN NOW() ELSE free_trial_accounts.requested_at END,
       updated_at = NOW()`,
    [user.id]
  );
}

// ============================================================
// SISTEMA DE GRUPOS Y PERMISOS (producción)
// CARRERA → GRUPO (career_groups) → CLASE (group_class_access)
// Los recursos se controlan con flags por grupo/clase.
// ============================================================

type AccessFlagsInput = {
  canVideo?: boolean;
  canSlides?: boolean;
  canApuntes?: boolean;
  canBaseLegal?: boolean;
  canExam?: boolean;
};

export async function listGroups(careerId?: string) {
  const sql = `
    SELECT g.id, g.career_id, g.name, g.description, g.status,
           g.start_date, g.end_date, g.image_url, g.created_at,
           c.name AS career_name,
           COALESCE((SELECT GROUP_CONCAT(CAST(gc.career_id AS CHAR) ORDER BY cc.name SEPARATOR ',')
                     FROM career_group_careers gc
                     JOIN careers cc ON cc.id = gc.career_id
                     WHERE gc.group_id = g.id), CAST(g.career_id AS CHAR)) AS career_ids,
           COALESCE((SELECT GROUP_CONCAT(cc.name ORDER BY cc.name SEPARATOR ' · ')
                     FROM career_group_careers gc
                     JOIN careers cc ON cc.id = gc.career_id
                     WHERE gc.group_id = g.id), c.name) AS career_names,
           (SELECT COUNT(*) FROM user_groups ug WHERE ug.group_id = g.id AND ug.is_current = true) AS students_count
    FROM career_groups g JOIN careers c ON c.id = g.career_id
    ${careerId ? "WHERE g.career_id = ? OR EXISTS (SELECT 1 FROM career_group_careers gc WHERE gc.group_id = g.id AND gc.career_id = ?)" : ""}
    ORDER BY c.name ASC, g.name ASC`;
  const [rows] = await getPool().execute(sql, careerId ? [careerId, careerId] : []);
  return (rows as any[]).map((r) => ({
    id: r.id,
    careerId: r.career_id,
    careerName: r.career_name,
    careerIds: Array.isArray(r.career_ids) ? r.career_ids.map(String) : String(r.career_ids || r.career_id).split(",").filter(Boolean),
    careerNames: r.career_names || r.career_name,
    name: r.name,
    description: r.description || "",
    status: r.status,
    startDate: r.start_date ? String(r.start_date).slice(0, 10) : null,
    endDate: r.end_date ? String(r.end_date).slice(0, 10) : null,
    imageUrl: r.image_url || null,
    studentsCount: Number(r.students_count || 0),
  }));
}

export async function createGroup(d: {
  careerIds: string[]; name: string; description?: string;
  status?: "active" | "inactive"; startDate?: string | null;
  endDate?: string | null; imageUrl?: string | null;
}): Promise<{ insertId: string }> {
  const newRowId = crypto.randomUUID();
  await getPool().execute(
    `INSERT INTO career_groups (id, career_id, name, description, status, start_date, end_date, image_url)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    [newRowId, d.careerIds[0], d.name, d.description || "", d.status || "active",
      d.startDate || null, d.endDate || null, d.imageUrl || null]
  );
  const groupId = newRowId;
  await setGroupCareers(String(groupId), d.careerIds);
  return { insertId: groupId };
}

export async function setGroupCareers(groupId: string, careerIds: unknown[]): Promise<void> {
  const ids = [...new Set((Array.isArray(careerIds) ? careerIds : []).map(String).filter(Boolean))];
  if (!ids.length) throw new Error("Selecciona al menos una carrera para el grupo.");
  await getPool().execute(`DELETE FROM career_group_careers WHERE group_id = ?`, [groupId]);
  for (const careerId of ids) {
    await getPool().execute(
      `INSERT IGNORE INTO career_group_careers (group_id, career_id) VALUES (?, ?)`,
      [groupId, careerId]
    );
  }
  // career_id se conserva como carrera principal para compatibilidad con datos antiguos.
  await getPool().execute(`UPDATE career_groups SET career_id = ? WHERE id = ?`, [ids[0], groupId]);
}

export async function updateGroup(id: string, d: Record<string, any>): Promise<boolean> {
  const map: Record<string, string> = {
    name: "name", description: "description", status: "status",
    startDate: "start_date", endDate: "end_date", imageUrl: "image_url",
  };
  const sets: string[] = [];
  const vals: any[] = [];
  for (const [k, col] of Object.entries(map)) {
    if (k in d) {
      let v = d[k];
      if (k === "startDate" || k === "endDate") v = v || null;
      sets.push(`${col} = ?`);
      vals.push(v);
    }
  }
  if (sets.length) {
    vals.push(id);
    await getPool().execute(`UPDATE career_groups SET ${sets.join(", ")} WHERE id = ?`, vals);
  }
  if ("careerIds" in d) await setGroupCareers(id, d.careerIds);
  if (!sets.length && !("careerIds" in d)) return false;
  return true;
}

export async function deleteGroup(id: string): Promise<boolean> {
  await getPool().execute(`DELETE FROM career_groups WHERE id = ?`, [id]);
  return true;
}

export async function setGroupStatus(id: string, status: "active" | "inactive"): Promise<boolean> {
  await getPool().execute(`UPDATE career_groups SET status = ? WHERE id = ?`, [status, id]);
  return true;
}

export async function listGroupStudents(groupId: string) {
  const [rows] = await getPool().execute(
    `SELECT u.id, u.full_name, u.email, u.phone, u.status,
            c.id AS career_id, c.name AS career_name, ug.group_id, ug.assigned_at
     FROM user_groups ug
     JOIN users u ON u.id = ug.user_id
     JOIN careers c ON c.id = u.career_id
     WHERE ug.group_id = ? AND ug.is_current = true
     ORDER BY u.full_name ASC`,
    [groupId]
  );
  return (rows as any[]).map((r) => ({
    id: r.id, fullName: r.full_name, email: r.email, phone: r.phone,
    status: r.status, careerId: r.career_id, careerName: r.career_name,
    groupId: r.group_id, assignedAt: r.assigned_at,
  }));
}

export async function assignUserToGroup(userId: string, groupId: string): Promise<boolean> {
  const [validRows] = await getPool().execute(
    `SELECT 1
     FROM users u
     JOIN career_groups g ON g.id = ?
     WHERE u.id = ?
       AND (u.career_id = g.career_id OR EXISTS (
         SELECT 1 FROM career_group_careers gc
         WHERE gc.group_id = g.id AND gc.career_id = u.career_id
       ))
     LIMIT 1`,
    [groupId, userId]
  );
  if (!(validRows as any[]).length) throw new Error("La carrera del alumno no está habilitada para este grupo.");
  await getPool().execute(
    `UPDATE user_groups SET is_current = false, ended_at = NOW()
     WHERE user_id = ? AND is_current = true`,
    [userId]
  );
  await getPool().execute(
    `INSERT INTO user_groups (user_id, group_id, is_current) VALUES (?, ?, TRUE)
     ON DUPLICATE KEY UPDATE is_current = true, ended_at = NULL, assigned_at = NOW()`,
    [userId, groupId]
  );
  return true;
}

export async function unassignUserFromGroup(userId: string): Promise<boolean> {
  await getPool().execute(
    `UPDATE user_groups SET is_current = false, ended_at = NOW()
     WHERE user_id = ? AND is_current = true`,
    [userId]
  );
  return true;
}

export async function getUserGroup(userId: string) {
  const [rows] = await getPool().execute(
    `SELECT g.*, c.name AS career_name
     FROM user_groups ug
     JOIN career_groups g ON g.id = ug.group_id
     JOIN careers c ON c.id = g.career_id
     WHERE ug.user_id = ? AND ug.is_current = true
     LIMIT 1`,
    [userId]
  );
  const r = (rows as any[])[0];
  if (!r) return null;
  return {
    id: r.id, careerId: r.career_id, careerName: r.career_name, name: r.name,
    description: r.description || "", status: r.status,
    startDate: r.start_date ? String(r.start_date).slice(0, 10) : null,
    endDate: r.end_date ? String(r.end_date).slice(0, 10) : null,
    imageUrl: r.image_url || null,
  };
}

// Matriz de contenido ASIGNADO a un grupo (con flags)
export async function getGroupContent(groupId: string) {
  const [rows] = await getPool().execute(
    `SELECT x.class_id, a.class_key, a.title, a.thematic_area,
            x.can_video, x.can_slides, x.can_apuntes, x.can_base_legal, x.can_exam
     FROM group_class_access x
     JOIN classes a ON a.id = x.class_id
     WHERE x.group_id = ?
     ORDER BY a.thematic_area ASC, a.title ASC`,
    [groupId]
  );
  return (rows as any[]).map((r) => ({
    classId: r.class_id, classKey: r.class_key, title: r.title,
    thematicArea: r.thematic_area || "",
    canVideo: b(r.can_video), canSlides: b(r.can_slides), canApuntes: b(r.can_apuntes),
    canBaseLegal: b(r.can_base_legal), canExam: b(r.can_exam),
  }));
}

// Reemplaza la matriz completa de accesos del grupo
export async function setGroupContent(
  groupId: string,
  items: Array<{ classId: string | number } & AccessFlagsInput>
): Promise<boolean> {
  for (const it of items) {
    await getPool().execute(
      `INSERT INTO group_class_access
        (group_id, class_id, can_video, can_slides, can_apuntes, can_base_legal, can_exam)
       VALUES (?, ?, ?, ?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE can_video = VALUES(can_video), can_slides = VALUES(can_slides), can_apuntes = VALUES(can_apuntes), can_base_legal = VALUES(can_base_legal), can_exam = VALUES(can_exam)`,
      [groupId, it.classId,
        it.canVideo === false ? 0 : 1, it.canSlides === false ? 0 : 1,
        it.canApuntes === false ? 0 : 1, it.canBaseLegal === false ? 0 : 1,
        it.canExam === false ? 0 : 1]
    );
  }
  if (items.length > 0) {
    const ids = items.map((i) => i.classId);
    const ph = ids.map(() => "?").join(",");
    await getPool().execute(
      `DELETE FROM group_class_access WHERE group_id = ? AND class_id NOT IN (${ph})`,
      [groupId, ...ids]
    );
  } else {
    await getPool().execute(`DELETE FROM group_class_access WHERE group_id = ?`, [groupId]);
  }
  return true;
}

// ============================================================
// CATÁLOGO DE CONTENIDO (composición de clases desde la BD)
// ============================================================

interface ClassBundle {
  row: any;
  days: any[];
  slides: any[];
  chapters: any[];
  documents: any[];
  apuntes: string | null;
  exams: any[];
}

// Examen de clase con su carrera destino (null = transversal, para todas).
function mapClassExamRow(e: any, classKey: string) {
  return {
    id: e.exam_key,
    classId: classKey,
    title: e.title,
    description: e.description || "",
    timeLimitMinutes: e.time_limit_minutes,
    careerId: e.audience_career_id ? String(e.audience_career_id) : null,
    order: Number(e.exam_order || 0),
    questions: [] as any[],
  };
}

function sortExams(list: any[]) {
  return list.sort((a, b) => (a.order - b.order) || String(a.title).localeCompare(String(b.title)));
}

async function loadClassBundleByColumn(col: "id" | "class_key", value: any): Promise<ClassBundle | null> {
  const [rows] = await getPool().execute(
    `SELECT c.*, t.avatar_url as teacher_avatar_url
     FROM classes c
     LEFT JOIN teachers t ON LOWER(TRIM(t.name)) = LOWER(TRIM(c.lecturer)) AND t.status = 'active'
     WHERE c.${col} = ? LIMIT 1`, [value]
  );
  const row = (rows as any[])[0];
  if (!row) return null;
  const cid = row.id;

  const [daysR] = await getPool().execute(
    `SELECT * FROM class_days WHERE class_id = ? ORDER BY day_number ASC`, [cid]);
  const [slidesR] = await getPool().execute(
    `SELECT * FROM class_slides WHERE class_id = ? ORDER BY (day_id IS NULL) ASC, day_id ASC, slide_number ASC`, [cid]);
  const [chaptersR] = await getPool().execute(
    `SELECT * FROM class_chapters WHERE class_id = ? ORDER BY (day_id IS NULL) ASC, day_id ASC, chapter_order ASC`, [cid]);
  const [docsR] = await getPool().execute(
    `SELECT * FROM class_documents WHERE class_id = ? ORDER BY doc_order ASC`, [cid]);
  const [apuntesR] = await getPool().execute(
    `SELECT html_content FROM class_apuntes WHERE class_id = ? LIMIT 1`, [cid]);

  await ensureSchemaV2().catch(() => {});
  const [examsR] = await getPool().execute(
    `SELECT * FROM class_exams WHERE class_id = ?`, [cid]);
  const exams: any[] = [];
  for (const examRow of examsR as any[]) {
    const [qs] = await getPool().execute(
      `SELECT * FROM class_questions WHERE class_exam_id = ? ORDER BY q_order ASC`, [examRow.id]);
    const ex = mapClassExamRow(examRow, row.class_key);
    ex.questions = (qs as any[]).map(mapQuestionRow);
    exams.push(ex);
  }
  sortExams(exams);

  return {
    row,
    days: daysR as any[],
    slides: slidesR as any[],
    chapters: chaptersR as any[],
    documents: docsR as any[],
    apuntes: ((apuntesR as any[])[0]?.html_content as string) || null,
    exams,
  };
}

function mapQuestionRow(q: any) {
  return {
    id: q.question_key,
    type: q.q_type,
    prompt: q.prompt,
    options: safeJsonParse(q.options, []),
    correctAnswer: q.correct_answer || undefined,
    orderedSteps: safeJsonParse(q.ordered_steps, undefined) ?? undefined,
    legalBasis: q.legal_basis || "",
    explanation: q.explanation || "",
    difficulty: q.difficulty,
    thematicArea: q.thematic_area || "",
    thematicType: q.thematic_type || undefined,
  };
}

// viewerCareerId: undefined = vista de administrador (todos los exámenes);
// string/null = alumno: solo exámenes transversales + los de SU carrera.
function composeStudentClass(bd: ClassBundle, f: AccessFlagsInput, viewerCareerId?: string | null) {
  const r = bd.row;
  const visibleExams = viewerCareerId === undefined
    ? bd.exams
    : bd.exams.filter((e: any) => !e.careerId || (viewerCareerId != null && String(e.careerId) === String(viewerCareerId)));
  const dayMap = new Map<number, any>();
  for (const d of bd.days) {
    dayMap.set(d.id, {
      id: d.day_key,
      classId: r.class_key,
      dayNumber: d.day_number,
      title: d.title,
      description: d.description || "",
      durationMinutes: d.duration_minutes,
      isCompleted: false,
      isLocked: b(d.is_locked),
      order: d.day_order ?? d.day_number,
      ...(f.canVideo !== false
        ? { videoUrl: d.video_url || undefined, embedUrl: d.embed_url || undefined }
        : {}),
      slides: [] as any[],
      chapters: [] as any[],
      documents: [] as any[],
    });
  }
  for (const s of bd.slides) {
    if (f.canSlides === false) break;
    const target = s.day_id && dayMap.has(s.day_id) ? dayMap.get(s.day_id).slides : null;
    const item = {
      slideNumber: s.slide_number,
      title: s.title,
      content: s.content || "",
      keyTakeaway: s.key_takeaway || "",
      normRef: s.norm_ref || "",
    };
    if (target) target.push(item);
  }
  const classLevelChapters: any[] = [];
  for (const c of bd.chapters) {
    const item = {
      time: c.chapter_time || "00:00",
      seconds: c.seconds || 0,
      title: c.title,
      normReference: c.norm_reference || "",
      relatedDocId: c.related_doc_key || undefined,
    };
    if (c.day_id && dayMap.has(c.day_id)) {
      dayMap.get(c.day_id)!.chapters.push(item);
    }
    classLevelChapters.push(item);
  }
  const docsClassLevel: any[] = [];
  const docsByDayId = new Map<number, any[]>();
  if (f.canBaseLegal !== false) {
    for (const d of bd.documents) {
      const item = {
        title: d.title, code: d.doc_code || "", type: d.doc_type || "NTS",
        url: d.doc_url || "#", size: d.size_label || "",
      };
      if (d.day_id && dayMap.has(d.day_id)) {
        if (!docsByDayId.has(d.day_id)) docsByDayId.set(d.day_id, []);
        docsByDayId.get(d.day_id)!.push(item);
      } else if (!d.day_id) {
        docsClassLevel.push(item);
      }
    }
  }
  for (const [dayId, day] of dayMap) {
    day.documents = docsByDayId.get(dayId) || [];
  }
  const docs = [...docsByDayId.values()].flat().concat(docsClassLevel);

  const classLevelSlides = f.canSlides === false ? [] :
    bd.slides.filter((s) => !s.day_id).sort((x, y) => x.slide_number - y.slide_number)
      .map((s) => ({
        slideNumber: s.slide_number, title: s.title, content: s.content || "",
        keyTakeaway: s.key_takeaway || "", normRef: s.norm_ref || "",
      }));

  return {
    id: r.class_key,
    title: r.title,
    lecturer: r.lecturer || "",
    lecturerPhoto: r.lecturer_photo || r.teacher_avatar_url || undefined,
    role: r.role || "",
    date: r.class_date || "",
    time: r.class_time || "",
    durationMinutes: r.duration_minutes || 0,
    thematicArea: r.thematic_area || "",
    segmentation: r.segmentation || "Transversal (85%)",
    status: r.status,
    ...(f.canVideo !== false ? { videoUrl: r.video_url || undefined, embedUrl: r.embed_url || undefined } : {}),
    previewThumbnail: r.preview_thumbnail || "",
    attendeesCount: r.attendees_count || 0,
    slides: classLevelSlides,
    chapters: f.canVideo === false ? [] : classLevelChapters,
    documents: docs,
    transversalTopics: safeJsonParse(r.transversal_topics, []),
    ...(f.canSlides !== false && r.slides_pdf_url ? { slidesPdfUrl: r.slides_pdf_url, slidesPdfName: r.slides_pdf_name || "Diapositivas de la clase" } : {}),
    ...(f.canApuntes !== false && bd.apuntes ? { apuntes: bd.apuntes } : {}),
    section: r.section === "mis_clases" ? "mis_clases" : "videoteca",
    ...(f.canExam !== false && visibleExams.length ? { classExam: visibleExams[0], classExams: visibleExams } : {}),
    days: Array.from(dayMap.values()),
  };
}

let classCareerAccessReadyPromise: Promise<void> | null = null;

export async function ensureClassCareerAccessTable(): Promise<void> {
  if (!classCareerAccessReadyPromise) {
    classCareerAccessReadyPromise = (async () => {
      try {
        await getPool().execute(
          `CREATE TABLE IF NOT EXISTS class_career_access (
             id BIGINT AUTO_INCREMENT PRIMARY KEY,
             class_id VARCHAR(64) NOT NULL,
             career_id VARCHAR(64) NOT NULL,
             UNIQUE KEY uq_class_career (class_id, career_id),
             INDEX idx_class_career_class (class_id),
             INDEX idx_class_career_career (career_id)
           )`
        );
        const [cols]: any = await getPool().execute(
          `SELECT COLUMN_NAME, DATA_TYPE
           FROM INFORMATION_SCHEMA.COLUMNS
           WHERE TABLE_SCHEMA = DATABASE()
             AND TABLE_NAME = 'class_career_access'
             AND COLUMN_NAME IN ('class_id', 'career_id')`
        );
        const needsAlter = Array.isArray(cols) && cols.some((c: any) => {
          const dt = String(c.DATA_TYPE || "").toLowerCase();
          return dt.includes("int");
        });
        if (needsAlter) {
          try {
            await getPool().execute(`DELETE FROM class_career_access WHERE class_id = 0 OR career_id = 0`);
            await getPool().execute(
              `ALTER TABLE class_career_access
                 MODIFY COLUMN class_id VARCHAR(64) NOT NULL,
                 MODIFY COLUMN career_id VARCHAR(64) NOT NULL`
            );
          } catch {
            await getPool().execute(`DROP TABLE IF EXISTS class_career_access`);
            await getPool().execute(
              `CREATE TABLE IF NOT EXISTS class_career_access (
                 id BIGINT AUTO_INCREMENT PRIMARY KEY,
                 class_id VARCHAR(64) NOT NULL,
                 career_id VARCHAR(64) NOT NULL,
                 UNIQUE KEY uq_class_career (class_id, career_id),
                 INDEX idx_class_career_class (class_id),
                 INDEX idx_class_career_career (career_id)
               )`
            );
          }
        }
      } catch (err) {
        classCareerAccessReadyPromise = null;
        console.error("[ensureClassCareerAccessTable]", err);
      }
    })();
  }
  return classCareerAccessReadyPromise;
}

// Visibilidad por carrera: una clase SIN filas en class_career_access la ven TODOS.
// Con filas, SOLO las carreras listadas pueden verla.
async function filterRowsByCareer(rows: any[], userId: string): Promise<any[]> {
  if (rows.length === 0) return rows;
  await ensureClassCareerAccessTable();
  const [uR] = await getPool().execute(
    `SELECT career_id FROM users WHERE id = ? LIMIT 1`, [userId]
  );
  const careerId = (uR as any[])[0]?.career_id;
  const ids = [...new Set(rows.map((r) => String(r.class_id)))];
  const ph = ids.map(() => "?").join(",");
  const [res] = await getPool().execute(
    `SELECT class_id, career_id FROM class_career_access WHERE class_id IN (${ph})`, ids
  );
  const byClass = new Map<string, Set<string>>();
  for (const r of res as any[]) {
    const k = String(r.class_id);
    if (!byClass.has(k)) byClass.set(k, new Set());
    byClass.get(k)!.add(String(r.career_id));
  }
  if (byClass.size === 0) return rows;
  return rows.filter((r) => {
    const allowed = byClass.get(String(r.class_id));
    if (!allowed || allowed.size === 0) return true;
    return careerId != null && allowed.has(String(careerId));
  });
}

export async function getAccessFlagsForUser(userId: string, classKey: string): Promise<AccessFlagsInput | null> {
  const group = await getUserGroup(userId);
  if (!group || group.status !== "active") return null;
  const [rows] = await getPool().execute(
    `SELECT x.* FROM group_class_access x
     JOIN classes a ON a.id = x.class_id
     WHERE x.group_id = ? AND a.class_key = ?
     LIMIT 1`,
    [group.id, classKey]
  );
  const r = (rows as any[])[0];
  if (!r) return null;
  const visible = await filterRowsByCareer([r], userId);
  if (visible.length === 0) return null;
  return {
    canVideo: b(r.can_video), canSlides: b(r.can_slides), canApuntes: b(r.can_apuntes),
    canBaseLegal: b(r.can_base_legal), canExam: b(r.can_exam),
  };
}

async function getViewer(userId: string): Promise<{ careerId: string | null; isDemo: boolean }> {
  await ensureSchemaV2().catch(() => {});
  const [rows] = await getPool().execute(`SELECT career_id, access_type FROM users WHERE id = ? LIMIT 1`, [userId]);
  const u = (rows as any[])[0] || {};
  return { careerId: u.career_id ? String(u.career_id) : null, isDemo: u.access_type === "demo" };
}

export async function getClassForStudent(userId: string, classKey: string) {
  const trialAccess = await canFreeTrialOpen(userId, "class", classKey);
  if (!trialAccess.allowed) return { trialLocked: true, trial: trialAccess.policy };
  const flags = await getAccessFlagsForUser(userId, classKey);
  if (!flags) return null;
  const bd = await loadClassBundleByColumn("class_key", classKey);
  if (!bd) return null;
  const viewer = await getViewer(userId);
  // "Mis clases" (clases de los docentes) es exclusiva de inscritos: la demo no la ve.
  if (viewer.isDemo && bd.row.section === "mis_clases") return null;
  const item = composeStudentClass(bd, flags, viewer.careerId);
  if (trialAccess.policy) await recordFreeTrialContentOpen(userId, "class", classKey);
  return item;
}

function makeTrialLockedClass(item: any) {
  // Conserva la tarjeta para explicar el catálogo, pero retira todos los datos
  // que permitirían reproducir o descargar contenido sin autorización.
  const { videoUrl, embedUrl, slidesPdfUrl, slidesPdfName, slides, chapters, documents, apuntes, classExam, days, ...preview } = item;
  return { ...preview, days: [], trialLocked: true };
}

export async function getStudentCatalog(userId: string) {
  const trial = await getFreeTrialPolicy(userId);
  const group = await getUserGroup(userId);
  const viewer = await getViewer(userId);
  const [areasR] = await getPool().execute(
    `SELECT * FROM thematic_areas ORDER BY display_order ASC`);
  const thematicAreas = (areasR as any[]).map((a) => ({
    id: a.id, name: a.name, slug: a.slug, icon: a.icon || "Layers",
    color: a.color || "emerald", displayOrder: a.display_order || 0,
  }));
  if (!group || group.status !== "active") {
    return { group: null, thematicAreas, classes: [], trial };
  }
  // Consultas por LOTES (sin N+1): un query por tabla para todas las clases.
  const [accR] = await getPool().execute(
    `SELECT x.*, a.class_key FROM group_class_access x
     JOIN classes a ON a.id = x.class_id
     WHERE x.group_id = ?
     ORDER BY a.thematic_area ASC, a.title ASC`,
    [group.id]
  );
  const accRowsRaw = accR as any[];
  if (accRowsRaw.length === 0) return { group, thematicAreas, classes: [], trial };
  const accRows = await filterRowsByCareer(accRowsRaw, userId);
  if (accRows.length === 0) return { group, thematicAreas, classes: [], trial };
  const classIds = accRows.map((r) => r.class_id);
  const bundles = await loadClassBundlesByIds(classIds);
  const classes: any[] = [];
  for (const r of accRows) {
    const bd = bundles.get(r.class_id);
    if (!bd) continue;
    if (viewer.isDemo && bd.row.section === "mis_clases") continue;
    const item = composeStudentClass(bd, {
      canVideo: b(r.can_video), canSlides: b(r.can_slides), canApuntes: b(r.can_apuntes),
      canBaseLegal: b(r.can_base_legal), canExam: b(r.can_exam),
    }, viewer.careerId);
    const isLocked = Boolean(trial && (trial.effectiveStatus !== "active" || String(trial.assignedClassKey || "") !== String(item.id)));
    classes.push(isLocked ? makeTrialLockedClass(item) : (trial ? { ...item, trialAllowed: true } : item));
  }
  return { group, thematicAreas, classes, trial };
}

// Carga TODOS los recursos de muchas clases con un número fijo de consultas.
async function loadClassBundlesByIds(classIds: number[]): Promise<Map<number, ClassBundle>> {
  const out = new Map<number, ClassBundle>();
  if (classIds.length === 0) return out;
  const ph = classIds.map(() => "?").join(",");

  const [rows] = await getPool().execute(`SELECT * FROM classes WHERE id IN (${ph})`, classIds);
  const [daysR] = await getPool().execute(`SELECT * FROM class_days WHERE class_id IN (${ph}) ORDER BY day_number ASC`, classIds);
  const [slidesR] = await getPool().execute(`SELECT * FROM class_slides WHERE class_id IN (${ph}) ORDER BY slide_number ASC`, classIds);
  const [chaptersR] = await getPool().execute(`SELECT * FROM class_chapters WHERE class_id IN (${ph}) ORDER BY chapter_order ASC`, classIds);
  const [docsR] = await getPool().execute(`SELECT * FROM class_documents WHERE class_id IN (${ph}) ORDER BY doc_order ASC`, classIds);
  const [apuntesR] = await getPool().execute(`SELECT class_id, html_content FROM class_apuntes WHERE class_id IN (${ph})`, classIds);
  const [examsR] = await getPool().execute(`SELECT * FROM class_exams WHERE class_id IN (${ph})`, classIds);

  const daysByClass = new Map<number, any[]>();
  for (const d of daysR as any[]) {
    if (!daysByClass.has(d.class_id)) daysByClass.set(d.class_id, []);
    daysByClass.get(d.class_id)!.push(d);
  }
  const slidesByClass = new Map<number, any[]>();
  for (const s of slidesR as any[]) {
    if (!slidesByClass.has(s.class_id)) slidesByClass.set(s.class_id, []);
    slidesByClass.get(s.class_id)!.push(s);
  }
  const chaptersByClass = new Map<number, any[]>();
  for (const c of chaptersR as any[]) {
    if (!chaptersByClass.has(c.class_id)) chaptersByClass.set(c.class_id, []);
    chaptersByClass.get(c.class_id)!.push(c);
  }
  const docsByClass = new Map<number, any[]>();
  for (const d of docsR as any[]) {
    if (!docsByClass.has(d.class_id)) docsByClass.set(d.class_id, []);
    docsByClass.get(d.class_id)!.push(d);
  }
  const apuntesByClass = new Map<number, string>();
  for (const a of apuntesR as any[]) apuntesByClass.set(a.class_id, a.html_content);

  const classKeyById = new Map<string, string>();
  for (const r of rows as any[]) classKeyById.set(String(r.id), r.class_key);
  const examById = new Map<string, any>();
  const examsByClass = new Map<string, any[]>();
  for (const e of examsR as any[]) {
    const ex = mapClassExamRow(e, classKeyById.get(String(e.class_id)) || "");
    examById.set(String(e.id), ex);
    const k = String(e.class_id);
    if (!examsByClass.has(k)) examsByClass.set(k, []);
    examsByClass.get(k)!.push(ex);
  }
  if (examById.size > 0) {
    const examIds = [...examById.keys()];
    const phE = examIds.map(() => "?").join(",");
    const [qs] = await getPool().execute(
      `SELECT * FROM class_questions WHERE class_exam_id IN (${phE}) ORDER BY q_order ASC`, examIds);
    for (const q of qs as any[]) {
      const ex = examById.get(String(q.class_exam_id));
      if (ex) ex.questions.push(mapQuestionRow(q));
    }
  }

  for (const row of rows as any[]) {
    out.set(row.id, {
      row,
      days: daysByClass.get(row.id) || [],
      slides: slidesByClass.get(row.id) || [],
      chapters: chaptersByClass.get(row.id) || [],
      documents: docsByClass.get(row.id) || [],
      apuntes: apuntesByClass.get(row.id) ?? null,
      exams: sortExams(examsByClass.get(String(row.id)) || []),
    });
  }
  return out;
}

// ============================================================
// AUDITORÍA
// ============================================================
export async function writeAudit(entry: {
  userId?: number | null;
  action: string;
  entity?: string | null;
  entityId?: string | null;
  meta?: any;
  ip?: string | null;
}): Promise<void> {
  try {
    await getPool().execute(
      `INSERT INTO audit_log (user_id, action, entity, entity_id, meta_json, ip)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [
        entry.userId ?? null,
        entry.action,
        entry.entity ?? null,
        entry.entityId != null ? String(entry.entityId) : null,
        entry.meta ? JSON.stringify(entry.meta) : null,
        entry.ip ?? null,
      ]
    );
  } catch {
    // La auditoría nunca debe romper la operación principal.
  }
}

export async function listAuditLog(limit = 80) {
  const safeLimit = Math.max(1, Math.min(Number(limit) || 80, 200));
  try {
    const [rows] = await getPool().execute(
      `SELECT al.*, u.email AS user_email
       FROM audit_log al LEFT JOIN users u ON u.id = al.user_id
       ORDER BY al.id DESC LIMIT ${safeLimit}`);
    return (rows as any[]).map((r) => ({
      id: r.id, userId: r.user_id, userEmail: r.user_email || null,
      action: r.action, entity: r.entity, entityId: r.entity_id,
      meta: safeJsonParse(r.meta_json, null),
      ip: r.ip, createdAt: r.created_at,
    }));
  } catch {
    return [];
  }
}

// ============================================================
// ADMIN: ÁREAS Y CLASES (creación/edición de contenido real)
// ============================================================

export async function adminListAreas() {
  const [rows] = await getPool().execute(
    `SELECT * FROM thematic_areas ORDER BY display_order ASC`);
  return (rows as any[]).map((a) => ({
    id: a.id, code: a.code, name: a.name, slug: a.slug,
    description: a.description || "", displayOrder: a.display_order || 0,
  }));
}

export async function adminCreateArea(name: string): Promise<{ insertId: string }> {
  const slug = slugify(name);
  const [cnt]: any = await getPool().execute(`SELECT COUNT(*) AS n FROM thematic_areas`);
  const nextOrder = Number(cnt[0].n) + 1;
  const [existing]: any = await getPool().execute(
    `SELECT id FROM thematic_areas WHERE slug = ? LIMIT 1`, [slug]);
  if ((existing as any[]).length > 0) {
    return { insertId: (existing as any[])[0].id };
  }
  const newRowId = crypto.randomUUID();
  await getPool().execute(
    `INSERT INTO thematic_areas (id, code, name, slug, description, display_order)
     VALUES (?, ?, ?, ?, '', ?)`,
    [newRowId, String(nextOrder).padStart(2, "0"), name, slug, nextOrder]
  );
  return { insertId: newRowId };
}

export async function adminListClasses() {
  await ensureClassCareerAccessTable();
  await ensureSchemaV2();
  const [rows] = await getPool().execute(
    `SELECT a.id, a.class_key, a.title, a.thematic_area, a.status, a.created_at,
       (SELECT COUNT(*) FROM class_exams e WHERE e.class_id = a.id) AS has_exam,
       a.section, a.class_date,
       (SELECT COUNT(*) FROM group_class_access x WHERE x.class_id = a.id) AS groups_count
     FROM classes a ORDER BY a.thematic_area ASC, a.title ASC`);
  const [ccaRows] = await getPool().execute(`SELECT class_id, career_id FROM class_career_access`).catch(() => [[]]);
  const careersByClass = new Map<string, string[]>();
  for (const row of ccaRows as any[]) {
    const cid = String(row.class_id);
    if (!careersByClass.has(cid)) careersByClass.set(cid, []);
    careersByClass.get(cid)!.push(String(row.career_id));
  }
  return (rows as any[]).map((r) => ({
    id: r.id, classKey: r.class_key, title: r.title,
    thematicArea: r.thematic_area || "", status: r.status,
    hasExam: Number(r.has_exam) > 0, examsCount: Number(r.has_exam || 0), groupsCount: Number(r.groups_count || 0),
    section: r.section === "mis_clases" ? "mis_clases" : "videoteca", date: r.class_date || "",
    careerIds: careersByClass.get(String(r.id)) || [],
  }));
}

export async function adminGetClass(classKey: string) {
  const bd = await loadClassBundleByColumn("class_key", classKey);
  if (!bd) return null;
  const composed = composeStudentClass(bd, {});
  const groupIds = await getGroupsForClass(bd.row.id);
  const careerIds = await getClassCareers(bd.row.id);
  return { ...composed, apuntes: bd.apuntes || "", groupIds, careerIds };
}

// Grupos con acceso a una clase (matriz group_class_access con todos los recursos ON)
export async function getGroupsForClass(classId: string | number): Promise<string[]> {
  const [rows] = await getPool().execute(
    `SELECT group_id FROM group_class_access WHERE class_id = ?`, [classId]);
  return (rows as any[]).map(r => String(r.group_id));
}

export async function setGroupsForClass(classId: string | number, groupIds: Array<string | number>) {
  const clean = [...new Set(groupIds.map(g => String(g ?? "").trim()).filter(Boolean))];
  await getPool().execute(`DELETE FROM group_class_access WHERE class_id = ?`, [classId]);
  for (const gid of clean) {
    await getPool().execute(
      `INSERT INTO group_class_access
         (group_id, class_id, can_video, can_slides, can_apuntes, can_base_legal, can_exam)
       VALUES (?, ?, TRUE, TRUE, TRUE, TRUE, TRUE)
       ON DUPLICATE KEY UPDATE
         can_video = TRUE, can_slides = TRUE, can_apuntes = TRUE, can_base_legal = TRUE, can_exam = TRUE`,
      [gid, classId]
    );
  }
  return { groups: clean.length };
}

function mapIncomingQuestions(qs: any[]): any[] {
  return (qs || []).filter((q) => q && q.prompt).map((q, i) => ({
    question_key: q.id || `q-${Date.now()}-${i}`,
    q_type: q.type || "multiple_choice",
    prompt: q.prompt,
    options: q.options && q.options.length ? JSON.stringify(q.options) : null,
    correct_answer: q.correctAnswer ?? q.correct_answer ?? null,
    ordered_steps: q.orderedSteps ? JSON.stringify(q.orderedSteps) : null,
    legal_basis: q.legalBasis ?? q.legal_basis ?? "",
    explanation: q.explanation ?? "",
    difficulty: q.difficulty || "Basico",
    thematic_area: q.thematicArea ?? q.thematic_area ?? "",
    thematic_type: q.thematicType ?? q.thematic_type ?? "Transversal",
    q_order: i + 1,
  }));
}

export async function adminSaveClass(p: any): Promise<{ classKey: string }> {
  await ensureSchemaV2();
  let classKey = p.classKey || "";
  const section = p.section === "mis_clases" ? "mis_clases" : "videoteca";
  if (classKey) {
    await getPool().execute(
      `UPDATE classes SET title=?, lecturer=?, role=?, class_date=?, class_time=?,
         duration_minutes=?, thematic_area=?, segmentation=?, status=?, video_url=?,
         embed_url=?, preview_thumbnail=?, slides_pdf_url=?, slides_pdf_name=?, lecturer_photo=?, section=?
       WHERE class_key=?`,
      [p.title || "", p.lecturer || "", p.role || "", p.date || "", p.time || "",
        p.durationMinutes || 0, p.thematicArea || "", p.segmentation || "Transversal (85%)",
        p.status || "recorded", p.videoUrl || null, p.embedUrl || null,
        p.previewThumbnail || null, p.slidesPdfUrl || null, p.slidesPdfName || null,
        p.lecturerPhoto || null, section, classKey]
    );
  } else {
    classKey = newClassKey();
    const areaId = p.thematicArea
      ? (await getPool().execute(`SELECT id FROM thematic_areas WHERE name = ? LIMIT 1`, [p.thematicArea]))[0] &&
        ((await getPool().execute(`SELECT id FROM thematic_areas WHERE name = ? LIMIT 1`, [p.thematicArea]))[0] as any[])[0]?.id
      : null;
    await getPool().execute(
      `INSERT INTO classes (class_key, thematic_area_id, title, lecturer, role, class_date,
         class_time, duration_minutes, thematic_area, segmentation, status, video_url,
         embed_url, preview_thumbnail, slides_pdf_url, slides_pdf_name, lecturer_photo, section)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [classKey, areaId ?? null, p.title || "", p.lecturer || "", p.role || "",
        p.date || "", p.time || "", p.durationMinutes || 120, p.thematicArea || "",
        p.segmentation || "Transversal (85%)", p.status || "recorded",
        p.videoUrl || null, p.embedUrl || null, p.previewThumbnail || null,
        p.slidesPdfUrl || null, p.slidesPdfName || null, p.lecturerPhoto || null, section]
    );
  }
  const [idR] = await getPool().execute(`SELECT id FROM classes WHERE class_key = ? LIMIT 1`, [classKey]);
  const classId = ((idR as any[])[0] as any).id;

  if (Array.isArray(p.documents)) {
    await getPool().execute(`DELETE FROM class_documents WHERE class_id = ?`, [classId]);
    for (let i = 0; i < p.documents.length; i++) {
      const d = p.documents[i];
      if (!d?.title) continue;
      await getPool().execute(
        `INSERT INTO class_documents (class_id, title, doc_code, doc_type, doc_url, size_label, doc_order)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
        [classId, d.title, d.code || "", d.type || "NTS", d.url || "#", d.size || "", i + 1]
      );
    }
  }
  if (typeof p.apuntesHtml === "string") {
    await getPool().execute(`DELETE FROM class_apuntes WHERE class_id = ?`, [classId]);
    if (p.apuntesHtml.trim()) {
      await getPool().execute(
        `INSERT INTO class_apuntes (class_id, html_content) VALUES (?, ?)`,
        [classId, p.apuntesHtml]
      );
    }
  }
  // Exámenes de la clase. `exams` (nuevo): lista completa de exámenes, cada uno con su
  // carrera destino (null = transversal). Se conserva la clave de cada examen para no
  // perder el historial de notas de los alumnos. `exam` (antiguo) sigue funcionando.
  let examList: any[] | null = null;
  if (Array.isArray(p.exams)) examList = p.exams;
  else if (p.exam && Array.isArray(p.exam.questions)) {
    examList = p.exam.questions.length > 0 ? [{ ...p.exam, careerId: null }] : [];
  }
  if (examList) await replaceClassExams(classId, p.title || "", examList);
  if (Array.isArray(p.careerIds)) {
    await setClassCareers(classId, p.careerIds);
  }
  const cleanGroupIds = Array.isArray(p.groupIds)
    ? p.groupIds.map((g: any) => String(g ?? "").trim()).filter(Boolean)
    : [];
  if (cleanGroupIds.length > 0) {
    await setGroupsForClass(classId, cleanGroupIds);
  } else {
    // Si el administrador seleccionó solo carrera(s) o dejó grupos vacío ("todos los grupos"),
    // vinculamos automáticamente los grupos activos compatibles para que los alumnos de esa carrera la vean.
    const allGroups = await listGroups().catch(() => []);
    const activeGroups = allGroups.filter((g: any) => !g.status || g.status === "active");
    const cleanCareerIds = Array.isArray(p.careerIds)
      ? p.careerIds.map((c: any) => String(c ?? "").trim()).filter(Boolean)
      : [];
    const matchingGroups = cleanCareerIds.length > 0
      ? activeGroups.filter((g: any) => {
          const gCareers = Array.isArray(g.careerIds) && g.careerIds.length ? g.careerIds.map(String) : [String(g.careerId || "")];
          return gCareers.some((cid: string) => cleanCareerIds.includes(cid));
        })
      : activeGroups;
    const autoGroupIds = (matchingGroups.length > 0 ? matchingGroups : activeGroups).map((g: any) => String(g.id));
    if (autoGroupIds.length > 0) {
      await setGroupsForClass(classId, autoGroupIds);
    }
  }
  return { classKey };
}

export const MAX_CLASS_EXAM_QUESTIONS = 200;

async function insertClassQuestions(examId: any, questions: any[]) {
  const qs = mapIncomingQuestions(questions.map((q: any) => ({ ...q, id: undefined }))).slice(0, MAX_CLASS_EXAM_QUESTIONS);
  for (const q of qs) {
    await getPool().execute(
      `INSERT INTO class_questions
        (class_exam_id, question_key, q_type, prompt, options, correct_answer,
         ordered_steps, legal_basis, explanation, difficulty, thematic_area, thematic_type, q_order)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [examId, `cq-${crypto.randomBytes(5).toString("hex")}-${q.q_order}`, q.q_type, q.prompt, q.options, q.correct_answer,
        q.ordered_steps, q.legal_basis, q.explanation, q.difficulty,
        q.thematic_area, q.thematic_type, q.q_order]
    );
  }
  return qs.length;
}

/** Crea un examen de clase NUEVO (no toca los existentes). */
export async function addClassExam(classId: any, e: { title: string; description?: string; timeLimitMinutes?: number; careerId?: string | null; questions: any[] }) {
  await ensureSchemaV2();
  const examKey = `class-exam-${crypto.randomBytes(4).toString("hex")}`;
  const [ord] = await getPool().execute(`SELECT COALESCE(MAX(exam_order), 0) + 1 AS n FROM class_exams WHERE class_id = ?`, [classId]);
  await getPool().execute(
    `INSERT INTO class_exams (exam_key, class_id, title, description, time_limit_minutes, audience_career_id, exam_order)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
    [examKey, classId, String(e.title || "Examen de la clase").slice(0, 400), String(e.description || "Evalúa lo aprendido en esta clase.").slice(0, 600),
      Math.min(Math.max(Number(e.timeLimitMinutes) || 20, 1), 600), e.careerId ? String(e.careerId) : null, Number((ord as any[])[0]?.n || 1)]
  );
  const [er] = await getPool().execute(`SELECT id FROM class_exams WHERE exam_key = ? LIMIT 1`, [examKey]);
  const examId = (er as any[])[0]?.id;
  const count = await insertClassQuestions(examId, e.questions || []);
  return { examKey, questions: count };
}

/** Sincroniza la lista completa de exámenes de una clase (uso del panel de administración). */
async function replaceClassExams(classId: any, classTitle: string, list: any[]) {
  const [existingR] = await getPool().execute(`SELECT id, exam_key FROM class_exams WHERE class_id = ?`, [classId]);
  const existing = new Map<string, any>();
  for (const r of existingR as any[]) existing.set(String(r.exam_key), r.id);
  const keep = new Set<string>();
  let order = 0;
  for (const raw of list) {
    const questions = Array.isArray(raw?.questions) ? raw.questions.filter((q: any) => q && q.prompt) : [];
    if (questions.length === 0) continue; // un examen sin preguntas no se guarda
    order++;
    const title = String(raw.title || `Examen de la clase: ${classTitle}`).slice(0, 400);
    const description = String(raw.description || "Evalúa lo aprendido en esta clase.").slice(0, 600);
    const minutes = Math.min(Math.max(Number(raw.timeLimitMinutes) || 20, 1), 600);
    const careerId = raw.careerId ? String(raw.careerId) : null;
    const key = raw.id || raw.examKey ? String(raw.id || raw.examKey) : "";
    if (key && existing.has(key)) {
      const examId = existing.get(key);
      keep.add(key);
      await getPool().execute(
        `UPDATE class_exams SET title=?, description=?, time_limit_minutes=?, audience_career_id=?, exam_order=? WHERE id=?`,
        [title, description, minutes, careerId, order, examId]);
      await getPool().execute(`DELETE FROM class_questions WHERE class_exam_id = ?`, [examId]);
      await insertClassQuestions(examId, questions);
    } else {
      const created = await addClassExam(classId, { title, description, timeLimitMinutes: minutes, careerId, questions });
      await getPool().execute(`UPDATE class_exams SET exam_order = ? WHERE exam_key = ?`, [order, created.examKey]);
      keep.add(created.examKey);
    }
  }
  for (const [key, id] of existing) {
    if (!keep.has(key)) {
      await getPool().execute(`DELETE FROM class_questions WHERE class_exam_id = ?`, [id]);
      await getPool().execute(`DELETE FROM class_exams WHERE id = ?`, [id]);
    }
  }
}

export async function adminDeleteClass(classKey: string): Promise<boolean> {
  await getPool().execute(`DELETE FROM classes WHERE class_key = ?`, [classKey]);
  return true;
}

// ============================================================
// EXTRAS DEL AULA (exámenes, simulacro, biblioteca, CMS...)
// Todo vacío hasta que el administrador cargue contenido real.
// ============================================================

let examGroupColumnReady = false;
/** Columna opcional: simulacro visible solo para un grupo (cohorte) concreto. */
export async function ensureExamGroupColumn() {
  if (examGroupColumnReady) return;
  try {
    const [c] = await getPool().execute(
      `SELECT COUNT(*) AS n FROM information_schema.columns WHERE table_schema = DATABASE() AND table_name = 'exams' AND column_name = 'audience_group_id'`);
    if (!Number((c as any[])[0]?.n)) await getPool().execute(`ALTER TABLE exams ADD COLUMN audience_group_id VARCHAR(64) NULL`);
    // Varios grupos (ids separados por coma).
    const [l] = await getPool().execute(
      `SELECT COUNT(*) AS n FROM information_schema.columns WHERE table_schema = DATABASE() AND table_name = 'exams' AND column_name = 'audience_group_ids'`);
    if (!Number((l as any[])[0]?.n)) await getPool().execute(`ALTER TABLE exams ADD COLUMN audience_group_ids VARCHAR(2000) NULL`);
    examGroupColumnReady = true;
  } catch { /* si falla, el filtro por grupo simplemente no aplica */ }
}

export async function getAulaExtras(userId?: string) {
  const trial = userId ? await getFreeTrialPolicy(userId) : null;
  let audienceCareerId: string | null = null;
  if (userId) {
    const user = await getUserDetail(userId);
    audienceCareerId = user?.careerId ?? null;
  }
  const audienceFilter = `(audience_career_id IS NULL OR (? IS NOT NULL AND audience_career_id = ?))`;

  await ensureSchemaV2().catch(() => {});
  await ensureExamGroupColumn();
  // Simulacros por grupo(s) (ej. grupos de TM Terapia Física): solo los ven esos grupos.
  const examGroupFilter = `((e.audience_group_id IS NULL AND COALESCE(e.audience_group_ids, '') = '') OR EXISTS
      (SELECT 1 FROM user_groups ug WHERE ug.user_id = ? AND ug.is_current = true
         AND (ug.group_id = e.audience_group_id OR FIND_IN_SET(ug.group_id, e.audience_group_ids) > 0)))`;
  // Simulacros de la carrera del alumno (y los de todas las carreras), en orden de apertura:
  // así se numeran Simulacro 1, 2, 3… para cada carrera.
  const [examRows] = await getPool().execute(
    `SELECT e.*, (SELECT COUNT(*) FROM exam_questions q WHERE q.exam_id = e.id) AS questions_count
       FROM exams e WHERE status <> 'hidden' AND ${audienceFilter} AND ${examGroupFilter}
      ORDER BY COALESCE(opens_at, created_at) ASC, created_at ASC`,
    [audienceCareerId, audienceCareerId, userId || ""]);
  const exams = [];
  let simNumber = 0;
  for (const e of examRows as any[]) {
    simNumber++;
    // Programado: se ve (y sale en el calendario) pero sus preguntas no se entregan antes de abrir.
    // Cerrado: sigue visible con su historial, pero ya no se puede rendir.
    const opensAt = e.opens_at ? new Date(e.opens_at) : null;
    const closesAt = e.closes_at ? new Date(e.closes_at) : null;
    const notYetOpen = Boolean(opensAt && opensAt.getTime() > Date.now());
    const isClosed = Boolean(closesAt && closesAt.getTime() <= Date.now());
    const [qs] = notYetOpen || isClosed ? [[]] : await getPool().execute(
      `SELECT * FROM exam_questions WHERE exam_id = ? ORDER BY q_order ASC`, [e.id]);
    exams.push({
      number: simNumber,
      opensAt: opensAt ? opensAt.toISOString() : null,
      closesAt: closesAt ? closesAt.toISOString() : null,
      notYetOpen,
      isClosed,
      questionsCount: Number(e.questions_count || 0),
      id: e.exam_key, title: e.title, description: e.description || "",
      thematicArea: e.thematic_area || "Salud Pública",
      segmentationType: e.segmentation_type || "Transversal (85%)",
      thematicSegment: e.thematic_segment || undefined,
      timeLimitMinutes: e.time_limit_minutes || 15,
      sourceDocName: e.source_doc_name || undefined,
      dateCreated: e.date_created || "", status: e.status || "pending",
      questions: (qs as any[]).map(mapQuestionRow),
    });
  }

  const [cfgR] = await getPool().execute(`SELECT * FROM simulacro_config WHERE config_key='default' LIMIT 1`);
  const cfg = (cfgR as any[])[0];
  const [simQ] = await getPool().execute(`SELECT * FROM simulacro_questions ORDER BY q_order ASC`);
  const simQuestions = (simQ as any[]).map(mapQuestionRow);
  const simulacro = cfg && simQuestions.length > 0 ? {
    totalQuestions: cfg.total_questions, timePerQuestionSeconds: cfg.time_per_question_seconds,
    autoAdvance: b(cfg.auto_advance), mustCompleteAll: b(cfg.must_complete_all),
    allowPause: b(cfg.allow_pause), questions: simQuestions,
  } : null;

  // Library y H5P usan filtro por grupo (no por carrera)
  let audienceGroupId: string | null = null;
  if (userId) {
    const g = await getUserGroup(userId);
    audienceGroupId = g?.id ?? null;
  }
  const groupFilter = `(audience_group_id IS NULL OR (? IS NOT NULL AND audience_group_id = ?))`;

  const [libR] = await getPool().execute(
    `SELECT * FROM library_items WHERE status = 'active' AND ${groupFilter} ORDER BY id ASC`, [audienceGroupId, audienceGroupId]);
  const libraryItems = (libR as any[]).map((l: any) => ({
    id: l.library_key, title: l.title, description: l.description || "",
    category: l.category || "Guía", type: l.type || "PDF", url: l.url || "",
    uploadedAt: l.uploaded_at || "", thematicArea: l.thematic_area || "", status: l.status || "active",
  }));
  const [h5pR] = await getPool().execute(
    `SELECT * FROM h5p_contents WHERE status = 'active' AND ${groupFilter} ORDER BY id ASC`, [audienceGroupId, audienceGroupId]);
  const h5pContents = (h5pR as any[]).map((h: any) => ({
    id: h.content_key, title: h.title, description: h.description || "",
    type: h.type || "interactive", thumbnailUrl: h.thumbnail_url || undefined,
    estimatedMinutes: h.estimated_minutes || 5, createdAt: h.created_at || "", status: h.status || "active",
    contentUrl: h.content_url || "",
  }));

  // Base Legal / repositorio de documentos: derivado de los recursos publicados
  const documents = libraryItems.map((l: any) => ({
    id: l.id,
    title: l.title,
    code: "",
    officialIssuer: "",
    year: new Date().getFullYear(),
    thematicArea: l.thematicArea || "Salud Pública",
    segmentation: "Transversal (85%)",
    summary: l.description || "",
    keyArticles: [] as string[],
    pages: 0,
    downloadSize: "",
    tags: [l.category].filter(Boolean),
    fullTextSnippet: l.description || "",
    driveUrl: l.url && l.url !== "#" ? l.url : undefined,
    sourceType: String(l.url || "").includes("drive") ? ("drive" as const) : ("upload" as const),
  }));
  const pick = async (table: string, orderBy = "id ASC") => {
    const [r] = await getPool().execute(`SELECT * FROM ${table} ORDER BY ${orderBy}`);
    return r as any[];
  };

  // Flashcard Topics (filtrados por carrera y grupo del usuario)
  let flashcardTopics: any[] = [];
  if (audienceCareerId) {
    const [topicRows] = await getPool().execute(
      `SELECT ft.* FROM flashcard_topics ft
       WHERE ft.status = 'active' AND (ft.career_id = ? OR ft.career_id IS NULL)
         AND (COALESCE(JSON_LENGTH(ft.audience_group_ids), 0) = 0
              OR (? IS NOT NULL AND JSON_CONTAINS(ft.audience_group_ids, JSON_QUOTE(?))))
       ORDER BY ft.thematic_area ASC, ft.sort_order ASC, ft.name ASC`,
      [audienceCareerId, audienceGroupId, audienceGroupId]);
    flashcardTopics = (topicRows as any[]).map((r: any) => ({
      id: r.id,
      careerId: r.career_id,
      thematicArea: r.thematic_area,
      name: r.name,
      description: r.description || "",
      sortOrder: r.sort_order,
    }));
  }

  const visibleTopicIds = new Set(flashcardTopics.map((topic) => String(topic.id)));
  const deckRows = (await pick("flashcard_decks")).filter((deck: any) =>
    deck.topic_id && visibleTopicIds.has(String(deck.topic_id)));
  const flashcardDecks = [];
  for (const dkt of deckRows) {
    const [cards] = await getPool().execute(
      `SELECT * FROM flashcards WHERE deck_id = ? AND status = 'active' ORDER BY card_order ASC`, [dkt.id]);
    flashcardDecks.push({
      // La interfaz del alumno abre el mazo por deckKey. Antes se enviaba
      // únicamente como id, por lo que el mazo se veía pero no se podía abrir.
      id: String(dkt.id), deckKey: dkt.deck_key, name: dkt.title, title: dkt.title,
      description: dkt.description || "",
      totalCards: dkt.total_cards || (cards as any[]).length,
      reviewCount: dkt.review_count || 0, dueDate: dkt.due_date || "",
      category: dkt.category || "",
      topicId: dkt.topic_id || null,
      thematicArea: dkt.category || "Otros", segmentation: "Basico",
      color: "emerald", icon: "Layers", masteredCards: 0,
      cards: (cards as any[]).map((c: any) => ({
        id: c.id, front: c.question, back: c.correct_answer,
        extra: c.explanation || undefined, difficulty: c.difficulty || "Intermedio",
        thematicArea: dkt.category || "", segmentation: "Basico",
        tags: [], timesReviewed: 0, easeFactor: 2.5, interval: 0, dueDate: dkt.due_date || "",
      })),
    });
  }
  const clinicalAreas = (await pick("clinical_areas", "display_order ASC")).map((a: any) => ({
    id: String(a.id), slug: a.slug, name: a.name, description: a.description || "",
    icon: a.icon || "Stethoscope", color: a.color || "emerald",
  }));
  const batchRows = await pick("clinical_batches");
  const clinicalBatches = [];
  for (const bt of batchRows) {
    const [cases] = await getPool().execute(
      `SELECT * FROM clinical_cases WHERE batch_id = ? ORDER BY id ASC`, [bt.id]);
    clinicalBatches.push({
      id: bt.slug, title: bt.title, description: bt.description || "",
      areaSlug: bt.area_slug || "", estimatedMinutes: bt.estimated_minutes || 0,
      totalCases: bt.total_cases || (cases as any[]).length,
      cases: (cases as any[]).map((c: any) => ({
        id: String(c.id), title: c.title, description: c.description || "",
        scenario: c.scenario || "", questions: safeJsonParse(c.questions, []),
        explanation: c.explanation || "", difficulty: c.difficulty || "Intermedio",
        thematicArea: c.thematic_area || "", estimatedMinutes: c.estimated_minutes || 5,
      })),
    });
  }
  const clinicalCases = clinicalBatches.flatMap((bt: any) =>
    bt.cases.map((c: any) => ({ ...c, batchId: bt.id })));

  const [bannerR] = await getPool().execute(`SELECT * FROM dashboard_banner WHERE status='active' ORDER BY id DESC LIMIT 1`);
  const bannerRaw = (bannerR as any[])[0];
  const banner = bannerRaw ? {
    id: String(bannerRaw.id), title: bannerRaw.title, subtitle: bannerRaw.subtitle || "",
    imageUrl: bannerRaw.image_url || undefined, ctaLabel: bannerRaw.cta_label || undefined,
    ctaTarget: bannerRaw.cta_target || undefined, status: bannerRaw.status,
  } : null;
  const [msgR] = await getPool().execute(`SELECT message_key, content FROM dashboard_messages`);
  const msgMap: Record<string, string> = {};
  for (const m of msgR as any[]) msgMap[m.message_key] = m.content;
  const messages = Object.keys(msgMap).length ? {
    welcomePhrase: msgMap["welcome_phrase"] || "",
    motivationalPhrase: msgMap["motivational_phrase"] || "",
    specialMessage: msgMap["special_message"] || undefined,
  } : null;
  const areaCards = (await pick("dashboard_areas", "display_order ASC")).map((a: any) => ({
    id: a.slug, code: a.code, name: a.name, description: a.description || "",
    imageUrl: a.image_url || undefined, gifUrl: a.gif_url || undefined,
    icon: a.icon || "Layers", color: a.color || "emerald", accentBg: a.accent_bg || "bg-emerald-50 border-emerald-200",
    order: a.display_order || 0, status: a.status, progress: 0,
    totalContents: 0, completedContents: 0, pendingContents: 0,
    state: "pendiente" as const, thematicArea: a.name,
  })).filter((a: any) => a.status === "active");
  const studyModules = (await pick("dashboard_modules", "display_order ASC")).map((m: any) => ({
    id: m.slug, name: m.name, description: m.description || "", icon: m.icon || "Layers",
    imageUrl: m.image_url || undefined, color: m.color || "emerald",
    accentBg: m.accent_bg || "bg-emerald-50 text-emerald-700 border-emerald-200",
    order: m.display_order || 0, status: m.status, countLabel: m.count_label || "actividades",
    count: 0, targetTab: m.target_tab || "classes",
  })).filter((m: any) => m.status === "active");
  const continueActivities: any[] = [];
  const [nextR] = await getPool().execute(`SELECT * FROM next_activity WHERE status='active' ORDER BY id DESC LIMIT 1`);
  const nextRaw = (nextR as any[])[0];
  const nextActivity = nextRaw ? {
    id: String(nextRaw.id), type: nextRaw.activity_type, title: nextRaw.title,
    schedule: nextRaw.schedule_text || "", description: nextRaw.description || "",
    icon: nextRaw.icon || "Flame", targetTab: nextRaw.target_tab || "banqueo",
  } : null;
  const recommendedActivities = (await pick("recommended_activities", "display_order ASC")).map((r: any) => ({
    id: String(r.id), title: r.title, description: r.description || "",
    icon: r.icon || "Lightbulb", targetTab: r.target_tab || "aprende-jugando", reason: r.reason || "",
  }));
  const quickAccess = (await pick("quick_access", "display_order ASC")).map((q: any) => ({
    id: String(q.id), label: q.label, icon: q.icon || "Layers", targetTab: q.target_tab || "classes",
  }));

  const isRestrictedTrial = Boolean(trial);
  const isAllowed = (type: "flashcard" | "clinical" | "h5p" | "banqueo" | "exam", key: string) => {
    if (!trial) return true;
    if (trial.effectiveStatus !== "active") return false;
    const allowed = {
      flashcard: trial.assignedFlashcardDeckKey,
      clinical: trial.assignedClinicalTopicId,
      h5p: trial.assignedH5pContentKey,
      banqueo: trial.assignedBanqueoSessionId,
      exam: trial.assignedExamKey,
    }[type];
    return Boolean(allowed && String(allowed) === String(key));
  };
  const trialExams = exams.map((exam: any) => isAllowed("exam", exam.id)
    ? { ...exam, trialAllowed: true }
    : { ...exam, questions: [], trialLocked: isRestrictedTrial });
  const trialSimulacro = simulacro && (!trial || (trial.effectiveStatus === "active" && trial.assignedExamKey === "__simulacro__"))
    ? simulacro
    : (simulacro ? { ...simulacro, questions: [], trialLocked: true } : null);
  const trialDecks = flashcardDecks.map((deck: any) => isAllowed("flashcard", deck.deckKey)
    ? { ...deck, trialAllowed: true }
    : { ...deck, cards: [], trialLocked: isRestrictedTrial });
  const trialH5p = h5pContents.map((content: any) => isAllowed("h5p", content.id)
    ? { ...content, trialAllowed: true }
    : { ...content, contentUrl: "", trialLocked: isRestrictedTrial });
  const trialLibrary = trial
    ? libraryItems.map((item: any) => ({ ...item, url: "", trialLocked: true }))
    : libraryItems;
  const trialClinicalBatches = clinicalBatches.map((batch: any) => {
    const allowed = batch.cases.some((item: any) => isAllowed("clinical", item.id));
    return allowed ? { ...batch, trialAllowed: true } : { ...batch, cases: [], trialLocked: isRestrictedTrial };
  });

  return {
    exams: trialExams, simulacro: trialSimulacro,
    documents: trial ? [] : documents, transversalTopics: [],
    flashcardDecks: trialDecks, flashcardTopics,
    clinicalCases: trial ? clinicalCases.map((item: any) => isAllowed("clinical", item.id) ? { ...item, trialAllowed: true } : { ...item, questions: [], scenario: "", trialLocked: true }) : clinicalCases,
    clinicalAreas, clinicalBatches: trialClinicalBatches,
    libraryItems: trialLibrary, h5pContents: trialH5p,
    areaCards, studyModules, banner, messages,
    continueActivities, nextActivity, recommendedActivities, quickAccess, trial,
  };
}

// ============================================================
// CPANEL: GESTIÓN TOTAL (alumnos · simulacros · recursos · CMS)
// ============================================================

export async function setUserStatus(userId: string, status: "pending" | "active" | "blocked") {
  await getPool().execute(`UPDATE users SET status = ? WHERE id = ?`, [status, userId]);
  return true;
}

export async function getUserDetail(userId: string) {
  const [rows] = await getPool().execute(
    `SELECT u.id, u.full_name, u.email, u.phone, u.status, (u.role = 'admin') AS is_admin,
            c.id AS career_id, c.name AS career_name
     FROM users u JOIN careers c ON c.id = u.career_id
     WHERE u.id = ? LIMIT 1`, [userId]);
  const u = (rows as any[])[0];
  if (!u) return null;
  const group = await getUserGroup(userId);
  const progress = await getStudentProgress(userId);
  return {
    id: u.id, fullName: u.full_name, email: u.email, phone: u.phone,
    status: u.status, isAdmin: Boolean(u.is_admin), careerId: u.career_id, careerName: u.career_name,
    group,
    progressSummary: {
      examResultsCount: progress?.examResults?.length || 0,
      lastActivity: progress?.lastActivity || null,
    },
    examHistory: progress?.examResults || [],
  };
}

const qKey = () => "q-" + crypto.randomBytes(4).toString("hex");

// Normaliza el texto de una pregunta para detectar duplicados aunque cambien
// mayúsculas, tildes-espacios extra o puntuación al final.
export function normalizeQuestionPrompt(text: string): string {
  return String(text || "")
    .toLowerCase()
    .normalize("NFD").replace(/[\u0300-\u036f]/g, "") // quita tildes
    .replace(/[¿?¡!.,;:]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

// question_key determinístico a partir del texto normalizado: si se reimporta
// la misma pregunta (mismo enunciado), cae en el mismo key y se actualiza
// en vez de crear un duplicado nuevo.
function deterministicQKey(prompt: string): string {
  const norm = normalizeQuestionPrompt(prompt);
  const hash = crypto.createHash("sha1").update(norm).digest("hex").slice(0, 16);
  return "qh-" + hash;
}

function mapIncomingSimQuestions(items: any[], startOrder: number) {
  return (items || []).filter((q) => q && q.prompt).map((q, i) => ({
    question_key: q.id || q.question_key || deterministicQKey(q.prompt),
    q_type: q.type || q.q_type || "multiple_choice",
    prompt: q.prompt,
    options: Array.isArray(q.options) ? JSON.stringify(q.options) : null,
    correct_answer: q.correctAnswer ?? q.correct_answer ?? null,
    ordered_steps: q.orderedSteps ? JSON.stringify(q.orderedSteps) : null,
    legal_basis: q.legalBasis ?? q.legal_basis ?? "",
    explanation: q.explanation ?? "",
    difficulty: q.difficulty || "Basico",
    thematic_area: q.thematicArea ?? q.thematic_area ?? "Salud Pública",
    thematic_type: q.thematicType ?? q.thematic_type ?? "Transversal",
    q_order: startOrder + i,
  }));
}

export async function addSimulacroQuestions(items: any[]): Promise<{ inserted: number; updated: number; total: number }> {
  if (!items || items.length === 0) return { inserted: 0, updated: 0, total: 0 };
  const mapped = mapIncomingSimQuestions(items, 0);
  if (mapped.length === 0) return { inserted: 0, updated: 0, total: 0 };

  // Detecta cuáles keys ya existen ANTES de insertar, para reportar
  // insertadas (nuevas) vs actualizadas (duplicado detectado y refrescado).
  const keys = mapped.map((q) => q.question_key);
  const placeholders = keys.map(() => "?").join(",");
  const [existingR] = await getPool().execute(
    `SELECT question_key FROM simulacro_questions WHERE question_key IN (${placeholders})`,
    keys
  );
  const existingKeys = new Set((existingR as any[]).map((r) => r.question_key));

  const [maxR] = await getPool().execute(`SELECT COALESCE(MAX(q_order),0) AS m FROM simulacro_questions`);
  let order = Number((maxR as any[])[0].m) + 1;
  let inserted = 0, updated = 0;
  for (const q of mapped) {
    if (existingKeys.has(q.question_key)) updated++; else inserted++;
    await getPool().execute(
      `INSERT INTO simulacro_questions
        (question_key, q_type, prompt, options, correct_answer, ordered_steps, legal_basis, explanation, difficulty, thematic_area, thematic_type, q_order)
       VALUES (?,?,?,?,?,?,?,?,?,?,?,?)
       ON DUPLICATE KEY UPDATE prompt=VALUES(prompt), options=VALUES(options), correct_answer=VALUES(correct_answer),
         legal_basis=VALUES(legal_basis), explanation=VALUES(explanation), difficulty=VALUES(difficulty), thematic_area=VALUES(thematic_area)`,
      [q.question_key, q.q_type, q.prompt, q.options, q.correct_answer, q.ordered_steps,
        q.legal_basis, q.explanation, q.difficulty, q.thematic_area, q.thematic_type, order]);
    order++;
  }
  return { inserted, updated, total: mapped.length };
}

export async function listSimulacroQuestions(limit = 500) {
  const safeLimit = Math.max(1, Math.min(Number(limit) || 500, 1000));
  const [rows] = await getPool().execute(`SELECT * FROM simulacro_questions ORDER BY q_order ASC LIMIT ${safeLimit}`);
  return (rows as any[]).map(mapQuestionRow);
}

export async function deleteSimulacroQuestion(key: string) {
  await getPool().execute(`DELETE FROM simulacro_questions WHERE question_key = ?`, [key]);
  return true;
}

export async function listGlobalExams() {
  await ensureSchemaV2().catch(() => {});
  const [rows] = await getPool().execute(
    `SELECT e.*, (SELECT COUNT(*) FROM exam_questions q WHERE q.exam_id = e.id) AS questions_count
     FROM exams e ORDER BY COALESCE(e.opens_at, e.created_at) ASC, e.created_at ASC`);
  return (rows as any[]).map((e) => ({
    id: e.id, examKey: e.exam_key, title: e.title, description: e.description || "",
    thematicArea: e.thematic_area || "", segmentationType: e.segmentation_type || "",
    timeLimitMinutes: e.time_limit_minutes, dateCreated: e.date_created || "",
    status: e.status, questionsCount: Number(e.questions_count || 0),
    audienceCareerId: e.audience_career_id ? String(e.audience_career_id) : null,
    audienceGroupIds: e.audience_group_ids ? String(e.audience_group_ids).split(",").filter(Boolean) : (e.audience_group_id ? [String(e.audience_group_id)] : []),
    opensAt: e.opens_at ? new Date(e.opens_at).toISOString() : null,
    closesAt: e.closes_at ? new Date(e.closes_at).toISOString() : null,
  }));
}

export async function getGlobalExam(key: string) {
  const [rows] = await getPool().execute(`SELECT * FROM exams WHERE exam_key = ? LIMIT 1`, [key]);
  const e = (rows as any[])[0];
  if (!e) return null;
  const [qs] = await getPool().execute(
    `SELECT * FROM exam_questions WHERE exam_id = ? ORDER BY q_order ASC`, [e.id]);
  return {
    id: e.id, examKey: e.exam_key, title: e.title, description: e.description || "",
    thematicArea: e.thematic_area || "", segmentationType: e.segmentation_type || "",
    timeLimitMinutes: e.time_limit_minutes, dateCreated: e.date_created || "",
    status: e.status || "active",
    audienceCareerId: e.audience_career_id ? String(e.audience_career_id) : null,
    audienceGroupIds: e.audience_group_ids ? String(e.audience_group_ids).split(",").filter(Boolean) : (e.audience_group_id ? [String(e.audience_group_id)] : []),
    opensAt: e.opens_at ? new Date(e.opens_at).toISOString() : null,
    closesAt: e.closes_at ? new Date(e.closes_at).toISOString() : null,
    questions: (qs as any[]).map(mapQuestionRow),
  };
}

export async function setGlobalExamMeta(key: string, meta: { status?: string; audienceCareerId?: string | null }) {
  const sets: string[] = []; const vals: any[] = [];
  if (meta.status !== undefined) { sets.push("status = ?"); vals.push(String(meta.status)); }
  if (meta.audienceCareerId !== undefined) { sets.push("audience_career_id = ?"); vals.push(meta.audienceCareerId ? String(meta.audienceCareerId) : null); }
  if (!sets.length) return;
  vals.push(key);
  await getPool().execute(`UPDATE exams SET ${sets.join(", ")} WHERE exam_key = ?`, vals);
}

/** "2026-12-19T08:00" (hora Perú) → Date. Vacío = sin fecha de apertura. */
export function parseOpensAt(v: unknown, defHour = 8, defMin = 0): Date | null | undefined {
  if (v === undefined) return undefined;
  const s = String(v ?? "").trim();
  if (!s) return null;
  const m = s.match(/^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2}))?/);
  if (!m) return undefined;
  // Perú = UTC-5 todo el año
  return new Date(Date.UTC(+m[1], +m[2] - 1, +m[3], (m[4] ? +m[4] : defHour) + 5, m[5] ? +m[5] : defMin));
}

export async function saveGlobalExam(p: any): Promise<{ examKey: string }> {
  await ensureSchemaV2().catch(() => {});
  const key = p.examKey || p.exam_key || ("exam-" + crypto.randomBytes(4).toString("hex"));
  const dateLabel = p.dateCreated || new Date().toLocaleDateString("es-PE", { day: "2-digit", month: "short", year: "numeric" });
  const audience = p.audienceCareerId ? String(p.audienceCareerId) : null;
  const [exists] = await getPool().execute(`SELECT id FROM exams WHERE exam_key = ? LIMIT 1`, [key]);
  let examId: any;
  if ((exists as any[]).length > 0) {
    examId = ((exists as any[])[0] as any).id;
    await getPool().execute(
      `UPDATE exams SET title=?, description=?, thematic_area=?, segmentation_type=?, time_limit_minutes=?, status=?, audience_career_id=? WHERE id=?`,
      [p.title || "", p.description || "", p.thematicArea || "Mezcla de áreas",
        p.segmentationType || "Transversal (85%)", p.timeLimitMinutes || 15,
        p.status || "pending", audience, examId]);
  } else {
    const newRowId = crypto.randomUUID();
    await getPool().execute(
      `INSERT INTO exams (id, exam_key, title, description, thematic_area, segmentation_type, time_limit_minutes, source_doc_name, date_created, status, audience_career_id)
       VALUES (?, ?,?,?,?,?,?,?,?,?,?)`,
      [newRowId, key, p.title || "", p.description || "", p.thematicArea || "Mezcla de áreas",
        p.segmentationType || "Transversal (85%)", p.timeLimitMinutes || 15,
        p.sourceDocName || "", dateLabel, p.status || "active", audience]);
    examId = newRowId;
  }
  if (Array.isArray(p.audienceGroupIds)) {
    await ensureExamGroupColumn();
    const ids = [...new Set(p.audienceGroupIds.map((x: any) => String(x || "").trim()).filter(Boolean))];
    await getPool().execute(`UPDATE exams SET audience_group_id = NULL, audience_group_ids = ? WHERE id = ?`, [ids.length ? ids.join(",") : null, examId]).catch(() => {});
  }
  const opensAt = parseOpensAt(p.opensAt);
  if (opensAt !== undefined) {
    await getPool().execute(`UPDATE exams SET opens_at = ? WHERE id = ?`, [opensAt, examId]).catch(() => {});
  }
  const closesAt = parseOpensAt(p.closesAt, 23, 59);
  if (closesAt !== undefined) {
    await getPool().execute(`UPDATE exams SET closes_at = ? WHERE id = ?`, [closesAt, examId]).catch(() => {});
  }
  if (Array.isArray(p.questions)) {
    await getPool().execute(`DELETE FROM exam_questions WHERE exam_id = ?`, [examId]);
    const qs = mapIncomingQuestions(p.questions.map((q: any) => ({ ...q, id: undefined }))).slice(0, 500);
    for (const q of qs) {
      await getPool().execute(
        `INSERT INTO exam_questions (exam_id, question_key, q_type, prompt, options, correct_answer, ordered_steps, legal_basis, explanation, difficulty, thematic_area, thematic_type, q_order)
         VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)`,
        [examId, "ge-" + crypto.randomBytes(4).toString("hex") + "-" + q.q_order, q.q_type, q.prompt,
          q.options, q.correct_answer, q.ordered_steps, q.legal_basis, q.explanation,
          q.difficulty, q.thematic_area, q.thematic_type, q.q_order]);
    }
  }
  return { examKey: key };
}

export async function deleteGlobalExam(key: string) {
  await getPool().execute(`DELETE FROM exams WHERE exam_key = ?`, [key]);
  return true;
}

export async function listLibraryAdmin() {
  const [rows] = await getPool().execute(`SELECT * FROM library_items ORDER BY created_at DESC`);
  return (rows as any[]).map((l) => ({
    id: l.id, libraryKey: l.library_key, title: l.title, description: l.description || "",
    category: l.category || "Guía", type: l.type || "PDF", url: l.url || "",
    uploadedAt: l.uploaded_at || "", thematicArea: l.thematic_area || "", status: l.status || "active",
    audienceGroupId: l.audience_group_id ? String(l.audience_group_id) : null,
  }));
}

export async function saveLibraryItem(p: any): Promise<{ libraryKey: string }> {
  const key = p.libraryKey || p.library_key || ("lib-" + crypto.randomBytes(4).toString("hex"));
  await getPool().execute(
    `INSERT INTO library_items (library_key, title, description, category, type, url, uploaded_at, thematic_area, status, audience_group_id)
     VALUES (?,?,?,?,?,?,?,?,?,?)
     ON DUPLICATE KEY UPDATE title=VALUES(title), description=VALUES(description), category=VALUES(category), type=VALUES(type), url=VALUES(url), thematic_area=VALUES(thematic_area), status=VALUES(status), audience_group_id=VALUES(audience_group_id)`,
    [key, p.title || "", p.description || "", p.category || "Guía", p.type || "PDF",
      p.url || "", p.uploadedAt || new Date().toLocaleDateString("es-PE"), p.thematicArea || "",
      p.status || "active", p.audienceGroupId ? String(p.audienceGroupId) : null]);
  return { libraryKey: key };
}

export async function deleteLibraryItem(key: string) {
  await getPool().execute(`DELETE FROM library_items WHERE library_key = ?`, [key]);
  return true;
}

export async function listH5PAdmin() {
  const [rows] = await getPool().execute(`SELECT * FROM h5p_contents ORDER BY created_at_label DESC`);
  return (rows as any[]).map((h) => ({
    id: h.id, contentKey: h.content_key, title: h.title, description: h.description || "",
    type: h.type || "interactive", thumbnailUrl: h.thumbnail_url || null,
    estimatedMinutes: h.estimated_minutes || 5, createdAt: h.created_at_label || "",
    status: h.status || "active", contentUrl: h.content_url || "",
    audienceGroupId: h.audience_group_id ? String(h.audience_group_id) : null,
  }));
}

export async function saveH5PContent(p: any): Promise<{ contentKey: string }> {
  const key = p.contentKey || p.content_key || ("h5p-" + crypto.randomBytes(4).toString("hex"));
  await getPool().execute(
    `INSERT INTO h5p_contents (content_key, title, description, type, thumbnail_url, estimated_minutes, created_at_label, status, content_url, audience_group_id)
     VALUES (?,?,?,?,?,?,?,?,?,?)
     ON DUPLICATE KEY UPDATE title=VALUES(title), description=VALUES(description), type=VALUES(type), thumbnail_url=VALUES(thumbnail_url), estimated_minutes=VALUES(estimated_minutes), status=VALUES(status), content_url=VALUES(content_url), audience_group_id=VALUES(audience_group_id)`,
    [key, p.title || "", p.description || "", p.type || "interactive", p.thumbnailUrl || null,
      p.estimatedMinutes || 5, p.createdAt || new Date().toLocaleDateString("es-PE"), p.status || "active",
      p.contentUrl || null, p.audienceGroupId ? String(p.audienceGroupId) : null]);
  return { contentKey: key };
}

export async function deleteH5PContent(key: string) {
  await getPool().execute(`DELETE FROM h5p_contents WHERE content_key = ?`, [key]);
  return true;
}

export async function listDecksAdmin() {
  const [decks] = await getPool().execute(`SELECT d.*, (SELECT COUNT(*) FROM flashcard_cards c WHERE c.deck_id = d.id) AS cards_count FROM flashcard_decks d ORDER BY d.created_at DESC`);
  return (decks as any[]).map((d) => ({
    id: d.id, deckKey: d.deck_key, title: d.title, description: d.description || "",
    category: d.category || "", dueDate: d.due_date || "",
    totalCards: Number(d.cards_count || 0), reviewCount: d.review_count || 0,
  }));
}

export async function saveDeck(p: any): Promise<{ deckKey: string }> {
  const key = p.deckKey || p.deck_key || ("deck-" + crypto.randomBytes(4).toString("hex"));
  const cards = Array.isArray(p.cards) ? p.cards.filter((c: any) => c && c.question && c.answer) : [];
  const [exists] = await getPool().execute(`SELECT id FROM flashcard_decks WHERE deck_key = ? LIMIT 1`, [key]);
  let deckId: any;
  if ((exists as any[]).length > 0) {
    deckId = ((exists as any[])[0] as any).id;
    await getPool().execute(
      `UPDATE flashcard_decks SET title=?, description=?, category=?, due_date=?, total_cards=?, topic_id=? WHERE id=?`,
      [p.title || "", p.description || "", p.category || "", p.dueDate || "", cards.length, p.topicId || null, deckId]);
  } else {
    const newRowId = crypto.randomUUID();
    await getPool().execute(
      `INSERT INTO flashcard_decks (id, deck_key, title, description, total_cards, due_date, category, topic_id)
       VALUES (?, ?,?,?,?,?,?,?)`,
      [newRowId, key, p.title || "", p.description || "", cards.length, p.dueDate || "", p.category || "", p.topicId || null]);
    deckId = newRowId;
  }
  if (Array.isArray(p.cards)) {
    await getPool().execute(`DELETE FROM flashcard_cards WHERE deck_id = ?`, [deckId]);
    let i = 1;
    for (const c of cards) {
      await getPool().execute(
        `INSERT INTO flashcard_cards (deck_id, card_key, question, answer, extra, difficulty, card_order)
         VALUES (?,?,?,?,?,?,?)`,
        [deckId, "card-" + crypto.randomBytes(3).toString("hex") + "-" + i, c.question, c.answer,
          c.extra || null, c.difficulty || "Intermedio", i]);
      i++;
    }
  }
  return { deckKey: key };
}

export async function deleteDeck(key: string) {
  await getPool().execute(`DELETE FROM flashcard_decks WHERE deck_key = ?`, [key]);
  return true;
}

// ===== FLASHCARD TOPICS =====
export async function listFlashcardTopics(careerId?: string, thematicArea?: string) {
  let sql = `SELECT ft.*, COALESCE(c.name, 'Todas las carreras') as career_name FROM flashcard_topics ft
             LEFT JOIN careers c ON c.id = ft.career_id
             WHERE ft.status = 'active'`;
  const params: any[] = [];
  if (careerId) { sql += ` AND ft.career_id = ?`; params.push(careerId); }
  if (thematicArea) { sql += ` AND ft.thematic_area = ?`; params.push(thematicArea); }
  sql += ` ORDER BY career_name, ft.thematic_area, ft.sort_order, ft.name`;
  const [rows] = await getPool().execute(sql, params);
  return (rows as any[]).map((r) => ({
    id: r.id,
    careerId: r.career_id,
    careerName: r.career_name,
    thematicArea: r.thematic_area,
    name: r.name,
    description: r.description || "",
    sortOrder: r.sort_order,
    status: r.status,
  }));
}

export async function createFlashcardTopic(p: { careerId: string; thematicArea: string; name: string; description?: string; sortOrder?: number }) {
  const newRowId = crypto.randomUUID();
  await getPool().execute(
    `INSERT INTO flashcard_topics (id, career_id, thematic_area, name, description, sort_order)
     VALUES (?, ?,?,?,?,?)`,
    [newRowId, p.careerId, p.thematicArea, p.name, p.description || "", p.sortOrder || 0]
  );
  return { id: newRowId };
}

export async function updateFlashcardTopic(id: string, p: { name?: string; description?: string; sortOrder?: number; status?: string }) {
  const sets: string[] = [];
  const vals: any[] = [];
  if (p.name !== undefined) { sets.push("name = ?"); vals.push(p.name); }
  if (p.description !== undefined) { sets.push("description = ?"); vals.push(p.description); }
  if (p.sortOrder !== undefined) { sets.push("sort_order = ?"); vals.push(p.sortOrder); }
  if (p.status !== undefined) { sets.push("status = ?"); vals.push(p.status); }
  if (!sets.length) return;
  vals.push(id);
  await getPool().execute(`UPDATE flashcard_topics SET ${sets.join(", ")}, updated_at = NOW() WHERE id = ?`, vals);
  return true;
}

export async function deleteFlashcardTopic(id: string) {
  await getPool().execute(`DELETE FROM flashcard_topics WHERE id = ?`, [id]);
  return true;
}

// ===== NUEVO SISTEMA DE FLASHCARDS (SIN GIFT) =====

// --- FLASHCARD TOPICS (Admin) ---
export async function listFlashcardTopicsAdmin(careerId?: string, thematicArea?: string) {
  let sql = `SELECT ft.*, COALESCE(c.name, 'Todas las carreras') as career_name FROM flashcard_topics ft
             LEFT JOIN careers c ON c.id = ft.career_id
             WHERE ft.status = 'active'`;
  const params: any[] = [];
  if (careerId) { sql += ` AND ft.career_id = ?`; params.push(careerId); }
  if (thematicArea) { sql += ` AND ft.thematic_area = ?`; params.push(thematicArea); }
  sql += ` ORDER BY career_name, ft.thematic_area, ft.sort_order, ft.name`;
  const [rows] = await getPool().execute(sql, params);
  return (rows as any[]).map((r) => ({
    id: r.id,
    careerId: r.career_id,
    careerName: r.career_name,
    thematicArea: r.thematic_area,
    name: r.name,
    description: r.description || "",
    sortOrder: r.sort_order,
    audienceGroupIds: r.audience_group_ids || [],
    status: r.status,
    createdAt: r.created_at,
    updatedAt: r.updated_at,
  }));
}

export async function createFlashcardTopicAdmin(p: { careerId?: string | null; groupIds?: string[]; thematicArea: string; name: string; description?: string; sortOrder?: number }) {
  const newRowId = crypto.randomUUID();
  await getPool().execute(
    `INSERT INTO flashcard_topics (id, career_id, thematic_area, name, description, sort_order, audience_group_ids)
     VALUES (?, ?,?,?,?,?,?)`,
    [newRowId, p.careerId || null, p.thematicArea, p.name, p.description || "", p.sortOrder || 0, mysqlJsonArray(p.groupIds)]
  );
  return { id: newRowId };
}

export async function updateFlashcardTopicAdmin(id: string, p: { name?: string; description?: string; sortOrder?: number; status?: string }) {
  const sets: string[] = [];
  const vals: any[] = [];
  if ((p as any).careerId !== undefined) { sets.push("career_id = ?"); vals.push((p as any).careerId || null); }
  if (p.name !== undefined) { sets.push("name = ?"); vals.push(p.name); }
  if (p.description !== undefined) { sets.push("description = ?"); vals.push(p.description); }
  if (p.sortOrder !== undefined) { sets.push("sort_order = ?"); vals.push(p.sortOrder); }
  if (p.status !== undefined) { sets.push("status = ?"); vals.push(p.status); }
  if ((p as any).thematicArea !== undefined) { sets.push("thematic_area = ?"); vals.push((p as any).thematicArea); }
  if ((p as any).audienceGroupIds !== undefined) { sets.push("audience_group_ids = ?"); vals.push(mysqlJsonArray((p as any).audienceGroupIds)); }
  if (!sets.length) return;
  vals.push(id);
  await getPool().execute(`UPDATE flashcard_topics SET ${sets.join(", ")}, updated_at = NOW() WHERE id = ?`, vals);
  return true;
}

export async function deleteFlashcardTopicAdmin(id: string) {
  await getPool().execute(`DELETE FROM flashcard_topics WHERE id = ?`, [id]);
  return true;
}

// --- FLASHCARD DECKS (Admin) ---
export async function listFlashcardDecksAdmin(topicId?: string) {
  let sql = `SELECT fd.*, ft.name as topic_name FROM flashcard_decks fd
             LEFT JOIN flashcard_topics ft ON ft.id = fd.topic_id
             WHERE 1=1`;
  const params: any[] = [];
  if (topicId) { sql += ` AND fd.topic_id = ?`; params.push(topicId); }
  sql += ` ORDER BY fd.created_at DESC`;
  const [rows] = await getPool().execute(sql, params);
  return (rows as any[]).map((r) => ({
    id: r.id,
    deckKey: r.deck_key,
    topicId: r.topic_id,
    topicName: r.topic_name,
    title: r.title,
    description: r.description || "",
    category: r.category || "General",
    totalCards: r.total_cards,
    reviewCount: r.review_count,
    dueDate: r.due_date,
    createdAt: r.created_at,
    updatedAt: r.updated_at,
  }));
}

export async function createFlashcardDeckAdmin(p: { topicId: string; title: string; description?: string; category?: string }) {
  const deckKey = "dk-" + crypto.randomBytes(4).toString("hex");
  const newRowId = crypto.randomUUID();
  await getPool().execute(
    `INSERT INTO flashcard_decks (id, deck_key, topic_id, title, description, category)
     VALUES (?, ?,?,?,?,?)`,
    [newRowId, deckKey, p.topicId, p.title, p.description || "", p.category || "General"]
  );
  return { id: newRowId, deckKey };
}

export async function updateFlashcardDeckAdmin(id: string, p: { title?: string; description?: string; category?: string }) {
  const sets: string[] = [];
  const vals: any[] = [];
  if (p.title !== undefined) { sets.push("title = ?"); vals.push(p.title); }
  if (p.description !== undefined) { sets.push("description = ?"); vals.push(p.description); }
  if (p.category !== undefined) { sets.push("category = ?"); vals.push(p.category); }
  if (!sets.length) return;
  vals.push(id);
  await getPool().execute(`UPDATE flashcard_decks SET ${sets.join(", ")}, updated_at = NOW() WHERE id = ?`, vals);
  return true;
}

export async function deleteFlashcardDeckAdmin(id: string) {
  await getPool().execute(`DELETE FROM flashcard_decks WHERE id = ?`, [id]);
  return true;
}

// --- FLASHCARDS (Admin) ---
export async function listFlashcardsAdmin(deckId: string) {
  const [rows] = await getPool().execute(
    `SELECT * FROM flashcards WHERE deck_id = ? ORDER BY card_order ASC`,
    [deckId]
  );
  return (rows as any[]).map((r) => ({
    id: r.id,
    deckId: r.deck_id,
    cardOrder: r.card_order,
    imageUrl: r.image_url,
    imageWidth: r.image_width,
    imageHeight: r.image_height,
    imageFit: r.image_fit,
    imageAlt: r.image_alt,
    question: r.question,
    correctAnswer: r.correct_answer,
    explanation: r.explanation || "",
    difficulty: r.difficulty,
    tags: r.tags || [],
    status: r.status,
    createdAt: r.created_at,
    updatedAt: r.updated_at,
  }));
}

export async function createFlashcardAdmin(p: {
  deckId: string; cardOrder: number;
  imageUrl?: string; imageWidth?: number; imageHeight?: number; imageFit?: "contain" | "cover"; imageAlt?: string;
  question: string; correctAnswer: string; explanation?: string;
  difficulty?: string; tags?: string[];
}) {
  const newRowId = crypto.randomUUID();
  await getPool().execute(
    `INSERT INTO flashcards (id, deck_id, card_order, image_url, image_width, image_height, image_fit, image_alt, question, correct_answer, explanation, difficulty, tags)
     VALUES (?, ?,?,?,?,?,?,?,?,?,?,?,?)`,
    [newRowId, p.deckId, p.cardOrder, p.imageUrl || null, p.imageWidth || null, p.imageHeight || null, p.imageFit || "contain", p.imageAlt || null,
     p.question, p.correctAnswer, p.explanation || null, p.difficulty || "Intermedio", mysqlJsonArray(p.tags)]
  );
  // Actualizar total_cards en el deck
  await getPool().execute(
    `UPDATE flashcard_decks SET total_cards = (SELECT COUNT(*) FROM flashcards WHERE deck_id = ?) WHERE id = ?`,
    [p.deckId, p.deckId]
  );
  return { id: newRowId };
}

export async function updateFlashcardAdmin(id: string, p: any) {
  const sets: string[] = [];
  const vals: any[] = [];
  const fields: Record<string, string> = {
    cardOrder: "card_order", imageUrl: "image_url", imageWidth: "image_width",
    imageHeight: "image_height", imageFit: "image_fit", imageAlt: "image_alt",
    question: "question", correctAnswer: "correct_answer", explanation: "explanation",
    difficulty: "difficulty", tags: "tags", status: "status",
  };
  for (const [field, column] of Object.entries(fields)) {
    if (p[field] !== undefined) {
      sets.push(`${column} = ?`);
      vals.push(field === "tags" ? mysqlJsonArray(p[field]) : p[field]);
    }
  }
  if (!sets.length) return;
  vals.push(id);
  await getPool().execute(`UPDATE flashcards SET ${sets.join(", ")}, updated_at = NOW() WHERE id = ?`, vals);
  return true;
}

export async function deleteFlashcardAdmin(id: string) {
  // Obtener deck_id antes de borrar
  const [rows] = await getPool().execute(`SELECT deck_id FROM flashcards WHERE id = ?`, [id]);
  const deckId = (rows as any[])[0]?.deck_id;
  // Las instalaciones antiguas pueden tener estas llaves foráneas sin CASCADE.
  // Se limpian antes de borrar la tarjeta para que el botón siempre funcione.
  const cleanRelated = async (sql: string) => { try { await getPool().execute(sql, [id]); } catch { /* tabla o relación antigua */ } };
  await cleanRelated(`DELETE FROM flashcard_answers WHERE flashcard_id = ?`);
  await cleanRelated(`DELETE FROM flashcard_progress WHERE flashcard_id = ?`);
  await getPool().execute(`DELETE FROM flashcards WHERE id = ?`, [id]);
  // Actualizar total_cards
  if (deckId) {
    await getPool().execute(
      `UPDATE flashcard_decks SET total_cards = (SELECT COUNT(*) FROM flashcards WHERE deck_id = ?) WHERE id = ?`,
      [deckId, deckId]
    );
  }
  return true;
}

// --- FLASHCARD TOPICS (Student) ---
export async function listFlashcardTopicsForStudent(studentId: string) {
  const user = await getUserDetail(studentId);
  if (!user?.careerId) return [];
  const group = await getUserGroup(studentId);
  const groupId = group?.id ?? null;
  const [rows] = await getPool().execute(
    `SELECT ft.* FROM flashcard_topics ft
     WHERE ft.status = 'active' AND (ft.career_id = ? OR ft.career_id IS NULL)
       AND (COALESCE(JSON_LENGTH(ft.audience_group_ids), 0) = 0
            OR (? IS NOT NULL AND JSON_CONTAINS(ft.audience_group_ids, JSON_QUOTE(?))))
     ORDER BY ft.thematic_area, ft.sort_order, ft.name`,
    [user.careerId, groupId, groupId]
  );
  return (rows as any[]).map((r) => ({
    id: r.id,
    careerId: r.career_id,
    thematicArea: r.thematic_area,
    name: r.name,
    description: r.description || "",
    sortOrder: r.sort_order,
  }));
}

export async function listFlashcardDecksForStudent(topicId: string) {
  const [rows] = await getPool().execute(
    `SELECT * FROM flashcard_decks WHERE topic_id = ? ORDER BY created_at ASC`,
    [topicId]
  );
  return (rows as any[]).map((r) => ({
    id: r.id,
    deckKey: r.deck_key,
    topicId: r.topic_id,
    title: r.title,
    description: r.description || "",
    category: r.category || "General",
    totalCards: r.total_cards,
    reviewCount: r.review_count,
    dueDate: r.due_date,
  }));
}

export async function getFlashcardDeckWithCards(deckKey: string) {
  const [deckRows] = await getPool().execute(
    `SELECT * FROM flashcard_decks WHERE deck_key = ? LIMIT 1`,
    [deckKey]
  );
  if ((deckRows as any[]).length === 0) return null;
  const deck = (deckRows as any[])[0];
  const [cardRows] = await getPool().execute(
    `SELECT * FROM flashcards WHERE deck_id = ? AND status = 'active' ORDER BY card_order ASC`,
    [deck.id]
  );
  return {
    id: deck.id,
    deckKey: deck.deck_key,
    topicId: deck.topic_id,
    title: deck.title,
    description: deck.description || "",
    category: deck.category || "General",
    totalCards: deck.total_cards,
    cards: (cardRows as any[]).map((c) => ({
      id: c.id,
      deckId: c.deck_id,
      cardOrder: c.card_order,
      imageUrl: c.image_url,
      imageWidth: c.image_width,
      imageHeight: c.image_height,
      imageFit: c.image_fit,
      imageAlt: c.image_alt,
      question: c.question,
      correctAnswer: c.correct_answer,
      explanation: c.explanation || "",
      difficulty: c.difficulty,
      tags: c.tags || [],
    })),
  };
}

// --- FLASHCARD ATTEMPTS (Student) ---
export async function startFlashcardAttempt(studentId: string, deckKey: string) {
  const deck = await getFlashcardDeckWithCards(deckKey);
  if (!deck || deck.cards.length === 0) return { error: "No hay flashcards en este mazo." };
  // El id de la tabla es UUID en Supabase; un hexadecimal sin guiones provoca
  // un error y dejaba la pantalla del alumno en "Cargando flashcards".
  const attemptId = crypto.randomUUID();
  await getPool().execute(
    `INSERT INTO flashcard_attempts (id, student_id, deck_id, status, total_cards, started_at)
     VALUES (?,?,?,?,?,NOW())`,
    [attemptId, studentId, deck.id, "in_progress", deck.cards.length]
  );
  return {
    attemptId,
    deckTitle: deck.title,
    totalCards: deck.cards.length,
    cards: deck.cards,
  };
}

export async function answerFlashcard(payload: {
  attemptId: string;
  flashcardId: string;
  studentAnswer: string;
  timeSpentSeconds: number;
}) {
  const { attemptId, flashcardId, studentAnswer, timeSpentSeconds } = payload;
  // Obtener respuesta correcta
  const [cardRows] = await getPool().execute(
    `SELECT correct_answer, explanation FROM flashcards WHERE id = ? LIMIT 1`,
    [flashcardId]
  );
  if ((cardRows as any[]).length === 0) return { error: "Flashcard no encontrada." };
  const card = (cardRows as any[])[0];
  const correct = card.correct_answer.trim().toLowerCase();
  const given = studentAnswer.trim().toLowerCase();
  const isCorrect = correct === given;
  await getPool().execute(
    `INSERT INTO flashcard_answers (id, attempt_id, flashcard_id, student_answer, correct_answer, is_correct, time_spent_seconds)
     VALUES (?,?,?,?,?,?,?)`,
    [crypto.randomUUID(), attemptId, flashcardId, studentAnswer, card.correct_answer, isCorrect, timeSpentSeconds]
  );
  // Actualizar contadores
  await getPool().execute(
    `UPDATE flashcard_attempts SET
      studied_cards = studied_cards + 1,
      correct_count = correct_count + ?,
      incorrect_count = incorrect_count + ?
     WHERE id = ?`,
    [isCorrect ? 1 : 0, isCorrect ? 0 : 1, attemptId]
  );
  return {
    correctAnswer: card.correct_answer,
    explanation: card.explanation || "",
    isCorrect,
  };
}

export async function finishFlashcardAttempt(attemptId: string) {
  const [attemptRows] = await getPool().execute(
    `SELECT * FROM flashcard_attempts WHERE id = ? LIMIT 1`,
    [attemptId]
  );
  if ((attemptRows as any[]).length === 0) return { error: "Intento no encontrado." };
  const attempt = (attemptRows as any[])[0];
  await getPool().execute(
    `UPDATE flashcard_attempts SET status = 'completed', finished_at = NOW(),
      duration_seconds = EXTRACT(EPOCH FROM (NOW() - started_at))::int
     WHERE id = ?`,
    [attemptId]
  );
  return {
    totalCards: attempt.total_cards,
    studiedCards: attempt.studied_cards,
    correctCount: attempt.correct_count,
    incorrectCount: attempt.incorrect_count,
    durationSeconds: Math.round((Date.now() - new Date(attempt.started_at).getTime()) / 1000),
  };
}

// --- FLASHCARD PROGRESS (SM-2) ---
export async function getFlashcardProgress(studentId: string, flashcardId: string) {
  const [rows] = await getPool().execute(
    `SELECT * FROM flashcard_progress WHERE student_id = ? AND flashcard_id = ? LIMIT 1`,
    [studentId, flashcardId]
  );
  if ((rows as any[]).length === 0) return null;
  const p = (rows as any[])[0];
  return {
    studentId: p.student_id,
    flashcardId: p.flashcard_id,
    easeFactor: p.ease_factor,
    intervalDays: p.interval_days,
    repetitions: p.repetitions,
    dueDate: p.due_date,
    lastReviewed: p.last_reviewed,
    timesReviewed: p.times_reviewed,
  };
}

export async function updateFlashcardProgress(studentId: string, flashcardId: string, known: boolean) {
  const existing = await getFlashcardProgress(studentId, flashcardId);
  let ease = existing?.easeFactor || 2.5;
  let interval = existing?.intervalDays || 0;
  let reps = existing?.repetitions || 0;
  const now = new Date();
  if (known) {
    if (reps === 0) interval = 1;
    else if (reps === 1) interval = 6;
    else interval = Math.round(interval * ease);
    reps += 1;
    ease = Math.max(1.3, ease + 0.1 - (5 - 5) * (0.08 + (5 - 5) * 0.02)); // q=5 (fácil)
  } else {
    reps = 0;
    interval = 0;
    ease = Math.max(1.3, ease - 0.2);
  }
  const due = new Date(now.getTime() + interval * 24 * 60 * 60 * 1000);
  await getPool().execute(
    `INSERT INTO flashcard_progress (id, student_id, flashcard_id, ease_factor, interval_days, repetitions, due_date, last_reviewed, times_reviewed)
     VALUES (?,?,?,?,?,?,?,?,?)
     ON DUPLICATE KEY UPDATE
      ease_factor = VALUES(ease_factor),
      interval_days = VALUES(interval_days),
      repetitions = VALUES(repetitions),
      due_date = VALUES(due_date),
      last_reviewed = VALUES(last_reviewed),
      times_reviewed = VALUES(times_reviewed)`,
    [crypto.randomUUID(), studentId, flashcardId, ease, interval, reps, due.toISOString(), now.toISOString(), (existing?.timesReviewed || 0) + 1]
  );
  return { easeFactor: ease, intervalDays: interval, repetitions: reps, dueDate: due.toISOString() };
}

export async function listClinicalBatchesAdmin() {
  const [batches] = await getPool().execute(`SELECT * FROM clinical_batches ORDER BY created_at DESC`);
  const out: any[] = [];
  for (const b of batches as any[]) {
    const [cases] = await getPool().execute(`SELECT * FROM clinical_cases WHERE batch_id = ? ORDER BY id ASC`, [b.id]);
    out.push({
      id: b.id, slug: b.slug, title: b.title, description: b.description || "",
      areaSlug: b.area_slug || "", estimatedMinutes: b.estimated_minutes || 0,
      cases: (cases as any[]).map((c) => ({
        title: c.title, scenario: c.scenario || "", questions: safeJsonParse(c.questions, []),
        explanation: c.explanation || "", difficulty: c.difficulty || "Intermedio",
      })),
    });
  }
  return out;
}

export async function saveClinicalBatch(p: any): Promise<{ slug: string }> {
  const slug = p.slug || slugify(p.title || "lote");
  const cases = Array.isArray(p.cases) ? p.cases.filter((c: any) => c && c.title) : [];
  const [exists] = await getPool().execute(`SELECT id FROM clinical_batches WHERE slug = ? LIMIT 1`, [slug]);
  let batchId: any;
  if ((exists as any[]).length > 0) {
    batchId = ((exists as any[])[0] as any).id;
    await getPool().execute(
      `UPDATE clinical_batches SET title=?, description=?, area_slug=?, estimated_minutes=?, total_cases=? WHERE id=?`,
      [p.title || "", p.description || "", p.areaSlug || "", p.estimatedMinutes || 0, cases.length, batchId]);
  } else {
    const newRowId = crypto.randomUUID();
    await getPool().execute(
      `INSERT INTO clinical_batches (id, slug, title, description, area_slug, estimated_minutes, total_cases)
       VALUES (?, ?,?,?,?,?,?)`,
      [newRowId, slug, p.title || "", p.description || "", p.areaSlug || "", p.estimatedMinutes || 0, cases.length]);
    batchId = newRowId;
  }
  if (Array.isArray(p.cases)) {
    await getPool().execute(`DELETE FROM clinical_cases WHERE batch_id = ?`, [batchId]);
    for (const c of cases) {
      await getPool().execute(
        `INSERT INTO clinical_cases (batch_id, area_slug, title, description, scenario, questions, explanation, difficulty, thematic_area, estimated_minutes)
         VALUES (?,?,?,?,?,?,?,?,?,?)`,
        [batchId, p.areaSlug || "", c.title, c.description || null, c.scenario || "",
          JSON.stringify(c.questions || []), c.explanation || "", c.difficulty || "Intermedio",
          p.areaSlug || "", c.estimatedMinutes || 5]);
    }
  }
  return { slug };
}

export async function deleteClinicalBatch(slug: string) {
  await getPool().execute(`DELETE FROM clinical_batches WHERE slug = ?`, [slug]);
  return true;
}

export async function getCmsAdmin() {
  const [bannerR] = await getPool().execute(`SELECT * FROM dashboard_banner ORDER BY id DESC LIMIT 1`);
  const bannerRaw = (bannerR as any[])[0];
  const banner = bannerRaw ? {
    title: bannerRaw.title, subtitle: bannerRaw.subtitle || "",
    ctaLabel: bannerRaw.cta_label || "", ctaTarget: bannerRaw.cta_target || "",
  } : { title: "", subtitle: "", ctaLabel: "", ctaTarget: "" };
  const [msgR] = await getPool().execute(`SELECT message_key, content FROM dashboard_messages`);
  const msgMap: Record<string, string> = {};
  for (const m of msgR as any[]) msgMap[m.message_key] = m.content;
  const [nextR] = await getPool().execute(`SELECT * FROM next_activity ORDER BY id DESC LIMIT 1`);
  const nextRaw = (nextR as any[])[0];
  const next = nextRaw ? {
    title: nextRaw.title, scheduleText: nextRaw.schedule_text || "",
    description: nextRaw.description || "", targetTab: nextRaw.target_tab || "banqueo",
  } : { title: "", scheduleText: "", description: "", targetTab: "banqueo" };
  return { banner, messages: msgMap, nextActivity: next };
}

export async function updateCmsBanner(d: { title: string; subtitle?: string; ctaLabel?: string; ctaTarget?: string }) {
  const [r] = await getPool().execute(`SELECT id FROM dashboard_banner ORDER BY id DESC LIMIT 1`);
  const row = (r as any[])[0];
  if (row) {
    await getPool().execute(
      `UPDATE dashboard_banner SET title=?, subtitle=?, cta_label=?, cta_target=? WHERE id=?`,
      [d.title || "", d.subtitle || "", d.ctaLabel || null, d.ctaTarget || null, row.id]);
  } else {
    await getPool().execute(
      `INSERT INTO dashboard_banner (title, subtitle, cta_label, cta_target) VALUES (?,?,?,?)`,
      [d.title || "", d.subtitle || "", d.ctaLabel || null, d.ctaTarget || null]);
  }
  return true;
}

export async function updateCmsMessages(m: Record<string, string>) {
  const entries: Array<[string, string]> = [
    ["welcome_phrase", m.welcomePhrase ?? ""],
    ["motivational_phrase", m.motivationalPhrase ?? ""],
    ["special_message", m.specialMessage ?? ""],
  ];
  for (const [k, v] of entries) {
    await getPool().execute(
      `INSERT INTO dashboard_messages (message_key, content) VALUES (?,?)
       ON DUPLICATE KEY UPDATE content = VALUES(content)`,
      [k, v]);
  }
  return true;
}

export async function updateCmsNextActivity(d: { title?: string; scheduleText?: string; description?: string; targetTab?: string }) {
  await getPool().execute(
    `UPDATE next_activity SET title=?, schedule_text=?, description=?, target_tab=? ORDER BY id DESC LIMIT 1`,
    [d.title || "", d.scheduleText || "", d.description || "", d.targetTab || "banqueo"]);
  return true;
}

// ============================================================
// CPANEL ERP v2: usuarios avanzados · copia de permisos · stats · resultados
// ============================================================

export async function bulkCreateUsers(rows: Array<{ fullName: string; email: string; password: string; phone?: string; careerSlug?: string; careerId?: number; role?: string; groupId?: string }>): Promise<{ created: number; errors: string[] }> {
  let created = 0;
  const errors: string[] = [];
  for (const r of rows || []) {
    try {
      if (!r.fullName || !r.email || !r.password) { errors.push(`Fila incompleta: ${r.email || "(sin correo)"}`); continue; }
      const dup = await findUserByEmail(r.email);
      if (dup) { errors.push(`Correo duplicado: ${r.email}`); continue; }
      let careerId = r.careerId;
      if (!careerId && r.careerSlug) {
        const c = await findCareerBySlug(r.careerSlug);
        if (!c) { errors.push(`Carrera inválida (${r.careerSlug}): ${r.email}`); continue; }
        careerId = c.id;
      }
      if (!careerId) { errors.push(`Sin carrera: ${r.email}`); continue; }
      const { hash, salt } = hashPassword(String(r.password));
      const role = r.role === "admin" ? "admin" : "student";
      await getPool().execute(
        `INSERT INTO users (full_name, email, phone, career_id, password_hash, salt, status, activation_code, role)
         VALUES (?, ?, ?, ?, ?, ?, 'active', NULL, ?)`,
        [r.fullName.trim(), String(r.email).toLowerCase().trim(), r.phone || "—", careerId, hash, salt, role]
      );
      created++;
      // Inscribe al alumno en el grupo (cohorte) de su carrera, si se eligió uno.
      if (r.groupId && role === "student") {
        try {
          const u = await findUserByEmail(String(r.email).toLowerCase().trim());
          if (u?.id) await assignUserToGroup(String(u.id), String(r.groupId));
        } catch (e: any) {
          errors.push(`${r.email}: creado, pero no se pudo asignar al grupo (${e?.message || "error"})`);
        }
      }
    } catch (e: any) {
      errors.push(`${r.email}: ${e?.message || "error"}`);
    }
  }
  return { created, errors };
}

export async function adminUpdateUser(id: string, d: Record<string, any>): Promise<boolean> {
  const map: Record<string, string> = {
    fullName: "full_name", email: "email", phone: "phone",
    status: "status", role: "role", careerId: "career_id",
  };
  const sets: string[] = [];
  const vals: any[] = [];
  for (const [k, col] of Object.entries(map)) {
    if (k in d && d[k] !== undefined && d[k] !== null && d[k] !== "") {
      let v = d[k];
      if (k === "email") v = String(v).toLowerCase();
      sets.push(`${col} = ?`);
      vals.push(v);
    }
  }
  if (!sets.length) return false;
  vals.push(id);
  await getPool().execute(`UPDATE users SET ${sets.join(", ")} WHERE id = ?`, vals);
  return true;
}

export async function adminDeleteUser(id: string): Promise<boolean> {
  // Limpieza explícita para instalaciones antiguas sin cascades completos.
  const cleanup = async (sql: string) => { try { await getPool().execute(sql, [id]); } catch { /* tabla opcional de una migración anterior */ } };
  await cleanup(`DELETE FROM user_groups WHERE user_id = ?`);
  await cleanup(`DELETE FROM sessions WHERE user_id = ?`);
  await cleanup(`DELETE FROM student_progress WHERE user_id = ?`);
  await cleanup(`DELETE FROM student_notifications WHERE user_id = ?`);
  await cleanup(`DELETE FROM flashcard_attempts WHERE student_id = ?`);
  await cleanup(`DELETE FROM clinical_attempts WHERE student_id = ?`);
  await cleanup(`UPDATE audit_log SET user_id = NULL WHERE user_id = ?`);
  await getPool().execute(`DELETE FROM users WHERE id = ?`, [id]);
  return true;
}

export async function copyGroupContent(sourceGroupId: string, targetGroupId: string): Promise<{ copied: number }> {
  const [rows] = await getPool().execute(
    `SELECT class_id, can_video, can_slides, can_apuntes, can_base_legal, can_exam
     FROM group_class_access WHERE group_id = ?`, [sourceGroupId]);
  const src = rows as any[];
  await getPool().execute(`DELETE FROM group_class_access WHERE group_id = ?`, [targetGroupId]);
  for (const r of src) {
    await getPool().execute(
      `INSERT INTO group_class_access (group_id, class_id, can_video, can_slides, can_apuntes, can_base_legal, can_exam)
       VALUES (?,?,?,?,?,?,?)`,
      [targetGroupId, r.class_id, r.can_video, r.can_slides, r.can_apuntes, r.can_base_legal, r.can_exam]);
  }
  return { copied: src.length };
}

export async function getSystemStats() {
  const q = async (sql: string): Promise<any> => {
    const [r] = await getPool().execute(sql);
    return (r as any[])[0];
  };
  const one = async (sql: string, col = "n"): Promise<number> => Number((await q(sql))?.[col] ?? 0);
  const users = await one(`SELECT COUNT(*) AS n FROM users`);
  const careers = await one(`SELECT COUNT(*) AS n FROM careers`);
  const groups = await one(`SELECT COUNT(*) AS n FROM career_groups`);
  const areas = await one(`SELECT COUNT(*) AS n FROM thematic_areas`);
  const classes = await one(`SELECT COUNT(*) AS n FROM classes`);
  const videos = await one(`SELECT COUNT(*) AS n FROM classes WHERE video_url IS NOT NULL AND video_url <> ''`);
  const apuntes = await one(`SELECT COUNT(*) AS n FROM class_apuntes`);
  const pdfs = await one(`SELECT COUNT(*) AS n FROM library_items`);
  const slidesPdf = await one(`SELECT COUNT(*) AS n FROM classes WHERE slides_pdf_url IS NOT NULL AND slides_pdf_url <> ''`);
  const examsClass = await one(`SELECT COUNT(*) AS n FROM class_exams`);
  const examsGlobal = await one(`SELECT COUNT(*) AS n FROM exams`);
  const banqueos = await one(`SELECT COUNT(*) AS n FROM banqueo_sessions`);
  const questionsClass = await one(`SELECT COUNT(*) AS n FROM class_questions`);
  const questionsGlobal = await one(`SELECT COUNT(*) AS n FROM exam_questions`);
  const questionsSim = await one(`SELECT COUNT(*) AS n FROM simulacro_questions`);
  const results = await one(`SELECT COUNT(*) AS n FROM class_exam_results`);
  let dbOk = true; let dbTables = 0; let dbBytes = 0;
  try {
    const info = await q(`SELECT COUNT(*) AS n FROM information_schema.tables WHERE table_schema NOT IN ('pg_catalog','information_schema')`);
    dbTables = Number(info?.n ?? 0);
    try {
      const sz = await q(`SELECT pg_database_size(current_database()) AS b`);
      dbBytes = Number(sz?.b ?? 0);
    } catch { /* el tamaño es informativo */ }
  } catch { dbOk = false; }
  return {
    dbOk, users, careers, groups, areas, classes,
    videos, pdfs: pdfs + slidesPdf, apuntes,
    exams: examsClass + examsGlobal,
    examsGlobal,
    h5p: await one(`SELECT COUNT(*) AS n FROM h5p_contents`),
    banqueoSessions: banqueos,
    questions: questionsClass + questionsGlobal + questionsSim,
    questionsSim, questionsClass, questionsGlobal,
    attempts: results, results, banqueos,
    system: { dbOk, dbTables, dbBytes },
  };
}

// ===== DOCENTES (TEACHERS) =====
export async function listTeachers() {
  const [rows] = await getPool().execute(
    `SELECT id, name, specialty, avatar_url, bio, status
     FROM teachers WHERE status = 'active' ORDER BY name ASC`
  );
  return (rows as any[]).map(r => ({
    id: Number(r.id), name: r.name, specialty: r.specialty || "",
    avatarUrl: r.avatar_url || "", bio: r.bio || "", status: r.status,
  }));
}

export async function adminListTeachers() {
  const [rows] = await getPool().execute(
    `SELECT id, name, specialty, avatar_url, bio, status FROM teachers ORDER BY name ASC`
  );
  return (rows as any[]).map(r => ({
    id: Number(r.id), name: r.name, specialty: r.specialty || "",
    avatarUrl: r.avatar_url || "", bio: r.bio || "", status: r.status,
  }));
}

export async function createTeacher(d: { name: string; specialty?: string; avatarUrl?: string; bio?: string; status?: string }) {
  const [rows]: any = await getPool().execute(
    `INSERT INTO teachers (name, specialty, avatar_url, bio, status) VALUES (?, ?, ?, ?, ?)`,
    [d.name.trim(), d.specialty || "", d.avatarUrl || "", d.bio || "", d.status || "active"]
  );
  return { id: String((rows as any).insertId) };
}

export async function updateTeacher(id: number, d: { name?: string; specialty?: string; avatarUrl?: string; bio?: string; status?: string }) {
  const sets: string[] = []; const vals: any[] = [];
  if (d.name !== undefined) { sets.push("name = ?"); vals.push(d.name.trim()); }
  if (d.specialty !== undefined) { sets.push("specialty = ?"); vals.push(d.specialty); }
  if (d.avatarUrl !== undefined) { sets.push("avatar_url = ?"); vals.push(d.avatarUrl); }
  if (d.bio !== undefined) { sets.push("bio = ?"); vals.push(d.bio); }
  if (d.status !== undefined) { sets.push("status = ?"); vals.push(d.status); }
  if (!sets.length) return;
  vals.push(id);
  await getPool().execute(`UPDATE teachers SET ${sets.join(", ")} WHERE id = ?`, vals);
}

export async function deleteTeacher(id: number) {
  await getPool().execute("DELETE FROM teachers WHERE id = ?", [id]);
}

// ===== CLASS ↔ CAREERS (visibilidad por carrera) =====
export async function setClassCareers(classId: string | number, careerIds: Array<string | number>) {
  await ensureClassCareerAccessTable();
  const cleanClassId = String(classId ?? "").trim();
  if (!cleanClassId) return;
  await getPool().execute(`DELETE FROM class_career_access WHERE class_id = ?`, [cleanClassId]);
  const uniqueCareers = [...new Set(careerIds.map(cid => String(cid ?? "").trim()).filter(Boolean))];
  for (const val of uniqueCareers) {
    await getPool().execute(
      `INSERT IGNORE INTO class_career_access (class_id, career_id) VALUES (?, ?)`, [cleanClassId, val]
    );
  }
}

export async function getClassCareers(classId: string | number): Promise<string[]> {
  await ensureClassCareerAccessTable();
  const cleanClassId = String(classId ?? "").trim();
  if (!cleanClassId) return [];
  const [rows] = await getPool().execute(
    `SELECT career_id FROM class_career_access WHERE class_id = ?`, [cleanClassId]
  );
  return (rows as any[]).map(r => String(r.career_id));
}

// ===== BANQUEO: SESIONES DE VIDEO =====
function normalizeLecturerKey(value?: string | null): string {
  return String(value || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\b(mg|dr|dra|lic|qf|q|f|cd|mc|ing|esp|obst|enf|msc|phd)\b/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

async function loadTeacherPhotoCandidates(): Promise<Array<{ norm: string; photo: string; specialty: string }>> {
  const candidates: Array<{ norm: string; photo: string; specialty: string }> = [];
  try {
    const [tRows] = await getPool().execute(
      `SELECT name, specialty, avatar_url FROM teachers WHERE avatar_url IS NOT NULL AND avatar_url <> ''`
    );
    for (const r of tRows as any[]) {
      const photo = String(r.avatar_url || "").trim();
      if (photo) {
        candidates.push({
          norm: normalizeLecturerKey(r.name),
          photo,
          specialty: String(r.specialty || "").trim(),
        });
      }
    }
  } catch { /* ignore */ }

  try {
    const [cRows] = await getPool().execute(
      `SELECT lecturer, role, lecturer_photo FROM classes WHERE lecturer_photo IS NOT NULL AND lecturer_photo <> ''`
    );
    for (const r of cRows as any[]) {
      const photo = String(r.lecturer_photo || "").trim();
      const norm = normalizeLecturerKey(r.lecturer);
      if (photo && norm && !candidates.some((c) => c.norm === norm)) {
        candidates.push({
          norm,
          photo,
          specialty: String(r.role || "").trim(),
        });
      }
    }
  } catch { /* ignore */ }

  return candidates;
}

function matchLecturerPhoto(
  lecturer: string | null | undefined,
  candidates: Array<{ norm: string; photo: string; specialty: string }>,
): string | undefined {
  if (!candidates.length) return undefined;
  const targetNorm = normalizeLecturerKey(lecturer);
  if (!targetNorm) {
    return candidates.length === 1 ? candidates[0].photo : undefined;
  }
  const exact = candidates.find((c) => c.norm === targetNorm);
  if (exact) return exact.photo;

  const targetTokens = targetNorm.split(" ").filter((w) => w.length >= 2);
  let best: { photo: string; score: number } | null = null;
  for (const c of candidates) {
    const cTokens = c.norm.split(" ").filter((w) => w.length >= 2);
    const shared = targetTokens.filter((w) => cTokens.includes(w)).length;
    if (shared > 0 && (!best || shared > best.score)) {
      best = { photo: c.photo, score: shared };
    }
  }
  if (best && (best.score >= 2 || (best.score >= 1 && candidates.length === 1))) {
    return best.photo;
  }
  if (candidates.length === 1) return candidates[0].photo;
  return undefined;
}

const attemptedDurationSessionIds = new Set<string>();
let durationSyncInFlight = false;

async function resolveRemoteVideoDurationMinutes(videoUrl?: string | null): Promise<number> {
  if (!videoUrl) return 0;
  const url = String(videoUrl).trim();
  const ua = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36";

  // 1. Google Drive
  const gdriveMatch =
    url.match(/(?:drive|docs)\.google\.com\/file\/d\/([a-zA-Z0-9_-]+)/i) ||
    url.match(/(?:drive|docs)\.google\.com\/(?:open|uc|thumbnail)\?(?:.*&)?id=([a-zA-Z0-9_-]+)/i);
  if (gdriveMatch?.[1]) {
    const fileId = gdriveMatch[1];
    try {
      const infoRes = await fetch(`https://drive.google.com/get_video_info?docid=${fileId}`, {
        headers: { "User-Agent": ua },
        signal: AbortSignal.timeout(4000),
      });
      if (infoRes.ok) {
        const text = await infoRes.text();
        const secMatch = text.match(/(?:^|&|")length_seconds(?:=|":"|":)(\d+)/i);
        if (secMatch?.[1]) {
          const secs = Number(secMatch[1]);
          if (secs > 0) return Math.max(1, Math.round(secs / 60));
        }
      }
    } catch { /* ignore */ }

    try {
      const viewRes = await fetch(`https://drive.google.com/file/d/${fileId}/view`, {
        headers: { "User-Agent": ua },
        signal: AbortSignal.timeout(4000),
      });
      if (viewRes.ok) {
        const html = await viewRes.text();
        const msMatch =
          html.match(/"durationMillis"\s*:\s*"?(\d+)"?/i) ||
          html.match(/"approxDurationMs"\s*:\s*"?(\d+)"?/i);
        if (msMatch?.[1]) {
          const ms = Number(msMatch[1]);
          if (ms > 0) return Math.max(1, Math.round(ms / 60000));
        }
        const secMatch =
          html.match(/"length_seconds"\s*:\s*"?(\d+)"?/i) ||
          html.match(/\["length_seconds"\s*,\s*"(\d+)"\]/i) ||
          html.match(/"durationSeconds"\s*:\s*"?(\d+)"?/i);
        if (secMatch?.[1]) {
          const secs = Number(secMatch[1]);
          if (secs > 0) return Math.max(1, Math.round(secs / 60));
        }
      }
    } catch { /* ignore */ }
  }

  // 2. YouTube
  const ytMatch = url.match(/(?:youtu\.be\/|youtube(?:-nocookie)?\.com\/(?:embed\/|shorts\/|live\/|v\/|watch\?(?:.*&)?v=))([\w-]{11})/i);
  if (ytMatch?.[1]) {
    try {
      const ytRes = await fetch(`https://www.youtube.com/watch?v=${ytMatch[1]}`, {
        headers: { "User-Agent": ua },
        signal: AbortSignal.timeout(4000),
      });
      if (ytRes.ok) {
        const html = await ytRes.text();
        const secMatch = html.match(/"lengthSeconds"\s*:\s*"(\d+)"/);
        if (secMatch?.[1]) {
          const secs = Number(secMatch[1]);
          if (secs > 0) return Math.max(1, Math.round(secs / 60));
        }
      }
    } catch { /* ignore */ }
  }

  return 0;
}

function triggerBackgroundBanqueoDurationSync(rows: any[]) {
  if (durationSyncInFlight) return;
  const missing = rows.filter(
    (r) => Number(r.duration_minutes || 0) <= 0 && r.video_url && !attemptedDurationSessionIds.has(String(r.id))
  );
  if (!missing.length) return;

  durationSyncInFlight = true;
  void (async () => {
    try {
      for (const r of missing.slice(0, 8)) {
        const sid = String(r.id);
        attemptedDurationSessionIds.add(sid);
        const mins = await resolveRemoteVideoDurationMinutes(r.video_url);
        if (mins > 0) {
          await getPool().execute(`UPDATE banqueo_sessions SET duration_minutes = ? WHERE id = ?`, [mins, r.id]);
        }
      }
    } catch {
      /* ignore */
    } finally {
      durationSyncInFlight = false;
    }
  })();
}

export async function listBanqueoSessions(userId?: string) {
  let careerId: string | null = null;
  let groupId: string | null = null;
  if (userId) {
    const user = await getUserDetail(userId);
    careerId = user?.careerId ?? null;
    const group = await getUserGroup(userId);
    groupId = group?.id ?? null;
  }
  const [rows] = await getPool().execute(
    `SELECT id, title, description, tag, video_url, poster_url, duration_minutes,
            lecturer, lecturer_role, topic_label, apuntes_json, base_legal_json, sort_order, status,
            audience_career_ids, audience_group_ids
     FROM banqueo_sessions
     WHERE status = 'active'
       AND (COALESCE(JSON_LENGTH(audience_career_ids), 0) = 0
            OR (? IS NOT NULL AND JSON_CONTAINS(audience_career_ids, JSON_QUOTE(?))))
       AND (COALESCE(JSON_LENGTH(audience_group_ids), 0) = 0
            OR (? IS NOT NULL AND JSON_CONTAINS(audience_group_ids, JSON_QUOTE(?))))
     ORDER BY sort_order ASC, id ASC`,
    [careerId, careerId, groupId, groupId]
  );
  const allRows = rows as any[];
  triggerBackgroundBanqueoDurationSync(allRows);
  const [trial, photoCandidates] = await Promise.all([
    userId ? getFreeTrialPolicy(userId) : Promise.resolve(null),
    loadTeacherPhotoCandidates(),
  ]);
  return allRows.map(r => {
    const allowed = !trial || (trial.effectiveStatus === "active" && String(trial.assignedBanqueoSessionId || "") === String(r.id));
    const lecturerPhoto = matchLecturerPhoto(r.lecturer, photoCandidates);
    return {
      id: String(r.id),
      title: r.title,
      description: r.description,
      tag: r.tag || "",
      videoUrl: allowed ? (r.video_url || "") : "",
      poster: r.poster_url || "",
      durationMinutes: Number(r.duration_minutes || 0),
      lecturer: r.lecturer || "",
      lecturerPhoto,
      role: r.lecturer_role || "",
      topicLabel: r.topic_label || "",
      apuntes: allowed ? safeJson(r.apuntes_json, []) : [],
      baseLegal: allowed ? safeJson(r.base_legal_json, []) : [],
      audienceCareerIds: r.audience_career_ids || [],
      audienceGroupIds: r.audience_group_ids || [],
      trialLocked: Boolean(trial && !allowed),
      trialAllowed: Boolean(trial && allowed),
    };
  });
}

export async function adminListBanqueoSessions() {
  const [rows] = await getPool().execute(
    `SELECT id, title, description, tag, video_url, poster_url, duration_minutes,
            lecturer, lecturer_role, topic_label, apuntes_json, base_legal_json, sort_order, status,
            audience_career_ids, audience_group_ids
     FROM banqueo_sessions ORDER BY sort_order ASC, id ASC`
  );
  const allRows = rows as any[];
  triggerBackgroundBanqueoDurationSync(allRows);
  const photoCandidates = await loadTeacherPhotoCandidates();
  return allRows.map(r => ({
    id: Number(r.id),
    title: r.title,
    description: r.description,
    tag: r.tag || "",
    videoUrl: r.video_url || "",
    poster: r.poster_url || "",
    durationMinutes: Number(r.duration_minutes || 0),
    lecturer: r.lecturer || "",
    lecturerPhoto: matchLecturerPhoto(r.lecturer, photoCandidates),
    role: r.lecturer_role || "",
    topicLabel: r.topic_label || "",
    apuntes: safeJson(r.apuntes_json, []),
    baseLegal: safeJson(r.base_legal_json, []),
    sortOrder: Number(r.sort_order || 0),
    status: r.status || "active",
    audienceCareerIds: Array.isArray(r.audience_career_ids) ? r.audience_career_ids.map(String) : [],
    audienceGroupIds: Array.isArray(r.audience_group_ids) ? r.audience_group_ids.map(String) : [],
  }));
}

function safeJson(v: any, fallback: any) {
  if (!v) return fallback;
  try { return JSON.parse(v); } catch { return fallback; }
}

export async function createBanqueoSession(d: {
  title: string; description?: string; tag?: string; videoUrl?: string;
  posterUrl?: string; durationMinutes?: number; lecturer?: string; lecturerRole?: string;
  topicLabel?: string; apuntes?: string[]; baseLegal?: any[]; sortOrder?: number; status?: string;
  audienceCareerIds?: string[]; audienceGroupIds?: string[];
}) {
  let resolvedDuration = Number(d.durationMinutes || 0);
  if (resolvedDuration <= 0 && d.videoUrl) {
    resolvedDuration = await resolveRemoteVideoDurationMinutes(d.videoUrl);
  }
  const [result] = await getPool().execute(
    `INSERT INTO banqueo_sessions
       (title, description, tag, video_url, poster_url, duration_minutes,
        lecturer, lecturer_role, topic_label, apuntes_json, base_legal_json, sort_order, status, audience_career_ids, audience_group_ids)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      d.title, d.description || "", d.tag || "", d.videoUrl || "", d.posterUrl || "",
      resolvedDuration, d.lecturer || "", d.lecturerRole || "", d.topicLabel || "",
      JSON.stringify(d.apuntes || []), JSON.stringify(d.baseLegal || []),
      d.sortOrder || 0, d.status || "active",
      mysqlJsonArray(d.audienceCareerIds), mysqlJsonArray(d.audienceGroupIds),
    ]
  );
  return { id: (result as any).insertId };
}

export async function updateBanqueoSession(id: number, d: {
  title?: string; description?: string; tag?: string; videoUrl?: string;
  posterUrl?: string; durationMinutes?: number; lecturer?: string; lecturerRole?: string;
  topicLabel?: string; apuntes?: string[]; baseLegal?: any[]; sortOrder?: number; status?: string;
  audienceCareerIds?: string[]; audienceGroupIds?: string[];
}) {
  if (d.videoUrl && (!d.durationMinutes || Number(d.durationMinutes) <= 0)) {
    const autoMins = await resolveRemoteVideoDurationMinutes(d.videoUrl);
    if (autoMins > 0) d.durationMinutes = autoMins;
  }
  const map: Record<string, string> = {
    title: "title", description: "description", tag: "tag", videoUrl: "video_url",
    posterUrl: "poster_url", durationMinutes: "duration_minutes", lecturer: "lecturer",
    lecturerRole: "lecturer_role", topicLabel: "topic_label", sortOrder: "sort_order", status: "status",
  };
  const sets: string[] = [];
  const vals: any[] = [];
  for (const [k, col] of Object.entries(map)) {
    if ((d as any)[k] !== undefined) { sets.push(`${col} = ?`); vals.push((d as any)[k]); }
  }
  if (d.apuntes !== undefined) { sets.push("apuntes_json = ?"); vals.push(JSON.stringify(d.apuntes)); }
  if (d.baseLegal !== undefined) { sets.push("base_legal_json = ?"); vals.push(JSON.stringify(d.baseLegal)); }
  if (d.audienceCareerIds !== undefined) { sets.push("audience_career_ids = ?"); vals.push(mysqlJsonArray(d.audienceCareerIds)); }
  if (d.audienceGroupIds !== undefined) { sets.push("audience_group_ids = ?"); vals.push(mysqlJsonArray(d.audienceGroupIds)); }
  if (!sets.length) return;
  vals.push(id);
  await getPool().execute(`UPDATE banqueo_sessions SET ${sets.join(", ")} WHERE id = ?`, vals);
}

export async function deleteBanqueoSession(id: number) {
  await getPool().execute("DELETE FROM banqueo_sessions WHERE id = ?", [id]);
}

export async function getAllResults(): Promise<Array<{ userId: string; userName: string; email: string; title: string; percentage: number; score: number; passed: boolean; completedAt: string }>> {
  const [rows] = await getPool().execute(
    `SELECT u.id, u.full_name, u.email FROM users u ORDER BY u.id`);
  const out: any[] = [];
  for (const u of rows as any[]) {
    try {
      const p = await getStudentProgress(u.id);
      for (const r of p?.examResults || []) {
        out.push({
          userId: u.id, userName: u.full_name, email: u.email,
          title: r.title, percentage: r.percentage ?? 0, score: r.score ?? 0,
          passed: Boolean(r.passed), completedAt: r.completedAt,
        });
      }
    } catch { /* usuario sin progreso */ }
  }
  return out;
}

// ============================================================
// CASOS CLÍNICOS: Temas, Preguntas, Intentos, Anti-repetición
// ============================================================

export async function listClinicalTopicsAdmin(careerId?: string, thematicArea?: string) {
  let sql = `SELECT ct.*, COALESCE(c.name, 'Todas las carreras') as career_name FROM clinical_topics ct
    LEFT JOIN careers c ON c.id = ct.career_id WHERE 1=1`;
  const params: any[] = [];
  if (careerId) { sql += ` AND ct.career_id = ?`; params.push(careerId); }
  if (thematicArea) { sql += ` AND ct.thematic_area = ?`; params.push(thematicArea); }
  sql += ` ORDER BY c.name ASC, ct.thematic_area ASC, COALESCE(ct.sort_order, 0) ASC, ct.name ASC`;
  const [rows] = await getPool().execute(sql, params);
  return (rows as any[]).map(r => ({
    id: r.id, careerId: r.career_id, careerName: r.career_name,
    thematicArea: r.thematic_area, name: r.name, description: r.description || "",
    sortOrder: r.sort_order || 0, audienceGroupIds: r.audience_group_ids || [], status: r.status || "active",
  }));
}

export async function createClinicalTopic(p: any) {
  const newRowId = crypto.randomUUID();
  await getPool().execute(
    `INSERT INTO clinical_topics (id, career_id, thematic_area, name, description, sort_order, status, audience_group_ids)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    [newRowId, p.careerId || null, p.thematicArea, p.name, p.description || "", p.sortOrder || 0, p.status || "active", mysqlJsonArray(p.groupIds)]);
  return { id: newRowId };
}

export async function updateClinicalTopic(id: string, p: any) {
  const sets: string[] = [];
  const vals: any[] = [];
  if (p.careerId !== undefined) { sets.push("career_id = ?"); vals.push(p.careerId || null); }
  if (p.name !== undefined) { sets.push("name = ?"); vals.push(p.name); }
  if (p.description !== undefined) { sets.push("description = ?"); vals.push(p.description); }
  if (p.thematicArea !== undefined) { sets.push("thematic_area = ?"); vals.push(p.thematicArea); }
  if (p.status !== undefined) { sets.push("status = ?"); vals.push(p.status); }
  if (p.sortOrder !== undefined) { sets.push("sort_order = ?"); vals.push(p.sortOrder); }
  if (p.audienceGroupIds !== undefined) { sets.push("audience_group_ids = ?"); vals.push(mysqlJsonArray(p.audienceGroupIds)); }
  if (sets.length === 0) return;
  vals.push(id);
  await getPool().execute(`UPDATE clinical_topics SET ${sets.join(", ")} WHERE id = ?`, vals);
}

export async function deleteClinicalTopic(id: string) {
  await getPool().execute(`DELETE FROM clinical_topics WHERE id = ?`, [id]);
}

export async function listClinicalQuestionsAdmin(topicId: string) {
  const [rows] = await getPool().execute(
    `SELECT * FROM clinical_questions WHERE topic_id = ? ORDER BY created_at ASC`, [topicId]);
  return (rows as any[]).map(r => ({
    id: r.id, topicId: r.topic_id, questionText: r.question_text,
    options: typeof r.options === "string" ? JSON.parse(r.options) : r.options,
    correctAnswer: r.correct_answer, explanation: r.explanation || "",
    legalBasis: r.legal_basis || "", difficulty: r.difficulty || "Intermedio",
    status: r.status || "active",
  }));
}

export async function saveClinicalQuestions(topicId: string, questions: any[]) {
  let inserted = 0;
  for (const q of questions) {
    if (!q.questionText || !q.correctAnswer) continue;
    await getPool().execute(
      `INSERT INTO clinical_questions (topic_id, question_text, options, correct_answer, explanation, legal_basis, difficulty, status)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [topicId, q.questionText, JSON.stringify(q.options || []), q.correctAnswer,
       q.explanation || "", q.legalBasis || "", q.difficulty || "Intermedio", "active"]);
    inserted++;
  }
  return inserted;
}

export async function deleteClinicalQuestion(id: string) {
  await getPool().execute(`DELETE FROM clinical_questions WHERE id = ?`, [id]);
}

// ============================================================
// ALUMNO: Áreas, Temas, Iniciar intento, Responder, Finalizar
// ============================================================

export async function getClinicalTopicsForStudent(studentId: string) {
  const user = await getUserDetail(studentId);
  if (!user?.careerId) return [];
  const group = await getUserGroup(studentId);
  const groupId = group?.id ?? null;
  const [rows] = await getPool().execute(
    `SELECT ct.*, COALESCE(c.name, 'Todas las carreras') as career_name,
      (SELECT COUNT(*) FROM clinical_questions cq WHERE cq.topic_id = ct.id AND cq.status = 'active') as question_count
     FROM clinical_topics ct
     LEFT JOIN careers c ON c.id = ct.career_id
     WHERE (ct.career_id = ? OR ct.career_id IS NULL) AND ct.status = 'active'
       AND (COALESCE(JSON_LENGTH(ct.audience_group_ids), 0) = 0
            OR (? IS NOT NULL AND JSON_CONTAINS(ct.audience_group_ids, JSON_QUOTE(?))))
     ORDER BY ct.thematic_area ASC, ct.sort_order ASC, ct.name ASC`,
    [user.careerId, groupId, groupId]);
  const trial = await getFreeTrialPolicy(studentId);
  const allowedClinicalTopic = trial?.effectiveStatus === "active" ? trial.assignedClinicalTopicId : null;
  return (rows as any[]).map(r => ({
    id: r.id, careerId: r.career_id, careerName: r.career_name,
    thematicArea: r.thematic_area, name: r.name, description: r.description || "",
    questionCount: Number(r.question_count) || 0,
    trialLocked: Boolean(trial && String(allowedClinicalTopic || "") !== String(r.id)),
  }));
}

export async function startClinicalAttempt(studentId: string, topicId: string) {
  const user = await getUserDetail(studentId);
  if (!user?.careerId) return { error: "Usuario sin carrera." };
  const group = await getUserGroup(studentId);
  const groupId = group?.id ?? null;

  const [topicRows] = await getPool().execute(
    `SELECT * FROM clinical_topics WHERE id = ? AND status = 'active'`, [topicId]);
  const topic = (topicRows as any[])[0];
  if (!topic) return { error: "Tema no encontrado." };
  if (topic.career_id !== null && topic.career_id !== user.careerId) return { error: "No tienes acceso a este tema." };
  if (Array.isArray(topic.audience_group_ids) && topic.audience_group_ids.length > 0 && !topic.audience_group_ids.includes(groupId)) {
    return { error: "No tienes acceso a este tema." };
  }

  const [seenRows] = await getPool().execute(
    `SELECT question_id FROM student_clinical_history WHERE student_id = ? AND topic_id = ?`,
    [studentId, topicId]);
  const seenIds = (seenRows as any[]).map(r => r.question_id);

  let sql = `SELECT id, question_text, options, correct_answer, explanation, legal_basis, difficulty
    FROM clinical_questions WHERE topic_id = ? AND status = 'active'`;
  const params: any[] = [topicId];

  const [totalRows] = await getPool().execute(
    `SELECT COUNT(*) as total FROM clinical_questions WHERE topic_id = ? AND status = 'active'`, [topicId]);
  const totalAvailable = Number((totalRows as any[])[0]?.total) || 0;

  if (seenIds.length > 0 && seenIds.length < totalAvailable) {
    const ph = seenIds.map(() => "?").join(",");
    sql += ` AND id NOT IN (${ph})`;
    params.push(...seenIds);
  }

  sql += ` ORDER BY RAND() LIMIT 10`;
  const [questionRows] = await getPool().execute(sql, params);
  const questions = (questionRows as any[]).map(q => ({
    id: q.id, questionText: q.question_text,
    options: typeof q.options === "string" ? JSON.parse(q.options) : q.options,
    correctAnswer: q.correct_answer, explanation: q.explanation || "",
    legalBasis: q.legal_basis || "", difficulty: q.difficulty || "Intermedio",
  }));

  if (questions.length === 0) return { error: "No hay preguntas disponibles para este tema." };

  const newRowId = crypto.randomUUID();
  await getPool().execute(
    `INSERT INTO clinical_attempts (id, student_id, topic_id, total_questions, status)
     VALUES (?, ?, ?, ?, 'in_progress')`,
    [newRowId, studentId, topicId, questions.length]);
  const attemptId = newRowId;

  return {
    attemptId,
    topicName: topic.name,
    thematicArea: topic.thematic_area,
    totalQuestions: questions.length,
    questions,
    startedAt: new Date().toISOString(),
  };
}

export async function answerClinicalQuestion(
  studentId: string, attemptId: string, questionId: string,
  selectedAnswer: string | null, timeSpentSeconds: number
) {
  const [attemptRows] = await getPool().execute(
    `SELECT * FROM clinical_attempts WHERE id = ? AND student_id = ? AND status = 'in_progress'`,
    [attemptId, studentId]);
  const attempt = (attemptRows as any[])[0];
  if (!attempt) return { error: "Intento no encontrado o finalizado." };

  const [qRows] = await getPool().execute(
    `SELECT * FROM clinical_questions WHERE id = ?`, [questionId]);
  const question = (qRows as any[])[0];
  if (!question) return { error: "Pregunta no encontrada." };

  const isCorrect = selectedAnswer !== null && selectedAnswer === question.correct_answer;
  const timedOut = selectedAnswer === null || timeSpentSeconds >= 80;

  await getPool().execute(
    `INSERT INTO clinical_attempt_answers (attempt_id, question_id, selected_answer, is_correct, time_spent_seconds, timed_out)
     VALUES (?, ?, ?, ?, ?, ?)`,
    [attemptId, questionId, selectedAnswer, isCorrect, timeSpentSeconds, timedOut]);

  await getPool().execute(
    `UPDATE clinical_attempts SET
      answered_questions = answered_questions + 1,
      correct_answers = correct_answers + ?,
      incorrect_answers = incorrect_answers + ?,
      timed_out_count = timed_out_count + ?
     WHERE id = ?`,
    [isCorrect ? 1 : 0, (!isCorrect) ? 1 : 0, timedOut ? 1 : 0, attemptId]);

  await getPool().execute(
    `INSERT INTO student_clinical_history (student_id, question_id, topic_id, times_shown, last_shown_at)
     VALUES (?, ?, ?, 1, NOW())
     ON DUPLICATE KEY UPDATE times_shown = student_clinical_history.times_shown + 1, last_shown_at = NOW()`,
    [studentId, questionId, attempt.topic_id]);

  return {
    correctAnswer: question.correct_answer,
    explanation: question.explanation || "",
    legalBasis: question.legal_basis || "",
    isCorrect,
    timedOut,
  };
}

export async function finishClinicalAttempt(studentId: string, attemptId: string) {
  const [attemptRows] = await getPool().execute(
    `SELECT * FROM clinical_attempts WHERE id = ? AND student_id = ?`,
    [attemptId, studentId]);
  const attempt = (attemptRows as any[])[0];
  if (!attempt) return { error: "Intento no encontrado." };

  const score = attempt.total_questions > 0
    ? Math.round((attempt.correct_answers / attempt.total_questions) * 100)
    : 0;
  const durationSeconds = Math.round((Date.now() - new Date(attempt.started_at).getTime()) / 1000);

  await getPool().execute(
    `UPDATE clinical_attempts SET status = 'completed', score = ?, finished_at = NOW(),
     duration_seconds = ? WHERE id = ?`,
    [score, durationSeconds, attemptId]);

  return {
    attemptId,
    totalQuestions: attempt.total_questions,
    correctAnswers: Number(attempt.correct_answers) || 0,
    incorrectAnswers: Number(attempt.incorrect_answers) || 0,
    timedOutCount: Number(attempt.timed_out_count) || 0,
    score,
    durationSeconds,
  };
}

export async function getStudentClinicalHistory(studentId: string) {
  const [rows] = await getPool().execute(
    `SELECT ca.*, ct.name as topic_name, ct.thematic_area, c.name as career_name,
      (SELECT COUNT(*) FROM clinical_attempt_answers caa WHERE caa.attempt_id = ca.id AND caa.is_correct = true) as correct
     FROM clinical_attempts ca
     JOIN clinical_topics ct ON ct.id = ca.topic_id
     JOIN careers c ON c.id = ct.career_id
     WHERE ca.student_id = ?
     ORDER BY ca.started_at DESC`,
    [studentId]);
  return (rows as any[]).map(r => ({
    id: r.id, topicName: r.topic_name, thematicArea: r.thematic_area,
    careerName: r.career_name, status: r.status,
    totalQuestions: r.total_questions, correctAnswers: Number(r.correct) || r.correct_answers,
    incorrectAnswers: r.incorrect_answers, score: r.score,
    startedAt: r.started_at, finishedAt: r.finished_at,
    durationSeconds: r.duration_seconds,
  }));
}

export async function getStudentClinicalStats(studentId: string, topicId: string) {
  const [attemptRows] = await getPool().execute(
    `SELECT COUNT(*) as attempts,
      COALESCE(MAX(score), 0) as best_score,
      COALESCE(SUM(correct_answers), 0) as total_correct,
      COALESCE(SUM(answered_questions), 0) as total_answered
     FROM clinical_attempts WHERE student_id = ? AND topic_id = ? AND status = 'completed'`,
    [studentId, topicId]);
  const stats = (attemptRows as any[])[0];

  const [seenRows] = await getPool().execute(
    `SELECT COUNT(*) as seen FROM student_clinical_history WHERE student_id = ? AND topic_id = ?`,
    [studentId, topicId]);
  const seen = Number((seenRows as any[])[0]?.seen) || 0;

  const [totalRows] = await getPool().execute(
    `SELECT COUNT(*) as total FROM clinical_questions WHERE topic_id = ? AND status = 'active'`,
    [topicId]);
  const total = Number((totalRows as any[])[0]?.total) || 0;

  return {
    attempts: Number(stats?.attempts) || 0,
    bestScore: Number(stats?.best_score) || 0,
    totalCorrect: Number(stats?.total_correct) || 0,
    totalAnswered: Number(stats?.total_answered) || 0,
    questionsSeen: seen,
    totalQuestions: total,
    availableQuestions: Math.max(0, total - seen),
  };
}

// ============================================================
// IMÁGENES DEL ACCESO PÚBLICO
// Se almacenan en MySQL de Hostinger. El panel privado es el único que puede modificarlas.
// ============================================================
export async function isLoginVisualAssetStorageReady() {
  const [rows] = await getPool().execute(
    `SELECT table_name FROM information_schema.tables
     WHERE table_schema = DATABASE() AND table_name = 'login_visual_assets'`
  );
  return (rows as any[]).length === 1;
}

export async function listLoginVisualAssets() {
  const [rows] = await getPool().execute(
    `SELECT asset_key, content_type, byte_size, updated_at
     FROM login_visual_assets ORDER BY asset_key ASC`
  );
  return (rows as any[]).map((row) => ({
    key: String(row.asset_key),
    contentType: String(row.content_type),
    byteSize: Number(row.byte_size || 0),
    updatedAt: row.updated_at ? new Date(row.updated_at).toISOString() : "",
  }));
}

export async function getLoginVisualAsset(assetKey: string) {
  const [rows] = await getPool().execute(
    `SELECT asset_key, content_type, image_data, updated_at
     FROM login_visual_assets WHERE asset_key = ? LIMIT 1`,
    [assetKey]
  );
  const row = (rows as any[])[0];
  if (!row) return null;
  return {
    key: String(row.asset_key),
    contentType: String(row.content_type),
    data: Buffer.isBuffer(row.image_data) ? row.image_data : Buffer.from(row.image_data),
    updatedAt: row.updated_at ? new Date(row.updated_at).toISOString() : "",
  };
}

export async function saveLoginVisualAsset(assetKey: string, contentType: string, data: Buffer) {
  await getPool().execute(
    `INSERT INTO login_visual_assets (asset_key, content_type, image_data, byte_size, updated_at)
     VALUES (?, ?, ?, ?, NOW())
     ON DUPLICATE KEY UPDATE
       content_type = VALUES(content_type),
       image_data = VALUES(image_data),
       byte_size = VALUES(byte_size),
       updated_at = NOW()`,
    [assetKey, contentType, data, data.length]
  );
}

export async function deleteLoginVisualAsset(assetKey: string) {
  await getPool().execute(`DELETE FROM login_visual_assets WHERE asset_key = ?`, [assetKey]);
}

// Respaldo manual para el administrador. Se excluyen intencionalmente hashes
// de contraseña, sales, tokens de sesión y códigos de activación.
export async function buildAdminBackup() {
  const unavailable: string[] = [];
  // Las instalaciones antiguas pueden no haber recibido todavía alguna
  // migración de contenido. Un respaldo no debe fallar por un módulo opcional:
  // registramos cuál faltó y conservamos el resto de la información.
  const read = async (name: string, sql: string) => {
    try {
      const [rows] = await getPool().execute(sql);
      return rows as any[];
    } catch (error) {
      console.warn(`[backup] No se pudo exportar ${name}.`, error instanceof Error ? error.message : error);
      unavailable.push(name);
      return [] as any[];
    }
  };

  const [users, careers, groups, groupCareers, teachers, classes, classCareers, classGroups, library, banqueo, flashcardTopics, flashcardDecks, flashcards, clinicalTopics, clinicalQuestions, exams, simulacroQuestions, loginImageMeta] = await Promise.all([
    read("usuarios", `SELECT id, full_name, email, phone, career_id, role, status, created_at FROM users ORDER BY id`),
    read("carreras", `SELECT id, slug, name, short_name, icon, color, gradient, description, created_at FROM careers ORDER BY id`),
    read("grupos", `SELECT id, career_id, name, description, status, start_date, end_date, image_url, created_at, updated_at FROM career_groups ORDER BY id`),
    read("relación grupo-carrera", `SELECT group_id, career_id FROM career_group_careers ORDER BY group_id, career_id`),
    read("docentes", `SELECT * FROM teachers ORDER BY id`),
    read("clases", `SELECT * FROM classes ORDER BY id`),
    read("visibilidad por carrera", `SELECT * FROM class_career_access ORDER BY class_id, career_id`),
    read("visibilidad por grupo", `SELECT * FROM class_group_access ORDER BY class_id, group_id`),
    read("biblioteca", `SELECT * FROM library_items ORDER BY id`),
    read("banqueo", `SELECT * FROM banqueo_sessions ORDER BY id`),
    read("temas de flashcards", `SELECT * FROM flashcard_topics ORDER BY id`),
    read("mazos de flashcards", `SELECT * FROM flashcard_decks ORDER BY id`),
    read("flashcards", `SELECT * FROM flashcards ORDER BY id`),
    read("temas clínicos", `SELECT * FROM clinical_topics ORDER BY id`),
    read("preguntas clínicas", `SELECT * FROM clinical_questions ORDER BY id`),
    read("exámenes", `SELECT * FROM exams ORDER BY id`),
    read("preguntas de simulacro", `SELECT * FROM simulacro_questions ORDER BY id`),
    read("metadatos de imágenes de acceso", `SELECT asset_key, content_type, byte_size, updated_at FROM login_visual_assets ORDER BY asset_key`),
  ]);

  return {
    format: "encaps-master-backup",
    version: 1,
    createdAt: new Date().toISOString(),
    warning: "No contiene contraseñas, tokens, códigos de activación ni el binario de las imágenes. Las imágenes se respaldan como metadatos para no descargar archivos pesados.",
    unavailable,
    data: {
      users, careers, groups, groupCareers, teachers, classes, classCareers, classGroups,
      library, banqueo, flashcardTopics, flashcardDecks, flashcards,
      clinicalTopics, clinicalQuestions, exams, simulacroQuestions, loginImageMeta,
    },
  };
}

// ============================================================
// ESQUEMA V2 (dic-2026): Mis clases, exámenes por carrera, demo 48 h,
// cohortes, apertura de simulacros y datos de pago.
// Migración AUTOMÁTICA y SEGURA: solo AÑADE columnas/tablas que falten;
// nunca borra ni modifica datos existentes. Se ejecuta una vez por proceso.
// ============================================================
let schemaV2Promise: Promise<void> | null = null;

async function columnExists(table: string, column: string): Promise<boolean> {
  const [rows] = await getPool().execute(
    `SELECT 1 FROM INFORMATION_SCHEMA.COLUMNS
      WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ? AND COLUMN_NAME = ? LIMIT 1`,
    [table, column]
  );
  return (rows as any[]).length > 0;
}

async function tableExists(table: string): Promise<boolean> {
  const [rows] = await getPool().execute(
    `SELECT 1 FROM INFORMATION_SCHEMA.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ? LIMIT 1`,
    [table]
  );
  return (rows as any[]).length > 0;
}

async function addColumnIfMissing(table: string, column: string, definition: string) {
  if (!(await tableExists(table))) return;
  if (await columnExists(table, column)) return;
  await getPool().execute(`ALTER TABLE \`${table}\` ADD COLUMN \`${column}\` ${definition}`);
}

export async function ensureSchemaV2(): Promise<void> {
  if (!schemaV2Promise) {
    schemaV2Promise = (async () => {
      try {
        await addColumnIfMissing("classes", "section", "VARCHAR(20) NOT NULL DEFAULT 'videoteca'");
        await addColumnIfMissing("class_exams", "audience_career_id", "VARCHAR(64) NULL");
        await addColumnIfMissing("class_exams", "exam_order", "INT NOT NULL DEFAULT 0");
        await addColumnIfMissing("users", "access_type", "VARCHAR(10) NOT NULL DEFAULT 'full'");
        await addColumnIfMissing("users", "demo_started_at", "DATETIME NULL");
        await addColumnIfMissing("users", "demo_expires_at", "DATETIME NULL");
        await addColumnIfMissing("users", "demo_requested_at", "DATETIME NULL");
        await addColumnIfMissing("exams", "opens_at", "DATETIME NULL");
        await addColumnIfMissing("exams", "closes_at", "DATETIME NULL");
        await getPool().execute(
          `CREATE TABLE IF NOT EXISTS cohorts (
             id VARCHAR(36) PRIMARY KEY,
             name VARCHAR(150) NOT NULL,
             description VARCHAR(500) NOT NULL DEFAULT '',
             status VARCHAR(20) NOT NULL DEFAULT 'active',
             start_date DATE NULL,
             end_date DATE NULL,
             created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
           )`
        );
        await getPool().execute(
          `CREATE TABLE IF NOT EXISTS cohort_groups (
             cohort_id VARCHAR(36) NOT NULL,
             group_id VARCHAR(64) NOT NULL,
             PRIMARY KEY (cohort_id, group_id),
             INDEX idx_cohort_groups_group (group_id)
           )`
        );
        await getPool().execute(
          `CREATE TABLE IF NOT EXISTS app_settings (
             setting_key VARCHAR(80) PRIMARY KEY,
             setting_value MEDIUMTEXT NULL,
             updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
           )`
        );
        // Migración única: quienes tenían una "prueba gratuita" del sistema anterior
        // pasan a ser DEMO con su misma fecha de término (así no ganan acceso completo).
        const [flag] = await getPool().execute(`SELECT setting_value FROM app_settings WHERE setting_key = 'migrated_free_trials_v2' LIMIT 1`);
        if (!(flag as any[]).length && (await tableExists("free_trial_accounts"))) {
          await getPool().execute(
            `UPDATE users u JOIN free_trial_accounts t ON t.user_id = u.id
                SET u.access_type = 'demo',
                    u.demo_started_at = COALESCE(t.activated_at, t.requested_at, NOW()),
                    u.demo_expires_at = CASE WHEN t.status = 'active' THEN COALESCE(t.expires_at, NOW())
                                             ELSE COALESCE(t.finished_at, t.disabled_at, t.expires_at, NOW()) END
              WHERE t.status IN ('active', 'finished', 'disabled') AND u.role <> 'admin' AND u.access_type = 'full'`
          );
          await getPool().execute(
            `INSERT INTO app_settings (setting_key, setting_value) VALUES ('migrated_free_trials_v2', NOW())
             ON DUPLICATE KEY UPDATE setting_value = setting_value`
          );
        }
      } catch (err) {
        schemaV2Promise = null; // reintenta en la próxima petición
        console.error("[ensureSchemaV2]", err);
        throw err;
      }
    })();
  }
  return schemaV2Promise;
}

// ---------- Ajustes (datos de pago del panel de demo vencida) ----------
export const PAYMENT_SETTING_KEYS = [
  "payment_title", "payment_message", "payment_amount", "payment_yape_qr", "payment_yape_number",
  "payment_yape_holder", "payment_bank_name", "payment_cci", "payment_account", "payment_holder",
  "payment_ruc", "payment_whatsapp", "payment_whatsapp_message",
] as const;

// Datos de pago por defecto de CAYCES (el administrador puede cambiarlos en
// Administración → 💳 Demo y pagos; lo guardado allí tiene prioridad).
export const PAYMENT_DEFAULTS: Record<string, string> = {
  payment_amount: "S/ 250 · Pago único · Preparación hasta abril de 2027",
  payment_yape_qr: "/brand/yape-qr.jpg",
  payment_yape_number: "933 156 733",
  payment_yape_holder: "Anthony Bruno Rodriguez Sanchez",
  payment_bank_name: "Interbank · Cuenta corriente",
  payment_account: "6203007166900",
  payment_cci: "00362000300716690023",
  payment_whatsapp: "933156733",
};

export async function getPaymentSettings(): Promise<Record<string, string>> {
  const saved = await getAppSettings(PAYMENT_SETTING_KEYS);
  const out: Record<string, string> = { ...PAYMENT_DEFAULTS };
  for (const [k, v] of Object.entries(saved)) if (String(v ?? "").trim()) out[k] = v;
  return out;
}

export async function getAppSettings(keys: readonly string[]): Promise<Record<string, string>> {
  await ensureSchemaV2();
  if (!keys.length) return {};
  const [rows] = await getPool().execute(
    `SELECT setting_key, setting_value FROM app_settings WHERE setting_key IN (${keys.map(() => "?").join(",")})`,
    [...keys]
  );
  const out: Record<string, string> = {};
  for (const r of rows as any[]) out[r.setting_key] = r.setting_value ?? "";
  return out;
}

export async function saveAppSettings(values: Record<string, unknown>, allowed: readonly string[]) {
  await ensureSchemaV2();
  for (const key of allowed) {
    if (!(key in values)) continue;
    const v = String(values[key] ?? "");
    await getPool().execute(
      `INSERT INTO app_settings (setting_key, setting_value) VALUES (?, ?)
       ON DUPLICATE KEY UPDATE setting_value = VALUES(setting_value)`,
      [key, v.slice(0, key === "payment_yape_qr" ? 3_000_000 : 2000)]
    );
  }
}

// ---------- Demo 48 h ----------
export const DEMO_HOURS = 48;

export type AccessInfo = {
  accessType: "full" | "demo";
  demoExpiresAt: string | null;
  demoExpired: boolean;
};

/** SQL que calcula los segundos restantes de la demo EN la base de datos (evita
 *  errores por zonas horarias distintas entre MySQL y Node). */
export const DEMO_SECONDS_SQL = "TIMESTAMPDIFF(SECOND, NOW(), u.demo_expires_at) AS demo_seconds_left";

export function accessInfoFromUserRow(u: any): AccessInfo {
  const accessType = u?.access_type === "demo" ? "demo" : "full";
  const secs = u?.demo_seconds_left === null || u?.demo_seconds_left === undefined ? null : Number(u.demo_seconds_left);
  const expMs = secs !== null && Number.isFinite(secs) ? Date.now() + secs * 1000 : null;
  return {
    accessType,
    demoExpiresAt: expMs ? new Date(expMs).toISOString() : null,
    demoExpired: accessType === "demo" && (secs === null || !Number.isFinite(secs) || secs <= 0),
  };
}

/** Aprueba un registro pendiente como INSCRITO (acceso completo) o DEMO (48 h). */
export async function approveUser(userId: string, mode: "inscrito" | "demo", groupId?: string | null) {
  await ensureSchemaV2();
  if (mode === "demo") {
    await getPool().execute(
      `UPDATE users SET status = 'active', access_type = 'demo',
              demo_started_at = NOW(), demo_expires_at = DATE_ADD(NOW(), INTERVAL ${DEMO_HOURS} HOUR)
        WHERE id = ?`, [userId]);
  } else {
    await getPool().execute(
      `UPDATE users SET status = 'active', access_type = 'full', demo_expires_at = NULL WHERE id = ?`, [userId]);
  }
  let assignedGroup: string | null = null;
  const target = groupId ? String(groupId) : await suggestGroupForUser(userId);
  if (target) {
    await assignUserToGroup(userId, target as any);
    assignedGroup = target;
  }
  return { assignedGroup };
}

/** Cambia el tipo de acceso de un alumno ya activo (convertir demo→inscrito o reiniciar demo). */
export async function setUserAccess(userId: string, mode: "full" | "demo", extendHours?: number) {
  await ensureSchemaV2();
  if (mode === "full") {
    await getPool().execute(`UPDATE users SET access_type = 'full', demo_expires_at = NULL WHERE id = ?`, [userId]);
    return;
  }
  const hours = Math.min(Math.max(Number(extendHours) || DEMO_HOURS, 1), 24 * 30);
  await getPool().execute(
    `UPDATE users SET access_type = 'demo', demo_started_at = COALESCE(demo_started_at, NOW()),
            demo_expires_at = DATE_ADD(NOW(), INTERVAL ${hours} HOUR)
      WHERE id = ?`, [userId]);
}

/** Grupo activo más reciente que incluye la carrera del alumno (si no tiene ya uno). */
export async function suggestGroupForUser(userId: string): Promise<string | null> {
  const current = await getUserGroup(userId).catch(() => null);
  if (current?.id) return null; // ya tiene grupo: no se toca
  const [uR] = await getPool().execute(`SELECT career_id FROM users WHERE id = ? LIMIT 1`, [userId]);
  const careerId = (uR as any[])[0]?.career_id;
  if (!careerId) return null;
  const groups = (await listGroups(String(careerId)).catch(() => [])) as any[];
  const active = groups.filter((g) => !g.status || g.status === "active");
  active.sort((a, b) => String(b.startDate || "").localeCompare(String(a.startDate || "")));
  return active[0]?.id ? String(active[0].id) : null;
}

export async function markDemoRequested(email: string) {
  await ensureSchemaV2();
  await getPool().execute(
    `UPDATE users SET demo_requested_at = COALESCE(demo_requested_at, NOW()) WHERE LOWER(email) = LOWER(?)`, [email]);
}

// ---------- Cohortes ----------
export async function listCohorts() {
  await ensureSchemaV2();
  const [rows] = await getPool().execute(`SELECT * FROM cohorts ORDER BY COALESCE(start_date, '9999-12-31') DESC, name ASC`);
  const [links] = await getPool().execute(`SELECT cohort_id, group_id FROM cohort_groups`);
  const byCohort = new Map<string, string[]>();
  for (const l of links as any[]) {
    const k = String(l.cohort_id);
    if (!byCohort.has(k)) byCohort.set(k, []);
    byCohort.get(k)!.push(String(l.group_id));
  }
  return (rows as any[]).map((r) => ({
    id: String(r.id), name: r.name, description: r.description || "", status: r.status || "active",
    startDate: r.start_date ? new Date(r.start_date).toISOString().slice(0, 10) : null,
    endDate: r.end_date ? new Date(r.end_date).toISOString().slice(0, 10) : null,
    groupIds: byCohort.get(String(r.id)) || [],
  }));
}

export async function saveCohort(p: { id?: string; name: string; description?: string; status?: string; startDate?: string | null; endDate?: string | null; groupIds?: string[] }) {
  await ensureSchemaV2();
  const name = String(p.name || "").trim().slice(0, 150);
  if (!name) throw new Error("El nombre de la cohorte es obligatorio.");
  const id = p.id ? String(p.id) : crypto.randomUUID();
  const status = p.status === "inactive" ? "inactive" : "active";
  const okDate = (d: any) => (/^\d{4}-\d{2}-\d{2}$/.test(String(d || "")) ? String(d) : null);
  await getPool().execute(
    `INSERT INTO cohorts (id, name, description, status, start_date, end_date) VALUES (?, ?, ?, ?, ?, ?)
     ON DUPLICATE KEY UPDATE name = VALUES(name), description = VALUES(description), status = VALUES(status),
       start_date = VALUES(start_date), end_date = VALUES(end_date)`,
    [id, name, String(p.description || "").slice(0, 500), status, okDate(p.startDate), okDate(p.endDate)]
  );
  if (Array.isArray(p.groupIds)) {
    await getPool().execute(`DELETE FROM cohort_groups WHERE cohort_id = ?`, [id]);
    for (const g of [...new Set(p.groupIds.map(String).filter(Boolean))]) {
      await getPool().execute(`INSERT IGNORE INTO cohort_groups (cohort_id, group_id) VALUES (?, ?)`, [id, g]);
    }
  }
  return { id };
}

export async function deleteCohort(id: string) {
  await ensureSchemaV2();
  // Solo se borra la agrupación: los grupos y sus alumnos se conservan.
  await getPool().execute(`DELETE FROM cohort_groups WHERE cohort_id = ?`, [id]);
  await getPool().execute(`DELETE FROM cohorts WHERE id = ?`, [id]);
}
