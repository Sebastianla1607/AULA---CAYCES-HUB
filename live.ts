// ============================================================
// CAYCES HUB · Clases en vivo, Zoom y control de asistencia
//
// - Calendario de sesiones por grupo/curso, con estado y avisos.
// - Integración con la API oficial de Zoom (Server-to-Server OAuth) y
//   Zoom Meeting SDK para abrir la sala dentro de la plataforma web.
//   Credenciales SOLO en variables de entorno del servidor:
//     ZOOM_ACCOUNT_ID, ZOOM_CLIENT_ID, ZOOM_CLIENT_SECRET,
//     ZOOM_HOST_EMAIL (opcional, por defecto "me"), ZOOM_WEBHOOK_SECRET (opcional),
//     ZOOM_SDK_KEY, ZOOM_SDK_SECRET (para sala web embebida),
//     ZOOM_API_BASE / ZOOM_OAUTH_BASE (solo para pruebas).
//   Sin credenciales, las sesiones se guardan igual con enlaces manuales
//   o estado de sincronización "sin_configurar".
// - Asistencia manual, automática desde Zoom (solo por correo), reglas configurables,
//   intervalos consolidados, ranking de permanencia y exportación CSV.
// ============================================================
import type express from "express";
import crypto from "crypto";

export type LiveDeps = {
  getPool: () => any;
  requireAuth: express.RequestHandler;
  requireAdmin: express.RequestHandler;
  audit: (req: express.Request, action: string, entity?: string, entityId?: any, meta?: any) => void;
};

const q = async (pool: any, sql: string, params: any[] = []): Promise<any[]> => {
  const [rows] = await pool.execute(sql, params);
  return rows as any[];
};
const clip = (v: any, n: number) => String(v ?? "").slice(0, n);
const toDate = (v: any): Date | null => {
  if (!v) return null;
  const d = new Date(v);
  return Number.isNaN(d.getTime()) ? null : d;
};
const escapeLike = (s: string) => String(s).replace(/[\\%_]/g, "\\$&");
const csvEsc = (v: unknown): string => {
  const raw = String(v ?? "").replace(/\r?\n/g, " ");
  const safe = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
  return `"${safe.replace(/"/g, '""')}"`;
};
const normalizeRole = (r: unknown): string => {
  const low = String(r || "student").trim().toLowerCase();
  if (low === "teacher") return "docente";
  return low;
};

// ------------------------------------------------------------
// Reglas y cálculo de asistencia
// ------------------------------------------------------------
export interface AttendanceRules {
  minPercent: number;
  minMinutes: number;
  lateToleranceMin: number;
  maxGapMin: number;
  lateIsPresent: boolean;
}
export const DEFAULT_RULES: AttendanceRules = {
  minPercent: 75,
  minMinutes: 0,
  lateToleranceMin: 10,
  maxGapMin: 5,
  lateIsPresent: false,
};

export function sanitizeRules(input: any): AttendanceRules {
  const n = (v: any, d: number, lo: number, hi: number) => {
    const x = Number(v);
    return Number.isFinite(x) ? Math.min(hi, Math.max(lo, x)) : d;
  };
  return {
    minPercent: n(input?.minPercent, DEFAULT_RULES.minPercent, 0, 100),
    minMinutes: n(input?.minMinutes, DEFAULT_RULES.minMinutes, 0, 600),
    lateToleranceMin: n(input?.lateToleranceMin, DEFAULT_RULES.lateToleranceMin, 0, 240),
    maxGapMin: n(input?.maxGapMin, DEFAULT_RULES.maxGapMin, 0, 120),
    lateIsPresent: Boolean(input?.lateIsPresent),
  };
}

export interface Interval {
  start: number;
  end: number;
}

export function mergeIntervals(list: Interval[]): Interval[] {
  const sorted = list.filter((i) => i.end > i.start).sort((a, b) => a.start - b.start);
  const out: Interval[] = [];
  for (const it of sorted) {
    const last = out[out.length - 1];
    if (last && it.start <= last.end) last.end = Math.max(last.end, it.end);
    else out.push({ ...it });
  }
  return out;
}

export interface AttendanceCalc {
  seconds: number;
  percent: number;
  joins: number;
  disconnections: number;
  reconnectSeconds: number;
  firstJoin: Date | null;
  lastLeave: Date | null;
  status: "presente" | "tardanza" | "ausente";
  requiredSeconds: number;
}

export function calcAttendance(intervals: Interval[], session: { start: Date; end: Date }, rules: AttendanceRules): AttendanceCalc {
  const startMs = session.start.getTime();
  const endMs = session.end.getTime();
  const scheduledSec = Math.max(1, Math.round((endMs - startMs) / 1000));
  const margin = 15 * 60_000;
  const clipped = intervals
    .map((i) => ({ start: Math.max(i.start, startMs - margin), end: Math.min(i.end, endMs + margin) }))
    .filter((i) => i.end > i.start);
  const merged = mergeIntervals(clipped);
  const gapMs = rules.maxGapMin * 60_000;
  const connections: Interval[] = [];
  for (const m of merged) {
    const last = connections[connections.length - 1];
    if (last && m.start - last.end <= gapMs) last.end = m.end;
    else connections.push({ ...m });
  }
  const seconds = Math.round(merged.reduce((a, i) => a + (i.end - i.start), 0) / 1000);
  const joins = merged.length;
  const disconnections = Math.max(0, joins - 1);
  const reconnectSeconds = Math.round(connections.slice(1).reduce((a, i) => a + (i.end - i.start), 0) / 1000);
  const firstJoin = merged.length ? new Date(merged[0].start) : null;
  const lastLeave = merged.length ? new Date(merged[merged.length - 1].end) : null;
  const percent = Math.min(100, Math.round((seconds / scheduledSec) * 1000) / 10);
  const requiredSeconds = Math.max(Math.round((rules.minPercent / 100) * scheduledSec), rules.minMinutes * 60);
  let status: AttendanceCalc["status"] = "ausente";
  if (seconds > 0 && seconds >= requiredSeconds) {
    const late = firstJoin ? firstJoin.getTime() > startMs + rules.lateToleranceMin * 60_000 : false;
    status = late && !rules.lateIsPresent ? "tardanza" : "presente";
  }
  return { seconds, percent, joins, disconnections, reconnectSeconds, firstJoin, lastLeave, status, requiredSeconds };
}

// ------------------------------------------------------------
// Cliente de Zoom (OAuth Server-to-Server + Meeting SDK)
// ------------------------------------------------------------
const zoomCfg = () => ({
  accountId: (process.env.ZOOM_ACCOUNT_ID || "").trim(),
  clientId: (process.env.ZOOM_CLIENT_ID || "").trim(),
  clientSecret: (process.env.ZOOM_CLIENT_SECRET || "").trim(),
  sdkKey: (process.env.ZOOM_SDK_KEY || process.env.ZOOM_MEETING_SDK_KEY || "").trim(),
  sdkSecret: (process.env.ZOOM_SDK_SECRET || process.env.ZOOM_MEETING_SDK_SECRET || "").trim(),
  host: (process.env.ZOOM_HOST_EMAIL || "me").trim() || "me",
  api: (process.env.ZOOM_API_BASE || "https://api.zoom.us/v2").trim(),
  oauth: (process.env.ZOOM_OAUTH_BASE || "https://zoom.us").trim(),
});
export const zoomConfigured = () => {
  const c = zoomCfg();
  return Boolean(c.accountId && c.clientId && c.clientSecret);
};
export const zoomSdkConfigured = () => {
  const c = zoomCfg();
  return Boolean(c.sdkKey && c.sdkSecret);
};

export function extractZoomMeetingNumber(session: { zoom_meeting_id?: string | null; zoom_join_url?: string | null }): string {
  const direct = String(session.zoom_meeting_id || "").replace(/\D+/g, "");
  if (direct.length >= 6) return direct;
  const m = /\/j\/(\d{6,15})/.exec(String(session.zoom_join_url || ""));
  return m?.[1] || "";
}

function b64url(input: Buffer | string): string {
  return Buffer.from(input).toString("base64").replace(/=/g, "").replace(/\+/g, "-").replace(/\//g, "_");
}

/** Firma JWT v2 oficial de Zoom Meeting SDK (HMAC-SHA256). */
export function buildZoomSdkSignature(params: {
  sdkKey: string;
  sdkSecret: string;
  meetingNumber: string;
  role?: 0 | 1;
  expirationSeconds?: number;
}): string {
  const iat = Math.floor(Date.now() / 1000) - 30;
  const exp = iat + Math.max(1800, Math.min(48 * 3600, params.expirationSeconds ?? 7200));
  const header = b64url(JSON.stringify({ alg: "HS256", typ: "JWT" }));
  const payload = b64url(
    JSON.stringify({
      sdkKey: params.sdkKey,
      appKey: params.sdkKey,
      mn: String(params.meetingNumber),
      role: params.role ?? 0,
      iat,
      exp,
      tokenExp: exp,
    })
  );
  const body = `${header}.${payload}`;
  const sig = b64url(crypto.createHmac("sha256", params.sdkSecret).update(body).digest());
  return `${body}.${sig}`;
}

let tokenCache: { token: string; expires: number } | null = null;
let tokenInflight: Promise<string> | null = null;
const ZOOM_TIMEOUT_MS = 15_000;

async function zoomToken(): Promise<string> {
  if (tokenCache && tokenCache.expires - 60_000 > Date.now()) return tokenCache.token;
  if (tokenInflight) return tokenInflight;
  tokenInflight = (async () => {
    try {
      const c = zoomCfg();
      const basic = Buffer.from(`${c.clientId}:${c.clientSecret}`).toString("base64");
      const res = await fetch(
        `${c.oauth}/oauth/token?grant_type=account_credentials&account_id=${encodeURIComponent(c.accountId)}`,
        {
          method: "POST",
          headers: { Authorization: `Basic ${basic}` },
          signal: AbortSignal.timeout(ZOOM_TIMEOUT_MS),
        }
      );
      const data: any = await res.json().catch(() => ({}));
      if (!res.ok || !data.access_token) {
        tokenCache = null;
        throw new Error(`Zoom OAuth: ${data.reason || data.message || res.status}`);
      }
      tokenCache = { token: data.access_token, expires: Date.now() + Number(data.expires_in || 3600) * 1000 };
      return tokenCache.token;
    } finally {
      tokenInflight = null;
    }
  })();
  return tokenInflight;
}

async function zoomFetch(path: string, init: RequestInit = {}, retry = true): Promise<any> {
  const c = zoomCfg();
  const token = await zoomToken();
  const res = await fetch(`${c.api}${path}`, {
    ...init,
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json", ...(init.headers || {}) },
    signal: init.signal || AbortSignal.timeout(ZOOM_TIMEOUT_MS),
  });
  if (res.status === 401 && retry) {
    tokenCache = null;
    return zoomFetch(path, init, false);
  }
  if (res.status === 204) return {};
  const data: any = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(`Zoom ${res.status}: ${data.message || "error"}`);
  return data;
}

const zoom = {
  create: (s: {
    title: string;
    start: Date;
    durationMin: number;
    password?: string;
    host?: string;
    alternativeHosts?: string;
    breakoutRoom?: { enable: boolean; rooms?: Array<{ name: string; participants: string[] }> };
  }) =>
    zoomFetch(`/users/${encodeURIComponent(s.host || zoomCfg().host)}/meetings`, {
      method: "POST",
      body: JSON.stringify({
        topic: s.title,
        type: 2,
        start_time: s.start.toISOString().replace(/\.\d{3}Z$/, "Z"),
        duration: s.durationMin,
        timezone: "America/Lima",
        password: s.password || undefined,
        settings: {
          join_before_host: false,
          waiting_room: true,
          approval_type: 2,
          auto_recording: "none",
          ...(s.alternativeHosts ? { alternative_hosts: s.alternativeHosts } : {}),
          ...(s.breakoutRoom ? { breakout_room: s.breakoutRoom } : {}),
        },
      }),
    }),
  update: (
    id: string,
    s: {
      title: string;
      start: Date;
      durationMin: number;
      password?: string;
      alternativeHosts?: string;
      breakoutRoom?: { enable: boolean; rooms?: Array<{ name: string; participants: string[] }> };
    }
  ) => {
    const patchSettings: Record<string, any> = {};
    if (s.alternativeHosts) patchSettings.alternative_hosts = s.alternativeHosts;
    if (s.breakoutRoom) patchSettings.breakout_room = s.breakoutRoom;
    return zoomFetch(`/meetings/${encodeURIComponent(id)}`, {
      method: "PATCH",
      body: JSON.stringify({
        topic: s.title,
        start_time: s.start.toISOString().replace(/\.\d{3}Z$/, "Z"),
        duration: s.durationMin,
        timezone: "America/Lima",
        password: s.password || undefined,
        ...(Object.keys(patchSettings).length ? { settings: patchSettings } : {}),
      }),
    });
  },
  get: (id: string) => zoomFetch(`/meetings/${encodeURIComponent(id)}`),
  remove: (id: string) => zoomFetch(`/meetings/${encodeURIComponent(id)}`, { method: "DELETE" }),
  participants: async (id: string) => {
    const all: any[] = [];
    let next = "";
    for (let i = 0; i < 20; i++) {
      const d = await zoomFetch(
        `/report/meetings/${encodeURIComponent(id)}/participants?page_size=300${next ? `&next_page_token=${encodeURIComponent(next)}` : ""}`
      );
      all.push(...(d.participants || []));
      next = d.next_page_token || "";
      if (!next) break;
    }
    return all;
  },
};

// ------------------------------------------------------------
// Tablas
// ------------------------------------------------------------
const LIVE_TABLES = [
  "live_sessions",
  "attendance_records",
  "attendance_log",
  "zoom_participants",
  "zoom_sync_log",
  "live_notices",
  "app_settings",
];

let liveTablesReady = false;
let liveTablesPromise: Promise<void> | null = null;

export async function ensureLiveTables(getPool: () => any): Promise<void> {
  const pool = getPool();
  const stmts = [
    `CREATE TABLE IF NOT EXISTS app_settings (
       setting_key VARCHAR(80) PRIMARY KEY,
       setting_value MEDIUMTEXT NULL,
       updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
     )`,
    `CREATE TABLE IF NOT EXISTS live_sessions (
       id CHAR(36) NOT NULL PRIMARY KEY,
       title VARCHAR(200) NOT NULL,
       class_key VARCHAR(60) NULL,
       module_name VARCHAR(150) NULL,
       group_id CHAR(36) NULL,
       teacher_name VARCHAR(150) NULL,
       teacher_email VARCHAR(150) NULL,
       starts_at DATETIME NOT NULL,
       ends_at DATETIME NOT NULL,
       duration_min INT NOT NULL,
       cancelled TINYINT(1) NOT NULL DEFAULT 0,
       zoom_meeting_id VARCHAR(40) NULL,
       zoom_join_url VARCHAR(500) NULL,
       zoom_password VARCHAR(40) NULL,
       breakout_rooms_count INT NOT NULL DEFAULT 0,
       breakout_rooms_json JSON NULL,
       sync_status VARCHAR(20) NOT NULL DEFAULT 'sin_configurar',
       sync_error VARCHAR(300) NULL,
       participants_synced_at DATETIME NULL,
       created_by CHAR(36) NULL,
       created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
       updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
       KEY idx_ls_start (starts_at),
       KEY idx_ls_group (group_id, starts_at),
       KEY idx_ls_zoom (zoom_meeting_id)
     )`,
    `CREATE TABLE IF NOT EXISTS attendance_records (
       session_id CHAR(36) NOT NULL,
       user_id CHAR(36) NOT NULL,
       status VARCHAR(20) NOT NULL,
       source VARCHAR(10) NOT NULL DEFAULT 'manual',
       seconds_connected INT NOT NULL DEFAULT 0,
       percent DECIMAL(5,1) NOT NULL DEFAULT 0,
       joins INT NOT NULL DEFAULT 0,
       disconnections INT NOT NULL DEFAULT 0,
       reconnect_seconds INT NOT NULL DEFAULT 0,
       first_join DATETIME NULL,
       last_leave DATETIME NULL,
       note VARCHAR(300) NULL,
       changed_by CHAR(36) NULL,
       updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
       PRIMARY KEY (session_id, user_id),
       KEY idx_att_user (user_id)
     )`,
    `CREATE TABLE IF NOT EXISTS attendance_log (
       id BIGINT NOT NULL AUTO_INCREMENT PRIMARY KEY,
       session_id CHAR(36) NOT NULL,
       user_id CHAR(36) NOT NULL,
       old_status VARCHAR(20) NULL,
       new_status VARCHAR(20) NOT NULL,
       source VARCHAR(10) NOT NULL,
       note VARCHAR(300) NULL,
       changed_by CHAR(36) NULL,
       created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
       KEY idx_alog_session (session_id, created_at)
     )`,
    `CREATE TABLE IF NOT EXISTS zoom_participants (
       id CHAR(36) NOT NULL PRIMARY KEY,
       session_id CHAR(36) NOT NULL,
       dedup_key CHAR(40) NOT NULL,
       zoom_name VARCHAR(200) NULL,
       zoom_email VARCHAR(190) NULL,
       join_time DATETIME NOT NULL,
       leave_time DATETIME NOT NULL,
       duration_sec INT NOT NULL DEFAULT 0,
       user_id CHAR(36) NULL,
       match_kind VARCHAR(12) NOT NULL DEFAULT 'pendiente',
       UNIQUE KEY uq_zp (session_id, dedup_key),
       KEY idx_zp_session (session_id, user_id)
     )`,
    `CREATE TABLE IF NOT EXISTS zoom_sync_log (
       id BIGINT NOT NULL AUTO_INCREMENT PRIMARY KEY,
       session_id CHAR(36) NULL,
       action VARCHAR(30) NOT NULL,
       ok TINYINT(1) NOT NULL,
       message VARCHAR(300) NULL,
       created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
       KEY idx_zsl (session_id, created_at)
     )`,
    `CREATE TABLE IF NOT EXISTS live_notices (
       id BIGINT NOT NULL AUTO_INCREMENT PRIMARY KEY,
       session_id CHAR(36) NOT NULL,
       kind VARCHAR(20) NOT NULL,
       message VARCHAR(300) NOT NULL,
       channel VARCHAR(12) NOT NULL DEFAULT 'inapp',
       delivery_status VARCHAR(12) NOT NULL DEFAULT 'listo',
       created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
       KEY idx_ln_session (session_id, created_at)
     )`,
  ];
  for (const s of stmts) {
    try {
      await pool.execute(s);
    } catch (err: any) {
      console.error("[ensureLiveTables]", err?.message || err);
    }
  }
  try {
    const [cols] = await pool.execute(
      `SELECT column_name AS c FROM information_schema.columns WHERE table_schema = DATABASE() AND table_name = 'live_sessions'`
    );
    const have = new Set((cols as any[]).map((r) => String(r.c ?? r.COLUMN_NAME).toLowerCase()));
    if (!have.has("breakout_rooms_count")) {
      await pool.execute(`ALTER TABLE live_sessions ADD COLUMN breakout_rooms_count INT NOT NULL DEFAULT 0`).catch(() => {});
    }
    if (!have.has("breakout_rooms_json")) {
      await pool.execute(`ALTER TABLE live_sessions ADD COLUMN breakout_rooms_json JSON NULL`).catch(() => {});
    }
  } catch { /* noop */ }
  // Alinea el cotejamiento con la tabla `users` para evitar "Illegal mix of collations" en JOINs.
  try {
    const [refRows] = await pool.execute(
      `SELECT TABLE_COLLATION AS c FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'users'`
    );
    const target = String((refRows as any[])[0]?.c || "");
    if (/^utf8mb4_[a-z0-9_]+$/i.test(target)) {
      const rows = await q(
        pool,
        `SELECT TABLE_NAME AS t, TABLE_COLLATION AS c FROM information_schema.TABLES
         WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME IN (${LIVE_TABLES.map(() => "?").join(",")})`,
        LIVE_TABLES
      );
      for (const r of rows) {
        if (String(r.c) === target || !LIVE_TABLES.includes(String(r.t))) continue;
        await pool.query(`ALTER TABLE \`${r.t}\` CONVERT TO CHARACTER SET utf8mb4 COLLATE ${target}`).catch(() => {});
      }
    }
  } catch { /* noop */ }
}

async function ensureLiveReady(getPool: () => any): Promise<void> {
  if (liveTablesReady) return;
  if (!liveTablesPromise) {
    liveTablesPromise = ensureLiveTables(getPool)
      .then(() => {
        liveTablesReady = true;
      })
      .catch(() => {
        liveTablesPromise = null;
      });
  }
  return liveTablesPromise;
}

// ------------------------------------------------------------
// Utilidades
// ------------------------------------------------------------
type Status = "programada" | "en_vivo" | "finalizada" | "cancelada";
function effectiveStatus(row: any, now = Date.now()): Status {
  if (Number(row.cancelled)) return "cancelada";
  const s = new Date(row.starts_at).getTime();
  const e = new Date(row.ends_at).getTime();
  if (now < s) return "programada";
  if (now <= e) return "en_vivo";
  return "finalizada";
}

const shortName = (n: string) => {
  const p = String(n).trim().split(/\s+/);
  return p.length > 1 ? `${p[0]} ${p[1][0]}.` : p[0];
};
const fmtLima = (d: Date | null, opts: Intl.DateTimeFormatOptions) =>
  d ? new Intl.DateTimeFormat("es-PE", { timeZone: "America/Lima", ...opts }).format(d) : "";

export async function getRules(pool: any): Promise<AttendanceRules> {
  try {
    const r = await q(pool, `SELECT setting_value FROM app_settings WHERE setting_key = 'attendance_rules' LIMIT 1`);
    return r.length ? sanitizeRules(JSON.parse(r[0].setting_value)) : DEFAULT_RULES;
  } catch {
    return DEFAULT_RULES;
  }
}

/** Alumnos matriculados que deben asistir a una sesión (por su grupo). */
async function rosterFor(pool: any, session: any) {
  if (session.group_id) {
    return q(
      pool,
      `SELECT u.id, u.full_name, u.email FROM user_groups ug JOIN users u ON u.id = ug.user_id
       WHERE ug.group_id = ? AND ug.is_current = 1 AND (u.role IS NULL OR u.role = 'student') AND u.status <> 'blocked' ORDER BY u.full_name LIMIT 2000`,
      [session.group_id]
    );
  }
  return q(pool, `SELECT id, full_name, email FROM users WHERE (role IS NULL OR role = 'student') AND status = 'active' ORDER BY full_name LIMIT 2000`);
}

async function notice(pool: any, sessionId: string, kind: string, message: string) {
  try {
    await pool.execute(`INSERT INTO live_notices (session_id, kind, message) VALUES (?, ?, ?)`, [sessionId, kind, clip(message, 300)]);
  } catch { /* los avisos no bloquean la operación */ }
}
async function syncLog(pool: any, sessionId: string | null, action: string, ok: boolean, message: string) {
  try {
    await pool.execute(`INSERT INTO zoom_sync_log (session_id, action, ok, message) VALUES (?, ?, ?, ?)`, [
      sessionId,
      action,
      ok ? 1 : 0,
      clip(message, 300),
    ]);
  } catch { /* sin efecto */ }
}

// ------------------------------------------------------------
// Rutas
// ------------------------------------------------------------
export interface BreakoutRoomItem {
  roomNumber: number;
  name: string;
  classKey: string | null;
  groupId: string | null;
  teacherName: string | null;
  teacherEmail: string | null;
}

function parseBreakoutRooms(raw: unknown): BreakoutRoomItem[] {
  let list: any[] = [];
  if (Array.isArray(raw)) list = raw;
  else if (typeof raw === "string" && raw.trim()) {
    try {
      const p = JSON.parse(raw);
      if (Array.isArray(p)) list = p;
    } catch { /* noop */ }
  }
  return list.slice(0, 50).map((r, i) => ({
    roomNumber: Math.max(1, Math.min(50, Number(r?.roomNumber || i + 1))),
    name: clip(r?.name || `Sala ${i + 1}`, 100).trim() || `Sala ${i + 1}`,
    classKey: r?.classKey ? clip(r.classKey, 60).trim() : null,
    groupId: r?.groupId ? clip(r.groupId, 36).trim() : null,
    teacherName: r?.teacherName ? clip(r.teacherName, 150).trim() : null,
    teacherEmail: r?.teacherEmail ? clip(r.teacherEmail, 150).trim().toLowerCase() : null,
  }));
}

function normalizeBreakoutInput(rawCount: unknown, rawRooms: unknown): { count: number; rooms: BreakoutRoomItem[] } {
  const parsed = parseBreakoutRooms(rawRooms);
  const count = Math.max(0, Math.min(50, Math.trunc(Number(rawCount ?? parsed.length ?? 0) || 0)));
  if (count <= 0) return { count: 0, rooms: [] };
  const rooms: BreakoutRoomItem[] = [];
  for (let i = 0; i < count; i++) {
    const existing = parsed[i];
    rooms.push({
      roomNumber: i + 1,
      name: existing?.name || `Sala ${i + 1}`,
      classKey: existing?.classKey || null,
      groupId: existing?.groupId || null,
      teacherName: existing?.teacherName || null,
      teacherEmail: existing?.teacherEmail || null,
    });
  }
  return { count, rooms };
}

export function registerLiveRoutes(app: express.Express, deps: LiveDeps) {
  const { getPool, requireAuth, requireAdmin, audit } = deps;
  const pool = () => getPool();

  app.use(["/api/admin/live", "/api/student/live", "/api/zoom/webhook"], async (_req, _res, next) => {
    await ensureLiveReady(getPool);
    next();
  });

  const sessionOut = (
    r: any,
    opts: { admin?: boolean; showLink?: boolean; isStaff?: boolean; myBreakoutRoom?: BreakoutRoomItem | null } = {}
  ) => {
    const rooms = parseBreakoutRooms(r.breakout_rooms_json);
    const count = Math.max(0, Number(r.breakout_rooms_count || rooms.length || 0));
    const canDirectZoom = Boolean(opts.admin || opts.isStaff);
    const hasMeeting = Boolean(r.zoom_meeting_id || r.zoom_join_url);
    return {
      id: r.id,
      title: r.title,
      classKey: r.class_key,
      moduleName: r.module_name,
      groupId: r.group_id,
      groupName: r.group_name || null,
      teacherName: r.teacher_name,
      teacherEmail: opts.admin ? r.teacher_email : undefined,
      startsAt: new Date(r.starts_at).toISOString(),
      endsAt: new Date(r.ends_at).toISOString(),
      durationMin: Number(r.duration_min),
      status: effectiveStatus(r),
      // Alumnos solo entran por Sala Web (`/zoom-sala`): nunca reciben enlace ni contraseña externa de la app Zoom.
      zoomJoinUrl: canDirectZoom ? r.zoom_join_url : null,
      zoomPassword: canDirectZoom ? r.zoom_password : null,
      zoomMeetingId: canDirectZoom ? r.zoom_meeting_id : opts.showLink && hasMeeting ? "web-room" : null,
      breakoutRoomsCount: count,
      breakoutRooms: canDirectZoom ? rooms : undefined,
      myBreakoutRoom: opts.myBreakoutRoom ? (canDirectZoom ? opts.myBreakoutRoom : { ...opts.myBreakoutRoom, teacherEmail: null }) : null,
      syncStatus: opts.admin ? r.sync_status : undefined,
      syncError: opts.admin ? r.sync_error : undefined,
      participantsSyncedAt: opts.admin ? r.participants_synced_at : undefined,
    };
  };

  async function resolveBreakoutAssignments(rooms: BreakoutRoomItem[]) {
    const groupIds = [...new Set(rooms.map((r) => r.groupId).filter(Boolean) as string[])];
    const classKeys = [...new Set(rooms.map((r) => r.classKey).filter(Boolean) as string[])];
    const [stuRows, ccaRows] = await Promise.all([
      groupIds.length
        ? q(
            pool(),
            `SELECT ug.group_id, u.career_id, LOWER(TRIM(u.email)) AS email
               FROM user_groups ug
               JOIN users u ON u.id = ug.user_id AND (u.role IS NULL OR u.role = 'student') AND u.status = 'active'
              WHERE ug.group_id IN (${groupIds.map(() => "?").join(",")}) AND ug.is_current = 1
              ORDER BY email ASC`,
            groupIds
          ).catch(() => [] as any[])
        : Promise.resolve([] as any[]),
      classKeys.length
        ? q(
            pool(),
            `SELECT cl.class_key, cca.career_id
               FROM class_career_access cca
               JOIN classes cl ON cl.id = cca.class_id
              WHERE cl.class_key IN (${classKeys.map(() => "?").join(",")})`,
            classKeys
          ).catch(() => [] as any[])
        : Promise.resolve([] as any[]),
    ]);
    const stuByGroup = new Map<string, Array<{ careerId: string; email: string }>>();
    for (const s of stuRows) {
      if (!s.email) continue;
      const gid = String(s.group_id);
      if (!stuByGroup.has(gid)) stuByGroup.set(gid, []);
      stuByGroup.get(gid)!.push({ careerId: s.career_id != null ? String(s.career_id) : "", email: String(s.email) });
    }
    const careersByClassKey = new Map<string, Set<string>>();
    for (const c of ccaRows) {
      const ck = String(c.class_key);
      if (!careersByClassKey.has(ck)) careersByClassKey.set(ck, new Set());
      if (c.career_id != null) careersByClassKey.get(ck)!.add(String(c.career_id));
    }

    return rooms.map((room) => {
      const emails = new Set<string>();
      if (room.teacherEmail && room.teacherEmail.includes("@")) {
        emails.add(room.teacherEmail.toLowerCase());
      }
      let studentCount = 0;
      if (room.groupId) {
        const groupStudents = stuByGroup.get(String(room.groupId)) || [];
        const allowedCareers = room.classKey ? careersByClassKey.get(String(room.classKey)) : undefined;
        for (const s of groupStudents) {
          if (allowedCareers && allowedCareers.size > 0 && !allowedCareers.has(s.careerId)) continue;
          if (!emails.has(s.email)) {
            emails.add(s.email);
          }
          studentCount++;
        }
      }
      return { ...room, emails: Array.from(emails), studentCount };
    });
  }

  async function loadSession(id: string) {
    const rows = await q(
      pool(),
      `SELECT s.*, g.name AS group_name FROM live_sessions s LEFT JOIN career_groups g ON g.id = s.group_id WHERE s.id = ? LIMIT 1`,
      [id]
    );
    return rows[0] || null;
  }

  async function pushToZoom(row: any, action: "create" | "update" | "delete"): Promise<{ ok: boolean; message: string }> {
    if (!zoomConfigured()) {
      if (action !== "delete" && (row.zoom_meeting_id || row.zoom_join_url)) {
        await pool().execute(`UPDATE live_sessions SET sync_status = 'sincronizada', sync_error = NULL WHERE id = ?`, [row.id]);
        return { ok: true, message: "Sesión enlazada manualmente con enlace/ID de Zoom." };
      }
      await pool().execute(`UPDATE live_sessions SET sync_status = 'sin_configurar', sync_error = ? WHERE id = ?`, [
        "Zoom aún no está configurado en el servidor.",
        row.id,
      ]);
      return { ok: false, message: "Zoom no está configurado (puedes pegar el enlace o ID de reunión manualmente)." };
    }
    try {
      const start = new Date(row.starts_at);
      let altHosts = "";
      if (action !== "delete" && row.group_id) {
        const tutEmails = await q(
          pool(),
          `SELECT DISTINCT LOWER(TRIM(u.email)) AS email FROM tutor_group_assignments tga
           JOIN users u ON u.id = tga.tutor_user_id AND u.role = 'tutor' AND u.status = 'active'
           WHERE tga.group_id = ?`,
          [row.group_id]
        ).catch(() => []);
        const hostEmail = String(zoomCfg().host || "").toLowerCase().trim();
        altHosts = tutEmails
          .map((r) => String(r.email || ""))
          .filter((e) => e && e !== hostEmail)
          .slice(0, 10)
          .join(",");
      }

      const rawRooms = parseBreakoutRooms(row.breakout_rooms_json);
      const bCount = Math.max(0, Number(row.breakout_rooms_count || rawRooms.length || 0));
      let breakoutRoom: { enable: boolean; rooms?: Array<{ name: string; participants: string[] }> } | undefined;
      let breakoutRoomsNamesOnly: { enable: boolean; rooms?: Array<{ name: string; participants: string[] }> } | undefined;
      if (action !== "delete" && (bCount > 0 || rawRooms.length > 0)) {
        const { rooms } = normalizeBreakoutInput(bCount, rawRooms);
        const resolved = await resolveBreakoutAssignments(rooms);
        breakoutRoom = {
          enable: true,
          rooms: resolved.slice(0, 100).map((r) => ({ name: clip(r.name, 100), participants: r.emails.slice(0, 200) })),
        };
        breakoutRoomsNamesOnly = {
          enable: true,
          rooms: resolved.slice(0, 100).map((r) => ({ name: clip(r.name, 100), participants: [] })),
        };
      }

      const input: any = {
        title: row.title,
        start,
        durationMin: Number(row.duration_min),
        password: row.zoom_password || undefined,
        alternativeHosts: altHosts || undefined,
        breakoutRoom,
      };
      if (action === "create") {
        let m: any;
        try {
          m = await zoom.create(input);
        } catch (err: any) {
          const msg = String(err?.message || "");
          const retryAlt = Boolean(input.alternativeHosts && /(alternative|1113|1114|host|400|404)/i.test(msg));
          const retryBreakout = Boolean(input.breakoutRoom && /(breakout|participant|room|300|400)/i.test(msg));
          if (retryAlt || retryBreakout) {
            try {
              m = await zoom.create({
                ...input,
                alternativeHosts: retryAlt ? undefined : input.alternativeHosts,
                breakoutRoom: retryBreakout ? breakoutRoomsNamesOnly : input.breakoutRoom,
              });
            } catch {
              m = await zoom.create({
                ...input,
                alternativeHosts: undefined,
                breakoutRoom: undefined,
              });
            }
          } else {
            throw err;
          }
        }
        await pool().execute(
          `UPDATE live_sessions SET zoom_meeting_id = ?, zoom_join_url = ?, zoom_password = ?, sync_status = 'sincronizada', sync_error = NULL WHERE id = ?`,
          [String(m.id), clip(m.join_url, 500), clip(m.password || row.zoom_password || "", 40) || null, row.id]
        );
      } else if (action === "update") {
        if (!row.zoom_meeting_id) return pushToZoom(row, "create");
        try {
          await zoom.update(row.zoom_meeting_id, input);
        } catch (err: any) {
          const msg = String(err?.message || "");
          const retryAlt = Boolean(input.alternativeHosts && /(alternative|1113|1114|host|400|404)/i.test(msg));
          const retryBreakout = Boolean(input.breakoutRoom && /(breakout|participant|room|300|400)/i.test(msg));
          if (retryAlt || retryBreakout) {
            try {
              await zoom.update(row.zoom_meeting_id, {
                ...input,
                alternativeHosts: retryAlt ? undefined : input.alternativeHosts,
                breakoutRoom: retryBreakout ? breakoutRoomsNamesOnly : input.breakoutRoom,
              });
            } catch {
              await zoom.update(row.zoom_meeting_id, {
                ...input,
                alternativeHosts: undefined,
                breakoutRoom: undefined,
              });
            }
          } else {
            throw err;
          }
        }
        await pool().execute(`UPDATE live_sessions SET sync_status = 'sincronizada', sync_error = NULL WHERE id = ?`, [row.id]);
      } else {
        if (row.zoom_meeting_id) await zoom.remove(row.zoom_meeting_id);
        await pool().execute(`UPDATE live_sessions SET sync_status = 'sincronizada', sync_error = NULL WHERE id = ?`, [row.id]);
      }
      await syncLog(pool(), row.id, action, true, "OK");
      return { ok: true, message: "Sincronizada con Zoom." };
    } catch (err: any) {
      const msg = clip(err?.message || "Error desconocido", 280);
      await pool().execute(`UPDATE live_sessions SET sync_status = 'error', sync_error = ? WHERE id = ?`, [msg, row.id]);
      await syncLog(pool(), row.id, action, false, msg);
      return { ok: false, message: msg };
    }
  }

  const validate = (b: any) => {
    const title = clip(b?.title, 200).trim();
    const start = toDate(b?.startsAt);
    const dur = Math.round(Number(b?.durationMin));
    if (!title) return { error: "Escribe el nombre de la clase." };
    if (!start) return { error: "Elige fecha y hora de inicio." };
    if (!Number.isFinite(dur) || dur < 10 || dur > 600) return { error: "La duración debe estar entre 10 y 600 minutos." };
    const rawUrl = clip(b?.zoomJoinUrl || "", 500).trim();
    const validUrl = /^https?:\/\/(?:[a-z0-9-]+\.)?zoom\.(?:us|com)(?:\/|$)/i.test(rawUrl) ? rawUrl : "";
    let manualId = String(b?.zoomMeetingId || "").replace(/\D+/g, "").slice(0, 40);
    if (!manualId && validUrl) {
      manualId = extractZoomMeetingNumber({ zoom_join_url: validUrl });
    }
    const finalUrl = validUrl || (manualId ? `https://zoom.us/j/${manualId}` : null);
    let urlPwd: string | null = null;
    if (finalUrl) {
      try {
        urlPwd = new URL(finalUrl).searchParams.get("pwd");
      } catch { /* noop */ }
    }
    const cleanPw = b?.zoomPassword
      ? clip(b.zoomPassword, 40).replace(/[^A-Za-z0-9@\-_*]/g, "")
      : urlPwd
        ? clip(urlPwd, 40)
        : null;
    const breakout = normalizeBreakoutInput(b?.breakoutRoomsCount, b?.breakoutRooms);
    return {
      title,
      start,
      dur,
      end: new Date(start.getTime() + dur * 60_000),
      classKey: b?.classKey ? clip(b.classKey, 60) : null,
      moduleName: b?.moduleName ? clip(b.moduleName, 150) : null,
      groupId: b?.groupId ? clip(b.groupId, 36) : null,
      teacherName: b?.teacherName ? clip(b.teacherName, 150) : null,
      teacherEmail: b?.teacherEmail ? clip(b.teacherEmail, 150) : null,
      password: cleanPw || null,
      zoomMeetingId: manualId || null,
      zoomJoinUrl: finalUrl,
      breakoutRoomsCount: breakout.count,
      breakoutRooms: breakout.rooms,
    };
  };

  // ===================== ADMIN: SESIONES =====================
  app.get("/api/admin/live/zoom-status", requireAdmin, async (_req, res) => {
    const c = zoomCfg();
    const appUrl = String(process.env.APP_URL || "").replace(/\/+$/, "");
    res.json({
      success: true,
      configured: zoomConfigured(),
      sdkConfigured: zoomSdkConfigured(),
      host: c.host,
      webhook: Boolean(process.env.ZOOM_WEBHOOK_SECRET),
      webhookUrl: appUrl ? `${appUrl}/api/zoom/webhook` : null,
    });
  });

  app.post("/api/admin/live/zoom-test", requireAdmin, async (req, res) => {
    const c = zoomCfg();
    if (!zoomConfigured()) {
      return res.json({
        success: true,
        ok: false,
        step: "credenciales",
        message: "Faltan ZOOM_ACCOUNT_ID, ZOOM_CLIENT_ID o ZOOM_CLIENT_SECRET en el servidor.",
      });
    }
    try {
      tokenCache = null;
      await zoomToken();
    } catch (e: any) {
      await syncLog(pool(), null, "prueba_conexion", false, e?.message || "OAuth");
      return res.json({
        success: true,
        ok: false,
        step: "oauth",
        message: `Zoom rechazó las credenciales (${e?.message || "error"}). Revisa Account ID, Client ID y Client Secret, y que la app esté activada.`,
      });
    }
    try {
      const u: any = await zoomFetch(`/users/${encodeURIComponent(c.host)}`);
      await syncLog(pool(), null, "prueba_conexion", true, "ok");
      audit(req, "live.zoom_test", "zoom", c.host, { ok: true });
      res.json({
        success: true,
        ok: true,
        step: "cuenta",
        account: {
          email: u.email || null,
          name: [u.first_name, u.last_name].filter(Boolean).join(" ") || null,
          type: u.type ?? null,
          timezone: u.timezone || null,
        },
        message: "Conexión verificada con Zoom.",
      });
    } catch (e: any) {
      await syncLog(pool(), null, "prueba_conexion", false, e?.message || "cuenta");
      res.json({
        success: true,
        ok: false,
        step: "cuenta",
        message: `El token funciona, pero no se pudo leer la cuenta anfitriona «${c.host}» (${e?.message || "error"}). Revisa ZOOM_HOST_EMAIL y los permisos (scopes) de la app.`,
      });
    }
  });

  app.get("/api/admin/live/sessions", requireAdmin, async (req, res) => {
    try {
      const where: string[] = [];
      const params: any[] = [];
      if (req.query.groupId) {
        where.push(`s.group_id = ?`);
        params.push(clip(req.query.groupId, 36));
      }
      if (req.query.teacher) {
        where.push(`s.teacher_name LIKE ?`);
        params.push(`%${escapeLike(clip(req.query.teacher, 80))}%`);
      }
      if (req.query.classKey) {
        where.push(`s.class_key = ?`);
        params.push(clip(req.query.classKey, 60));
      }
      const from = toDate(req.query.from);
      const to = toDate(req.query.to);
      if (from) {
        where.push(`s.starts_at >= ?`);
        params.push(from);
      }
      if (to) {
        where.push(`s.starts_at <= ?`);
        params.push(to);
      }
      const rows = await q(
        pool(),
        `SELECT s.*, g.name AS group_name FROM live_sessions s LEFT JOIN career_groups g ON g.id = s.group_id
         ${where.length ? "WHERE " + where.join(" AND ") : ""} ORDER BY s.starts_at DESC LIMIT 400`,
        params
      );
      res.json({ success: true, sessions: rows.map((r) => sessionOut(r, { admin: true })) });
    } catch (err) {
      console.error("[live/sessions]", err);
      res.status(500).json({ success: false, message: "No se pudieron cargar las clases en vivo." });
    }
  });

  app.post("/api/admin/live/sessions", requireAdmin, async (req, res) => {
    const v: any = validate(req.body);
    if (v.error) return res.status(400).json({ success: false, message: v.error });
    try {
      const id = crypto.randomUUID();
      const admin = (req as any).authUser;
      await pool().execute(
        `INSERT INTO live_sessions (id, title, class_key, module_name, group_id, teacher_name, teacher_email, starts_at, ends_at, duration_min, zoom_meeting_id, zoom_join_url, zoom_password, breakout_rooms_count, breakout_rooms_json, created_by)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          id,
          v.title,
          v.classKey,
          v.moduleName,
          v.groupId,
          v.teacherName,
          v.teacherEmail,
          v.start,
          v.end,
          v.dur,
          v.zoomMeetingId,
          v.zoomJoinUrl,
          v.password,
          v.breakoutRoomsCount,
          v.breakoutRooms.length ? JSON.stringify(v.breakoutRooms) : null,
          admin?.id || null,
        ]
      );
      let row = await loadSession(id);
      const sync = await pushToZoom(row, "create");
      row = await loadSession(id);
      await notice(pool(), id, "nueva", `Nueva clase en vivo: ${v.title} — ${fmtLima(v.start, { dateStyle: "medium", timeStyle: "short" })}`);
      audit(req, "live.create", "live_sessions", id, { title: v.title, breakoutRoomsCount: v.breakoutRoomsCount });
      res.json({ success: true, session: sessionOut(row, { admin: true }), zoom: sync });
    } catch (err) {
      console.error("[live/create]", err);
      res.status(500).json({ success: false, message: "No se pudo crear la clase." });
    }
  });

  app.put("/api/admin/live/sessions/:id", requireAdmin, async (req, res) => {
    const v: any = validate(req.body);
    if (v.error) return res.status(400).json({ success: false, message: v.error });
    try {
      const before = await loadSession(req.params.id);
      if (!before) return res.status(404).json({ success: false, message: "La clase no existe." });
      const clearLinkFields = "zoomJoinUrl" in (req.body || {}) || "zoomMeetingId" in (req.body || {}) || "zoomPassword" in (req.body || {});
      await pool().execute(
        clearLinkFields
          ? `UPDATE live_sessions SET title=?, class_key=?, module_name=?, group_id=?, teacher_name=?, teacher_email=?, starts_at=?, ends_at=?, duration_min=?, zoom_meeting_id=?, zoom_join_url=?, zoom_password=?, breakout_rooms_count=?, breakout_rooms_json=? WHERE id=?`
          : `UPDATE live_sessions SET title=?, class_key=?, module_name=?, group_id=?, teacher_name=?, teacher_email=?, starts_at=?, ends_at=?, duration_min=?, zoom_meeting_id=COALESCE(?, zoom_meeting_id), zoom_join_url=COALESCE(?, zoom_join_url), zoom_password=COALESCE(?, zoom_password), breakout_rooms_count=?, breakout_rooms_json=? WHERE id=?`,
        [
          v.title,
          v.classKey,
          v.moduleName,
          v.groupId,
          v.teacherName,
          v.teacherEmail,
          v.start,
          v.end,
          v.dur,
          v.zoomMeetingId,
          v.zoomJoinUrl,
          v.password,
          v.breakoutRoomsCount,
          v.breakoutRooms.length ? JSON.stringify(v.breakoutRooms) : null,
          req.params.id,
        ]
      );
      let row = await loadSession(req.params.id);
      const sync = await pushToZoom(row, "update");
      row = await loadSession(req.params.id);
      const timeChanged = new Date(before.starts_at).getTime() !== v.start.getTime() || Number(before.duration_min) !== v.dur;
      if (timeChanged) await notice(pool(), req.params.id, "cambio", `Cambio de horario: ${v.title} — ${fmtLima(v.start, { dateStyle: "medium", timeStyle: "short" })}`);
      audit(req, "live.update", "live_sessions", req.params.id, { title: v.title, breakoutRoomsCount: v.breakoutRoomsCount });
      res.json({ success: true, session: sessionOut(row, { admin: true }), zoom: sync });
    } catch (err) {
      console.error("[live/update]", err);
      res.status(500).json({ success: false, message: "No se pudo actualizar la clase." });
    }
  });

  app.get("/api/admin/live/sessions/:id/breakout-rooms.csv", requireAdmin, async (req, res) => {
    try {
      const s = await loadSession(req.params.id);
      if (!s) return res.status(404).json({ success: false, message: "La clase no existe." });
      const { rooms } = normalizeBreakoutInput(s.breakout_rooms_count, s.breakout_rooms_json);
      const resolved = await resolveBreakoutAssignments(rooms);
      const head = ["Pre-assign Room Name", "Email Address"];
      const lines: string[] = [];
      for (const rm of resolved) {
        if (rm.emails.length === 0) {
          lines.push([rm.name, ""].map(csvEsc).join(","));
          continue;
        }
        for (const em of rm.emails) {
          lines.push([rm.name, em].map(csvEsc).join(","));
        }
      }
      res.setHeader("Content-Type", "text/csv; charset=utf-8");
      res.setHeader("Content-Disposition", `attachment; filename="salas-zoom-${String(s.id).slice(0, 8)}.csv"`);
      res.send("\uFEFF" + [head.map(csvEsc).join(","), ...lines].join("\n"));
    } catch {
      res.status(500).json({ success: false, message: "No se pudo generar el CSV de salas pequeñas." });
    }
  });

  app.post("/api/admin/live/sessions/:id/cancel", requireAdmin, async (req, res) => {
    try {
      const row = await loadSession(req.params.id);
      if (!row) return res.status(404).json({ success: false, message: "La clase no existe." });
      await pool().execute(`UPDATE live_sessions SET cancelled = 1 WHERE id = ?`, [row.id]);
      const sync = await pushToZoom(row, "delete");
      await notice(pool(), row.id, "cancelada", `Clase cancelada: ${row.title}`);
      audit(req, "live.cancel", "live_sessions", row.id);
      res.json({ success: true, zoom: sync, session: sessionOut(await loadSession(row.id), { admin: true }) });
    } catch {
      res.status(500).json({ success: false, message: "No se pudo cancelar la clase." });
    }
  });

  app.post("/api/admin/live/sessions/:id/sync", requireAdmin, async (req, res) => {
    try {
      const row = await loadSession(req.params.id);
      if (!row) return res.status(404).json({ success: false, message: "La clase no existe." });
      const sync = await pushToZoom(row, Number(row.cancelled) ? "delete" : row.zoom_meeting_id ? "update" : "create");
      res.json({ success: true, zoom: sync, session: sessionOut(await loadSession(row.id), { admin: true }) });
    } catch {
      res.status(500).json({ success: false, message: "No se pudo sincronizar." });
    }
  });

  app.get("/api/admin/live/sync-log", requireAdmin, async (req, res) => {
    const errorsOnly = req.query.errorsOnly === "1" || req.query.errorsOnly === "true";
    const rows = await q(
      pool(),
      `SELECT l.id, l.session_id, l.action, l.ok, l.message, l.created_at, s.title FROM zoom_sync_log l LEFT JOIN live_sessions s ON s.id = l.session_id
       ${errorsOnly ? "WHERE l.ok = 0" : ""} ORDER BY l.created_at DESC LIMIT 100`
    ).catch(() => []);
    res.json({
      success: true,
      log: rows.map((r) => ({
        id: String(r.id),
        sessionId: r.session_id,
        title: r.title,
        action: r.action,
        ok: Boolean(r.ok),
        message: r.message,
        createdAt: r.created_at,
      })),
    });
  });

  // ===================== ADMIN: REGLAS Y SALAS PEQUEÑAS =====================
  app.get("/api/admin/live/rules", requireAdmin, async (_req, res) => {
    const rows = await q(
      pool(),
      `SELECT setting_key, setting_value FROM app_settings WHERE setting_key IN ('ranking_published', 'default_breakout_rooms')`
    ).catch(() => []);
    const map = new Map(rows.map((r) => [String(r.setting_key), String(r.setting_value || "")]));
    const defaultBreakoutRooms = Math.max(0, Math.min(50, Math.trunc(Number(map.get("default_breakout_rooms") || 0) || 0)));
    res.json({
      success: true,
      rules: await getRules(pool()),
      rankingPublished: map.get("ranking_published") === "1",
      defaultBreakoutRooms,
    });
  });

  app.put("/api/admin/live/rules", requireAdmin, async (req, res) => {
    try {
      const rules = sanitizeRules(req.body?.rules);
      await pool().execute(
        `INSERT INTO app_settings (setting_key, setting_value) VALUES ('attendance_rules', ?) ON DUPLICATE KEY UPDATE setting_value = VALUES(setting_value)`,
        [JSON.stringify(rules)]
      );
      if (typeof req.body?.rankingPublished === "boolean") {
        await pool().execute(
          `INSERT INTO app_settings (setting_key, setting_value) VALUES ('ranking_published', ?) ON DUPLICATE KEY UPDATE setting_value = VALUES(setting_value)`,
          [req.body.rankingPublished ? "1" : "0"]
        );
      }
      if (req.body?.defaultBreakoutRooms !== undefined) {
        const n = Math.max(0, Math.min(50, Math.trunc(Number(req.body.defaultBreakoutRooms) || 0)));
        await pool().execute(
          `INSERT INTO app_settings (setting_key, setting_value) VALUES ('default_breakout_rooms', ?) ON DUPLICATE KEY UPDATE setting_value = VALUES(setting_value)`,
          [String(n)]
        );
      }
      audit(req, "live.rules", "app_settings", null, { rules, defaultBreakoutRooms: req.body?.defaultBreakoutRooms });
      res.json({ success: true, rules });
    } catch {
      res.status(500).json({ success: false, message: "No se pudieron guardar las reglas." });
    }
  });

  // ===================== ADMIN: ASISTENCIA =====================
  app.get("/api/admin/live/sessions/:id/attendance", requireAdmin, async (req, res) => {
    try {
      const s = await loadSession(req.params.id);
      if (!s) return res.status(404).json({ success: false, message: "La clase no existe." });
      const roster = await rosterFor(pool(), s);
      const recs = await q(pool(), `SELECT * FROM attendance_records WHERE session_id = ?`, [s.id]);
      const byUser = new Map(recs.map((r) => [r.user_id, r]));
      const unknown = await q(
        pool(),
        `SELECT id, zoom_name, zoom_email, join_time, leave_time, duration_sec FROM zoom_participants WHERE session_id = ? AND user_id IS NULL ORDER BY join_time`,
        [s.id]
      );
      const students = roster.map((u) => {
        const r = byUser.get(u.id);
        return {
          userId: u.id,
          name: u.full_name,
          email: u.email,
          status: r?.status || null,
          source: r?.source || null,
          note: r?.note || "",
          seconds: Number(r?.seconds_connected || 0),
          percent: Number(r?.percent || 0),
          joins: Number(r?.joins || 0),
          disconnections: Number(r?.disconnections || 0),
          reconnectSeconds: Number(r?.reconnect_seconds || 0),
          firstJoin: r?.first_join || null,
          lastLeave: r?.last_leave || null,
          updatedAt: r?.updated_at || null,
        };
      });
      const count = (st: string) => students.filter((x) => x.status === st).length;
      const withTime = students.filter((x) => x.seconds > 0);
      res.json({
        success: true,
        session: sessionOut(s, { admin: true }),
        students,
        unidentified: unknown.map((p) => ({
          id: p.id,
          name: p.zoom_name,
          email: p.zoom_email,
          joinTime: p.join_time,
          leaveTime: p.leave_time,
          durationSec: Number(p.duration_sec),
        })),
        stats: {
          enrolled: students.length,
          presente: count("presente"),
          ausente: count("ausente"),
          tardanza: count("tardanza"),
          justificado: count("justificado"),
          sinRegistrar: students.filter((x) => !x.status).length,
          attendancePercent: students.length ? Math.round(((count("presente") + count("tardanza")) / students.length) * 100) : 0,
          avgSeconds: withTime.length ? Math.round(withTime.reduce((a, x) => a + x.seconds, 0) / withTime.length) : 0,
          unidentified: unknown.length,
        },
      });
    } catch (err) {
      console.error("[live/attendance]", err);
      res.status(500).json({ success: false, message: "No se pudo cargar la asistencia." });
    }
  });

  app.put("/api/admin/live/sessions/:id/attendance", requireAdmin, async (req, res) => {
    try {
      const s = await loadSession(req.params.id);
      if (!s) return res.status(404).json({ success: false, message: "La clase no existe." });
      const admin = (req as any).authUser;
      const items: any[] = Array.isArray(req.body?.items) ? req.body.items.slice(0, 500) : [];
      const allowed = new Set(["presente", "ausente", "tardanza", "justificado"]);
      const roster = new Set((await rosterFor(pool(), s)).map((u) => String(u.id)));
      const validItems = items
        .map((it) => ({
          userId: String(it?.userId || ""),
          status: String(it?.status || ""),
          note: it?.note != null ? clip(it.note, 300) : null,
        }))
        .filter((it) => roster.has(it.userId) && allowed.has(it.status));
      if (validItems.length === 0) {
        return res.json({ success: true, saved: 0 });
      }
      const userIds = [...new Set(validItems.map((it) => it.userId))];
      const existingRows = await q(
        pool(),
        `SELECT user_id, status FROM attendance_records WHERE session_id = ? AND user_id IN (${userIds.map(() => "?").join(",")})`,
        [s.id, ...userIds]
      );
      const oldStatusByUser = new Map(existingRows.map((r) => [String(r.user_id), String(r.status)]));
      const recPh = validItems.map(() => `(?, ?, ?, 'manual', ?, ?)`).join(", ");
      const recParams = validItems.flatMap((it) => [s.id, it.userId, it.status, it.note, admin.id]);
      const logPh = validItems.map(() => `(?, ?, ?, ?, 'manual', ?, ?)`).join(", ");
      const logParams = validItems.flatMap((it) => [s.id, it.userId, oldStatusByUser.get(it.userId) || null, it.status, it.note, admin.id]);
      await pool().execute(
        `INSERT INTO attendance_records (session_id, user_id, status, source, note, changed_by) VALUES ${recPh}
         ON DUPLICATE KEY UPDATE status = VALUES(status), source = 'manual', note = COALESCE(VALUES(note), note), changed_by = VALUES(changed_by)`,
        recParams
      );
      await pool().execute(
        `INSERT INTO attendance_log (session_id, user_id, old_status, new_status, source, note, changed_by) VALUES ${logPh}`,
        logParams
      );
      const saved = validItems.length;
      audit(req, "attendance.manual", "live_sessions", s.id, { saved });
      res.json({ success: true, saved });
    } catch (err) {
      console.error("[live/attendance put]", err);
      res.status(500).json({ success: false, message: "No se pudo guardar la asistencia." });
    }
  });

  app.get("/api/admin/live/sessions/:id/attendance-log", requireAdmin, async (req, res) => {
    const rows = await q(
      pool(),
      `SELECT l.*, u.full_name AS student, a.full_name AS admin_name FROM attendance_log l
       JOIN users u ON u.id = l.user_id LEFT JOIN users a ON a.id = l.changed_by
       WHERE l.session_id = ? ORDER BY l.created_at DESC LIMIT 200`,
      [req.params.id]
    ).catch(() => []);
    res.json({
      success: true,
      log: rows.map((r) => ({
        student: r.student,
        oldStatus: r.old_status,
        newStatus: r.new_status,
        source: r.source,
        note: r.note,
        by: r.admin_name,
        at: r.created_at,
      })),
    });
  });

  async function importParticipants(s: any, adminId: string | null) {
    if (!s.zoom_meeting_id) throw new Error("Esta clase no tiene reunión de Zoom vinculada.");
    if (!zoomConfigured()) throw new Error("Zoom no está configurado en el servidor.");
    const list = await zoom.participants(s.zoom_meeting_id);
    const roster = await rosterFor(pool(), s);
    const byEmail = new Map(roster.map((u) => [String(u.email).trim().toLowerCase(), String(u.id)]));
    let added = 0;
    for (const p of list) {
      const join = toDate(p.join_time);
      const leave = toDate(p.leave_time);
      if (!join || !leave || leave <= join) continue;
      const email = String(p.user_email || "").trim().toLowerCase();
      const name = clip(p.name, 200);
      const key = crypto.createHash("sha1").update(`${s.id}|${email}|${name}|${join.toISOString()}|${leave.toISOString()}`).digest("hex");
      const userId = email ? byEmail.get(email) || null : null;
      const [r]: any = await pool().execute(
        `INSERT IGNORE INTO zoom_participants (id, session_id, dedup_key, zoom_name, zoom_email, join_time, leave_time, duration_sec, user_id, match_kind)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          crypto.randomUUID(),
          s.id,
          key,
          name,
          email || null,
          join,
          leave,
          Math.round((leave.getTime() - join.getTime()) / 1000),
          userId,
          userId ? "correo" : "pendiente",
        ]
      );
      if (r.affectedRows === 1) added++;
    }
    await pool().execute(`UPDATE live_sessions SET participants_synced_at = NOW() WHERE id = ?`, [s.id]);
    await syncLog(pool(), s.id, "participantes", true, `${list.length} registros, ${added} nuevos`);
    const recomputed = await recomputeFromParticipants(s, adminId);
    return { total: list.length, added, ...recomputed };
  }

  async function recomputeFromParticipants(s: any, adminId: string | null) {
    const rules = await getRules(pool());
    const rows = await q(pool(), `SELECT user_id, join_time, leave_time FROM zoom_participants WHERE session_id = ? AND user_id IS NOT NULL`, [s.id]);
    const per = new Map<string, Interval[]>();
    for (const r of rows) {
      const arr = per.get(r.user_id) || [];
      arr.push({ start: new Date(r.join_time).getTime(), end: new Date(r.leave_time).getTime() });
      per.set(r.user_id, arr);
    }
    const roster = await rosterFor(pool(), s);
    const existing = new Map((await q(pool(), `SELECT user_id, status, source FROM attendance_records WHERE session_id = ?`, [s.id])).map((r) => [r.user_id, r]));
    let applied = 0;
    let skippedManual = 0;
    for (const u of roster) {
      const calc = calcAttendance(per.get(u.id) || [], { start: new Date(s.starts_at), end: new Date(s.ends_at) }, rules);
      const ex = existing.get(u.id);
      if (ex && ex.source === "manual") {
        skippedManual++;
        continue;
      }
      await pool().execute(
        `INSERT INTO attendance_records (session_id, user_id, status, source, seconds_connected, percent, joins, disconnections, reconnect_seconds, first_join, last_leave, changed_by)
         VALUES (?, ?, ?, 'zoom', ?, ?, ?, ?, ?, ?, ?, ?)
         ON DUPLICATE KEY UPDATE status = VALUES(status), source = 'zoom', seconds_connected = VALUES(seconds_connected), percent = VALUES(percent), joins = VALUES(joins),
           disconnections = VALUES(disconnections), reconnect_seconds = VALUES(reconnect_seconds), first_join = VALUES(first_join), last_leave = VALUES(last_leave)`,
        [s.id, u.id, calc.status, calc.seconds, calc.percent, calc.joins, calc.disconnections, calc.reconnectSeconds, calc.firstJoin, calc.lastLeave, adminId]
      );
      if (!ex || ex.status !== calc.status) {
        await pool().execute(
          `INSERT INTO attendance_log (session_id, user_id, old_status, new_status, source, changed_by) VALUES (?, ?, ?, ?, 'zoom', ?)`,
          [s.id, u.id, ex?.status || null, calc.status, adminId]
        );
      }
      applied++;
    }
    return { applied, skippedManual };
  }

  app.post("/api/admin/live/sessions/:id/zoom-import", requireAdmin, async (req, res) => {
    let sessionId: string | null = null;
    try {
      const s = await loadSession(req.params.id);
      if (!s) return res.status(404).json({ success: false, message: "La clase no existe." });
      sessionId = s.id;
      const admin = (req as any).authUser;
      const r = await importParticipants(s, admin?.id || null);
      audit(req, "attendance.zoom_import", "live_sessions", s.id, r);
      res.json({ success: true, ...r });
    } catch (err: any) {
      if (sessionId) await syncLog(pool(), sessionId, "participantes", false, err?.message || "error").catch(() => {});
      res.status(502).json({ success: false, message: err?.message || "No se pudieron obtener los participantes de Zoom." });
    }
  });

  app.post("/api/admin/live/participants/:id/link", requireAdmin, async (req, res) => {
    try {
      const rows = await q(pool(), `SELECT * FROM zoom_participants WHERE id = ? LIMIT 1`, [req.params.id]);
      const p = rows[0];
      if (!p) return res.status(404).json({ success: false, message: "Participante no encontrado." });
      const s = await loadSession(p.session_id);
      if (!s) return res.status(404).json({ success: false, message: "La clase no existe." });
      const roster = await rosterFor(pool(), s);
      const userId = String(req.body?.userId || "");
      if (!roster.some((u) => String(u.id) === userId)) {
        return res.status(400).json({ success: false, message: "Ese alumno no está matriculado en la clase." });
      }
      await pool().execute(`UPDATE zoom_participants SET user_id = ?, match_kind = 'manual' WHERE id = ?`, [userId, p.id]);
      const r = await recomputeFromParticipants(s, (req as any).authUser?.id || null);
      audit(req, "attendance.link_participant", "zoom_participants", p.id, { userId });
      res.json({ success: true, ...r });
    } catch {
      res.status(500).json({ success: false, message: "No se pudo vincular al participante." });
    }
  });

  // ---- Estadísticas, ranking y CSV ----
  function attendanceFilters(qs: any) {
    const where: string[] = [];
    const params: any[] = [];
    if (qs.groupId) {
      where.push(`s.group_id = ?`);
      params.push(clip(qs.groupId, 36));
    }
    if (qs.classKey) {
      where.push(`s.class_key = ?`);
      params.push(clip(qs.classKey, 60));
    }
    if (qs.sessionId) {
      where.push(`s.id = ?`);
      params.push(clip(qs.sessionId, 36));
    }
    if (qs.teacher) {
      where.push(`s.teacher_name LIKE ?`);
      params.push(`%${escapeLike(clip(qs.teacher, 80))}%`);
    }
    if (qs.userId) {
      where.push(`a.user_id = ?`);
      params.push(clip(qs.userId, 36));
    }
    if (qs.student) {
      const likeStudent = `%${escapeLike(clip(qs.student, 80))}%`;
      where.push(`(u.full_name LIKE ? OR u.email LIKE ?)`);
      params.push(likeStudent, likeStudent);
    }
    const from = toDate(qs.from);
    const to = toDate(qs.to);
    if (from) {
      where.push(`s.starts_at >= ?`);
      params.push(from);
    }
    if (to) {
      where.push(`s.starts_at <= ?`);
      params.push(to);
    }
    return { where, params };
  }

  async function attendanceRows(qs: any) {
    const { where, params } = attendanceFilters(qs);
    return q(
      pool(),
      `SELECT a.*, u.full_name, u.email, s.title, s.class_key, s.starts_at, s.ends_at, s.teacher_name, s.group_id, g.name AS group_name
       FROM attendance_records a JOIN users u ON u.id = a.user_id JOIN live_sessions s ON s.id = a.session_id LEFT JOIN career_groups g ON g.id = s.group_id
       ${where.length ? "WHERE " + where.join(" AND ") : ""} ORDER BY s.starts_at DESC, u.full_name LIMIT 20000`,
      params
    );
  }

  app.get("/api/admin/live/attendance", requireAdmin, async (req, res) => {
    try {
      const rows = await attendanceRows(req.query);
      res.json({
        success: true,
        records: rows.map((r) => ({
          userId: r.user_id,
          name: r.full_name,
          email: r.email,
          sessionId: r.session_id,
          sessionTitle: r.title,
          classKey: r.class_key,
          startsAt: new Date(r.starts_at).toISOString(),
          status: r.status,
          source: r.source,
          seconds: Number(r.seconds_connected),
          percent: Number(r.percent),
          note: r.note || "",
        })),
      });
    } catch {
      res.status(500).json({ success: false, message: "No se pudo cargar el historial de asistencia." });
    }
  });

  app.get("/api/admin/live/attendance.csv", requireAdmin, async (req, res) => {
    try {
      const rows = await attendanceRows(req.query);
      const head = ["Alumno", "Identificador", "Curso", "Clase", "Fecha", "Hora", "Estado", "Permanencia (min)", "Origen", "Observaciones"];
      const lines = rows.map((r) => {
        const d = new Date(r.starts_at);
        return [
          r.full_name,
          String(r.user_id).slice(0, 8),
          r.group_name || r.class_key || "",
          r.title,
          fmtLima(d, { year: "numeric", month: "2-digit", day: "2-digit" }),
          fmtLima(d, { hour: "2-digit", minute: "2-digit", hour12: false }),
          r.status.toUpperCase(),
          Number(r.seconds_connected) ? Math.round(Number(r.seconds_connected) / 60) : "",
          r.source,
          r.note || "",
        ]
          .map(csvEsc)
          .join(",");
      });
      res.setHeader("Content-Type", "text/csv; charset=utf-8");
      res.setHeader("Content-Disposition", `attachment; filename="asistencia-cayces.csv"`);
      res.send("\uFEFF" + [head.map(csvEsc).join(","), ...lines].join("\n"));
    } catch {
      res.status(500).json({ success: false, message: "No se pudo exportar." });
    }
  });

  app.get("/api/admin/live/dashboard", requireAdmin, async (req, res) => {
    try {
      const rows = await attendanceRows(req.query);
      const c = (st: string) => rows.filter((r) => r.status === st).length;
      const withTime = rows.filter((r) => Number(r.seconds_connected) > 0);
      const { where: sessWhere, params: sessParams } = attendanceFilters({
        groupId: req.query.groupId,
        classKey: req.query.classKey,
        sessionId: req.query.sessionId,
        teacher: req.query.teacher,
        from: req.query.from,
        to: req.query.to,
      });
      const sessClause = sessWhere.length ? ` AND ${sessWhere.join(" AND ")}` : "";
      const pend = await q(
        pool(),
        `SELECT COUNT(*) n FROM live_sessions s WHERE s.cancelled = 0 AND s.sync_status IN ('error','sin_configurar')${sessClause}`,
        sessParams
      );
      const unk = await q(
        pool(),
        `SELECT COUNT(*) n FROM zoom_participants zp JOIN live_sessions s ON s.id = zp.session_id WHERE zp.user_id IS NULL${sessClause}`,
        sessParams
      );
      const groupFilter = clip(req.query.groupId || "", 36);
      const enrolled = groupFilter
        ? await q(
            pool(),
            `SELECT COUNT(DISTINCT u.id) n FROM user_groups ug JOIN users u ON u.id = ug.user_id WHERE ug.group_id = ? AND ug.is_current = 1 AND (u.role IS NULL OR u.role = 'student') AND u.status = 'active'`,
            [groupFilter]
          )
        : await q(pool(), `SELECT COUNT(*) n FROM users WHERE (role IS NULL OR role = 'student') AND status = 'active'`);
      res.json({
        success: true,
        totals: {
          enrolled: Number(enrolled[0].n),
          records: rows.length,
          presente: c("presente"),
          ausente: c("ausente"),
          tardanza: c("tardanza"),
          justificado: c("justificado"),
          attendancePercent: rows.length ? Math.round(((c("presente") + c("tardanza")) / rows.length) * 100) : 0,
          avgSeconds: withTime.length ? Math.round(withTime.reduce((a, r) => a + Number(r.seconds_connected), 0) / withTime.length) : 0,
          unidentified: Number(unk[0].n),
          pendingSync: Number(pend[0].n),
        },
      });
    } catch {
      res.status(500).json({ success: false, message: "No se pudieron calcular las estadísticas." });
    }
  });

  const rankingCache = new Map<string, { data: any[]; exp: number }>();

  async function buildRanking(qs: any) {
    const scope = String(qs.scope || "course");
    const cacheKey = JSON.stringify([scope, qs.groupId || "", qs.classKey || "", qs.sessionId || "", qs.teacher || "", qs.from || "", qs.to || ""]);
    const hit = rankingCache.get(cacheKey);
    if (hit && hit.exp > Date.now()) return hit.data;
    const now = new Date();
    const filters: any = { ...qs };
    if (scope === "week") {
      const lima = new Date(now.getTime() - 5 * 3600_000);
      const dow = (lima.getUTCDay() + 6) % 7;
      const monday = new Date(Date.UTC(lima.getUTCFullYear(), lima.getUTCMonth(), lima.getUTCDate() - dow, 5, 0, 0));
      filters.from = monday.toISOString();
      filters.to = new Date(monday.getTime() + 7 * 86400_000 - 1).toISOString();
    } else if (scope === "month") {
      const lima = new Date(now.getTime() - 5 * 3600_000);
      filters.from = new Date(Date.UTC(lima.getUTCFullYear(), lima.getUTCMonth(), 1, 5, 0, 0)).toISOString();
      filters.to = new Date(Date.UTC(lima.getUTCFullYear(), lima.getUTCMonth() + 1, 1, 5, 0, 0) - 1).toISOString();
    }
    const { where, params } = attendanceFilters(filters);
    where.push(`a.status IN ('presente', 'tardanza')`, `a.source = 'zoom'`);
    const rows = await q(
      pool(),
      `SELECT a.user_id, u.full_name, SUM(a.seconds_connected) AS seconds, COUNT(*) AS classes, AVG(a.percent) AS avg_percent
       FROM attendance_records a
       JOIN users u ON u.id = a.user_id
       JOIN live_sessions s ON s.id = a.session_id
       WHERE ${where.join(" AND ")}
       GROUP BY a.user_id, u.full_name
       ORDER BY seconds DESC, u.full_name ASC
       LIMIT 2000`,
      params
    );
    const data = rows.map((r, i) => ({
      userId: String(r.user_id),
      name: String(r.full_name),
      seconds: Number(r.seconds),
      classes: Number(r.classes),
      avgPercent: Math.round(Number(r.avg_percent) * 10) / 10,
      position: i + 1,
    }));
    if (rankingCache.size >= 100) {
      const oldest = rankingCache.keys().next().value;
      if (oldest !== undefined) rankingCache.delete(oldest);
    }
    rankingCache.set(cacheKey, { data, exp: Date.now() + 60_000 });
    return data;
  }

  app.get("/api/admin/live/ranking", requireAdmin, async (req, res) => {
    try {
      res.json({ success: true, ranking: await buildRanking(req.query) });
    } catch {
      res.status(500).json({ success: false, message: "No se pudo calcular el ranking." });
    }
  });

  // ===================== ESTUDIANTE / DOCENTE =====================
  async function mySessions(userOrId: any, onlyUpcoming = false) {
    let u = typeof userOrId === "object" && userOrId ? userOrId : null;
    const userId = String(u?.id || userOrId);
    if (!u || !u.role) {
      const uRows = await q(pool(), `SELECT id, role, email, full_name FROM users WHERE id = ? LIMIT 1`, [userId]).catch(() => []);
      u = uRows[0] || { id: userId, role: "student" };
    }
    const role = String(u.role || "student").toLowerCase();
    const where: string[] = [];
    const params: any[] = [];

    if (role === "admin") {
      where.push("1=1");
    } else if (role === "docente" || role === "teacher") {
      const clsRows = await q(
        pool(),
        `SELECT DISTINCT COALESCE(NULLIF(c.class_key, ''), CAST(a.class_id AS CHAR)) AS ckey
           FROM teacher_class_assignments a
           LEFT JOIN classes c ON c.id = a.class_id OR c.class_key = a.class_id
          WHERE a.teacher_user_id = ?`,
        [userId]
      ).catch(() => []);
      const ckeys = clsRows.map((r) => String(r.ckey || "")).filter(Boolean);
      const ckeySet = new Set(ckeys);
      const orParts: string[] = [`s.breakout_rooms_count > 0`];
      if (u.email) {
        orParts.push(`LOWER(TRIM(s.teacher_email)) = LOWER(TRIM(?))`);
        params.push(String(u.email));
      }
      if (u.full_name) {
        orParts.push(`LOWER(TRIM(s.teacher_name)) = LOWER(TRIM(?))`);
        params.push(String(u.full_name));
      }
      if (ckeys.length) {
        orParts.push(`s.class_key IN (${ckeys.map(() => "?").join(",")})`);
        params.push(...ckeys);
      }
      where.push(`(${orParts.join(" OR ")})`);
      if (onlyUpcoming) where.push(`s.ends_at >= NOW()`);
      const rawRows = await q(
        pool(),
        `SELECT s.*, g.name AS group_name FROM live_sessions s LEFT JOIN career_groups g ON g.id = s.group_id
         WHERE ${where.join(" AND ")} ORDER BY s.starts_at DESC LIMIT 1000`,
        params
      );
      const uEmailLow = String(u.email || "").trim().toLowerCase();
      const uNameLow = String(u.full_name || "").trim().toLowerCase();
      const matched = rawRows.filter((s) => {
        if (uEmailLow && String(s.teacher_email || "").trim().toLowerCase() === uEmailLow) return true;
        if (uNameLow && String(s.teacher_name || "").trim().toLowerCase() === uNameLow) return true;
        if (s.class_key && ckeySet.has(String(s.class_key))) return true;
        const rooms = parseBreakoutRooms(s.breakout_rooms_json);
        return rooms.some(
          (rm) =>
            (uEmailLow && rm.teacherEmail === uEmailLow) ||
            (uNameLow && String(rm.teacherName || "").trim().toLowerCase() === uNameLow) ||
            (rm.classKey && ckeySet.has(String(rm.classKey)))
        );
      });
      return matched.reverse();
    } else if (role === "tutor") {
      const [grpRows, clsRows] = await Promise.all([
        q(pool(), `SELECT tga.group_id FROM tutor_group_assignments tga JOIN career_groups g ON g.id = tga.group_id AND g.status = 'active' WHERE tga.tutor_user_id = ?`, [userId]).catch(() => []),
        q(pool(), `SELECT DISTINCT COALESCE(NULLIF(c.class_key, ''), CAST(a.class_id AS CHAR)) AS ckey FROM teacher_class_assignments a LEFT JOIN classes c ON c.id = a.class_id OR c.class_key = a.class_id WHERE a.teacher_user_id = ?`, [userId]).catch(() => []),
      ]);
      const gids = grpRows.map((g) => String(g.group_id)).filter(Boolean);
      const ckeys = clsRows.map((r) => String(r.ckey || "")).filter(Boolean);
      const orParts = [`s.group_id IS NULL`];
      if (gids.length) {
        orParts.push(`s.group_id IN (${gids.map(() => "?").join(",")})`);
        params.push(...gids);
      }
      if (ckeys.length) {
        orParts.push(`s.class_key IN (${ckeys.map(() => "?").join(",")})`);
        params.push(...ckeys);
      }
      where.push(`(${orParts.join(" OR ")})`);
    } else {
      const groups = await q(
        pool(),
        `SELECT ug.group_id FROM user_groups ug
         JOIN career_groups g ON g.id = ug.group_id AND g.status = 'active'
         WHERE ug.user_id = ? AND ug.is_current = 1`,
        [userId]
      );
      const ids = groups.map((g) => String(g.group_id));
      where.push(`(s.group_id IS NULL ${ids.length ? `OR s.group_id IN (${ids.map(() => "?").join(",")})` : ""})`);
      params.push(...ids);
      if (onlyUpcoming) where.push(`s.ends_at >= NOW()`);
      const rawRows = await q(
        pool(),
        `SELECT s.*, g.name AS group_name FROM live_sessions s LEFT JOIN career_groups g ON g.id = s.group_id
         WHERE ${where.join(" AND ")} ORDER BY s.starts_at DESC LIMIT 1000`,
        params
      );
      const idSet = new Set(ids);
      const filtered = rawRows.filter((s) => {
        if (s.group_id) return true;
        const rooms = parseBreakoutRooms(s.breakout_rooms_json);
        const scopedGroups = rooms.map((rm) => rm.groupId).filter(Boolean) as string[];
        if (scopedGroups.length === 0) return true;
        return scopedGroups.some((gid) => idSet.has(String(gid)));
      });
      return filtered.reverse();
    }

    if (onlyUpcoming) where.push(`s.ends_at >= NOW()`);
    const rows = await q(
      pool(),
      `SELECT s.*, g.name AS group_name FROM live_sessions s LEFT JOIN career_groups g ON g.id = s.group_id
       WHERE ${where.join(" AND ")} ORDER BY s.starts_at DESC LIMIT 1000`,
      params
    );
    return rows.reverse();
  }

  async function isUserEnrolled(user: any): Promise<{ enrolled: boolean; onTrial: boolean; groupIds: Set<string> }> {
    const role = String(user.role || "student").toLowerCase();
    const isStaffRole = role === "admin" || role === "docente" || role === "teacher" || role === "tutor";
    if (isStaffRole) return { enrolled: true, onTrial: false, groupIds: new Set() };

    const gRows = await q(
      pool(),
      `SELECT ug.group_id FROM user_groups ug JOIN career_groups g ON g.id = ug.group_id AND g.status = 'active'
       WHERE ug.user_id = ? AND ug.is_current = 1`,
      [user.id]
    ).catch(() => []);
    const groupIds = new Set(gRows.map((g) => String(g.group_id)));
    const enrolled = groupIds.size > 0;

    const isDemoType = String(user.access_type || "full").toLowerCase() === "demo";
    const legacyTrial = isDemoType
      ? [{ 1: 1 }]
      : await q(
          pool(),
          `SELECT 1 FROM free_trial_accounts WHERE user_id = ? AND status IN ('active', 'finished', 'disabled') LIMIT 1`,
          [user.id]
        ).catch(() => []);
    const onTrial = isDemoType || legacyTrial.length > 0;
    return { enrolled, onTrial, groupIds };
  }

  app.get("/api/student/live/sessions", requireAuth, async (req, res) => {
    try {
      const user = (req as any).authUser;
      const role = String(user.role || "student").toLowerCase();
      const isStaffRole = role === "admin" || role === "docente" || role === "teacher" || role === "tutor";
      const rows = await mySessions(user);
      const mine = new Map((await q(pool(), `SELECT * FROM attendance_records WHERE user_id = ?`, [user.id])).map((r) => [r.session_id, r]));
      const { enrolled, onTrial, groupIds: myGroupIds } = await isUserEnrolled(user);
      const mayJoin = isStaffRole || (enrolled && !onTrial);
      const now = Date.now();
      const hideStudentAtt = role === "docente" || role === "teacher" || role === "tutor";
      const uEmailLow = String(user.email || "").trim().toLowerCase();
      const uNameLow = String(user.full_name || "").trim().toLowerCase();
      const sessions = rows.map((r) => {
        const st = effectiveStatus(r, now);
        const a = hideStudentAtt ? null : mine.get(r.id);
        const minsToStart = (new Date(r.starts_at).getTime() - now) / 60_000;
        const rooms = parseBreakoutRooms(r.breakout_rooms_json);
        let myBreakoutRoom: BreakoutRoomItem | null = null;
        if (rooms.length > 0) {
          if (role === "student") {
            myBreakoutRoom =
              rooms.find((rm) => rm.groupId && myGroupIds.has(String(rm.groupId))) ||
              (rooms.length === 1 && !rooms[0].groupId ? rooms[0] : null);
          } else if (role === "docente" || role === "teacher") {
            myBreakoutRoom =
              rooms.find(
                (rm) =>
                  (uEmailLow && rm.teacherEmail === uEmailLow) ||
                  (uNameLow && String(rm.teacherName || "").trim().toLowerCase() === uNameLow)
              ) || null;
          }
        }
        return {
          ...sessionOut(r, { showLink: mayJoin && st !== "cancelada" && st !== "finalizada", isStaff: isStaffRole, myBreakoutRoom }),
          linkRestricted: !mayJoin,
          soon: st === "programada" && minsToStart <= 60,
          attendance: a ? { status: a.status, seconds: Number(a.seconds_connected), percent: Number(a.percent) } : null,
        };
      });
      const finished = sessions.filter((s) => s.status === "finalizada");
      const justified = hideStudentAtt ? 0 : finished.filter((s) => s.attendance?.status === "justificado").length;
      const attended = hideStudentAtt ? 0 : finished.filter((s) => ["presente", "tardanza"].includes(s.attendance?.status || "")).length;
      const denom = hideStudentAtt ? 0 : finished.length - justified;
      res.json({
        success: true,
        sessions,
        summary: { finished: finished.length, attended, percent: denom > 0 ? Math.round((attended / denom) * 100) : null },
      });
    } catch (err) {
      console.error("[student/live]", err);
      res.status(500).json({ success: false, message: "No se pudieron cargar tus clases en vivo." });
    }
  });

  app.get("/api/student/live/notices", requireAuth, async (req, res) => {
    try {
      const user = (req as any).authUser;
      const role = String(user.role || "").toLowerCase();
      if (role === "docente" || role === "teacher") {
        return res.json({ success: true, notices: [] });
      }
      const mine = await mySessions(user);
      const ids = mine.map((m) => m.id);
      const notices = ids.length
        ? await q(
            pool(),
            `SELECT n.id, n.session_id, n.kind, n.message, n.created_at FROM live_notices n
             WHERE n.channel = 'inapp' AND n.session_id IN (${ids.map(() => "?").join(",")}) AND n.created_at >= DATE_SUB(NOW(), INTERVAL 7 DAY)
             ORDER BY n.created_at DESC LIMIT 20`,
            ids
          )
        : [];
      const soon = mine
        .filter((r) => {
          const st = effectiveStatus(r);
          const m = (new Date(r.starts_at).getTime() - Date.now()) / 60_000;
          return st === "programada" && m <= 60 && m > 0;
        })
        .map((r) => ({
          id: `soon-${r.id}`,
          sessionId: r.id,
          kind: "pronto",
          message: `Empieza pronto: ${r.title} — ${fmtLima(new Date(r.starts_at), { hour: "2-digit", minute: "2-digit" })}`,
          createdAt: new Date().toISOString(),
        }));
      res.json({
        success: true,
        notices: [
          ...soon,
          ...notices.map((n) => ({
            id: String(n.id),
            sessionId: n.session_id,
            kind: n.kind,
            message: n.message,
            createdAt: n.created_at,
          })),
        ],
      });
    } catch {
      res.status(500).json({ success: false, message: "No se pudieron cargar tus avisos." });
    }
  });

  app.get("/api/student/live/ranking", requireAuth, async (req, res) => {
    try {
      const user = (req as any).authUser;
      const role = String(user.role || "").toLowerCase();
      if (role === "docente" || role === "teacher" || role === "tutor") {
        return res.json({ success: true, published: false, ranking: [], mine: null });
      }
      const pub = await q(pool(), `SELECT setting_value FROM app_settings WHERE setting_key = 'ranking_published' LIMIT 1`).catch(() => []);
      if (pub[0]?.setting_value !== "1") return res.json({ success: true, published: false, ranking: [] });
      const ranking = await buildRanking({ scope: req.query.scope || "month" });
      res.json({
        success: true,
        published: true,
        ranking: ranking.slice(0, 10).map((r) => ({
          position: r.position,
          name: r.userId === String(user.id) ? `${shortName(r.name)} (tú)` : shortName(r.name),
          seconds: r.seconds,
          classes: r.classes,
          avgPercent: r.avgPercent,
        })),
        mine: ranking.find((r) => r.userId === String(user.id)) || null,
      });
    } catch {
      res.status(500).json({ success: false, message: "No se pudo cargar el ranking." });
    }
  });

  // POST /api/student/live/sessions/:id/sdk-signature - firma Meeting SDK para abrir Zoom embebido en la app web
  app.post("/api/student/live/sessions/:id/sdk-signature", requireAuth, async (req, res) => {
    try {
      const user = (req as any).authUser;
      const allowedSessions = await mySessions(user);
      const s = allowedSessions.find((x) => String(x.id) === String(req.params.id));
      if (!s) return res.status(404).json({ success: false, message: "Sesión no encontrada." });
      const role = normalizeRole(user.role);
      const st = effectiveStatus(s);
      if (role !== "admin" && (st === "cancelada" || st === "finalizada")) {
        return res.status(403).json({ success: false, message: "Esta sesión ya finalizó o fue cancelada." });
      }
      const isStaffRole = role === "admin" || role === "docente" || role === "tutor";
      if (!isStaffRole) {
        const nowMs = Date.now();
        const startMs = new Date(s.starts_at).getTime();
        const endMs = new Date(s.ends_at).getTime();
        if (nowMs < startMs - 30 * 60_000) {
          return res.status(403).json({ success: false, message: "La sala web se habilita 30 minutos antes del inicio de la clase." });
        }
        if (nowMs > endMs) {
          return res.status(403).json({ success: false, message: "Esta sesión ya finalizó." });
        }
      }
      const { enrolled, onTrial } = await isUserEnrolled(user);
      const mayJoin = isStaffRole || (enrolled && !onTrial);
      if (!mayJoin) {
        return res.status(403).json({ success: false, message: "Acceso solo para alumnos matriculados activos." });
      }

      const sdkScriptUrl = process.env.ZOOM_SDK_CDN_URL || "https://source.zoom.us/6.10.5/zoom-meeting-6.10.5.min.js";
      const meetingNumber = extractZoomMeetingNumber(s);
      if (!zoomSdkConfigured()) {
        return res.json({
          success: true,
          sdkConfigured: false,
          sdkScriptUrl,
          meetingNumber: isStaffRole ? meetingNumber : undefined,
          joinUrl: isStaffRole ? (s.zoom_join_url || null) : null,
          password: isStaffRole ? (s.zoom_password || "") : "",
          message: "El reproductor embebido de Zoom ya está listo; faltan las credenciales ZOOM_SDK_KEY y ZOOM_SDK_SECRET en el servidor.",
        });
      }
      if (!meetingNumber) {
        return res.status(400).json({ success: false, message: "Esta sesión aún no tiene un ID de reunión Zoom válido." });
      }
      const isHostCapable = String(user?.role || "").toLowerCase() === "admin";
      const cfg = zoomCfg();
      const signature = buildZoomSdkSignature({
        sdkKey: cfg.sdkKey,
        sdkSecret: cfg.sdkSecret,
        meetingNumber,
        role: isHostCapable ? 1 : 0,
      });
      res.json({
        success: true,
        sdkConfigured: true,
        sdkScriptUrl,
        sdkKey: cfg.sdkKey,
        signature,
        meetingNumber,
        password: s.zoom_password || "",
        userName: user.full_name || (isHostCapable ? "Administrador" : role === "docente" ? "Profesor (Coanfitrión)" : role === "tutor" ? "Tutor" : "Estudiante"),
        userEmail: user.email || "",
        joinUrl: isStaffRole ? (s.zoom_join_url || null) : null,
        canHost: isHostCapable,
        isStaff: isStaffRole,
        userRole: role,
      });
    } catch (err) {
      console.error("[live/sdk-signature]", err);
      res.status(500).json({ success: false, message: "No se pudo generar el acceso embebido de Zoom." });
    }
  });

  // POST /api/student/live/sessions/:id/host-start - enlace fresco start_url de anfitrión (solo Administrador)
  app.post("/api/student/live/sessions/:id/host-start", requireAuth, async (req, res) => {
    try {
      const user = (req as any).authUser;
      const role = String(user?.role || "").toLowerCase();
      if (role !== "admin") {
        return res.status(403).json({
          success: false,
          message: "Solo el administrador puede iniciar la reunión principal como anfitrión; los profesores ingresan como coanfitriones.",
        });
      }
      const allowedSessions = await mySessions(user);
      const s = allowedSessions.find((x) => String(x.id) === String(req.params.id));
      if (!s) return res.status(404).json({ success: false, message: "Sesión no encontrada." });
      if (!zoomConfigured()) {
        return res.status(400).json({ success: false, message: "Zoom Server-to-Server aún no está configurado en el servidor." });
      }
      const meetingNumber = extractZoomMeetingNumber(s);
      if (!meetingNumber) {
        return res.status(400).json({ success: false, message: "Esta clase no tiene una reunión de Zoom vinculada todavía." });
      }
      let m: any;
      try {
        m = await zoom.get(meetingNumber);
      } catch (zErr: any) {
        const msg = String(zErr?.message || "");
        if (/404|not exist|does not exist|not found/i.test(msg)) {
          return res.status(400).json({
            success: false,
            message: "Esta reunión no pertenece a la cuenta Zoom de la academia o ya no existe. Únete con el enlace directo de Zoom.",
          });
        }
        throw zErr;
      }
      if (!m?.start_url) {
        return res.status(502).json({ success: false, message: "Zoom no devolvió un enlace de inicio para esta reunión." });
      }
      audit(req, "live.host_start", "live_sessions", s.id, { meetingNumber });
      res.json({ success: true, startUrl: String(m.start_url) });
    } catch (err: any) {
      console.error("[live/host-start]", err);
      res.status(500).json({ success: false, message: err?.message || "No se pudo obtener el enlace de anfitrión en Zoom." });
    }
  });

  // ===================== WEBHOOK DE ZOOM =====================
  const seenWebhooks = new Map<string, number>();
  const importing = new Set<string>();

  setInterval(async () => {
    if (!zoomConfigured()) return;
    try {
      const pending = await q(
        pool(),
        `SELECT * FROM live_sessions
          WHERE cancelled = 0 AND zoom_meeting_id IS NOT NULL AND participants_synced_at IS NULL
            AND ends_at BETWEEN DATE_SUB(NOW(), INTERVAL 24 HOUR) AND DATE_SUB(NOW(), INTERVAL 2 MINUTE)
          ORDER BY ends_at DESC LIMIT 5`
      ).catch(() => []);
      for (const s of pending) {
        if (importing.has(s.id)) continue;
        importing.add(s.id);
        try {
          await importParticipants(s, null);
          await pool().execute(`UPDATE live_sessions SET sync_status = 'sincronizada' WHERE id = ?`, [s.id]);
        } catch (e: any) {
          await syncLog(pool(), s.id, "auto_sweep", false, e?.message || "error").catch(() => {});
        } finally {
          importing.delete(s.id);
        }
      }
    } catch { /* noop */ }
  }, 5 * 60_000).unref();

  app.post("/api/zoom/webhook", async (req, res) => {
    const secret = process.env.ZOOM_WEBHOOK_SECRET || "";
    if (!secret) return res.status(404).json({ success: false });
    const raw: string = Buffer.isBuffer(req.body) ? req.body.toString("utf8") : typeof req.body === "string" ? req.body : "";
    const ts = String(req.headers["x-zm-request-timestamp"] || "");
    const sig = String(req.headers["x-zm-signature"] || "");
    const expected = "v0=" + crypto.createHmac("sha256", secret).update(`v0:${ts}:${raw}`).digest("hex");
    const a = Buffer.from(sig);
    const b = Buffer.from(expected);
    if (!raw || !/^\d+$/.test(ts) || a.length !== b.length || !crypto.timingSafeEqual(a, b) || Math.abs(Date.now() / 1000 - Number(ts)) > 300) {
      return res.status(401).json({ success: false });
    }
    const now = Date.now();
    for (const [k, t] of seenWebhooks) if (now - t > 10 * 60_000) seenWebhooks.delete(k);
    if (seenWebhooks.has(sig)) return res.json({ success: true, duplicate: true });
    seenWebhooks.set(sig, now);
    let body: any = {};
    try {
      body = JSON.parse(raw);
    } catch {
      return res.status(400).json({ success: false });
    }
    if (body.event === "endpoint.url_validation") {
      const plain = String(body.payload?.plainToken || "");
      const enc = crypto.createHmac("sha256", secret).update(plain).digest("hex");
      return res.json({ plainToken: plain, encryptedToken: enc });
    }
    res.json({ success: true });
    try {
      if (body.event === "meeting.ended") {
        const mid = String(body.payload?.object?.id || "");
        const rows = await q(pool(), `SELECT * FROM live_sessions WHERE zoom_meeting_id = ? LIMIT 1`, [mid]);
        if (rows[0] && !importing.has(rows[0].id)) {
          importing.add(rows[0].id);
          try {
            await new Promise((r) => setTimeout(r, 60_000));
            try {
              await importParticipants(rows[0], null);
              await pool().execute(`UPDATE live_sessions SET sync_status = 'sincronizada' WHERE id = ?`, [rows[0].id]);
            } catch (e: any) {
              await syncLog(pool(), rows[0].id, "webhook", false, e?.message || "error");
            }
          } finally {
            importing.delete(rows[0].id);
          }
        }
      }
    } catch { /* ya se respondió 200 */ }
  });
}
