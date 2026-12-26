import { authHeaders } from "./api";

export type LiveStatus = "programada" | "en_vivo" | "finalizada" | "cancelada";
export type AttStatus = "presente" | "ausente" | "tardanza" | "justificado";

export interface BreakoutRoomConfig {
  roomNumber: number;
  name: string;
  classKey?: string | null;
  groupId?: string | null;
  teacherName?: string | null;
  teacherEmail?: string | null;
}

export interface LiveSession {
  id: string;
  title: string;
  classKey: string | null;
  moduleName: string | null;
  groupId: string | null;
  groupName: string | null;
  teacherName: string | null;
  teacherEmail?: string | null;
  startsAt: string;
  endsAt: string;
  durationMin: number;
  status: LiveStatus;
  zoomJoinUrl: string | null;
  zoomPassword: string | null;
  zoomMeetingId?: string | null;
  breakoutRoomsCount?: number;
  breakoutRooms?: BreakoutRoomConfig[];
  myBreakoutRoom?: BreakoutRoomConfig | null;
  /** true si el alumno aún no está matriculado o está en demo: no recibe acceso. */
  linkRestricted?: boolean;
  syncStatus?: "sin_configurar" | "sincronizada" | "error";
  syncError?: string | null;
  participantsSyncedAt?: string | null;
  soon?: boolean;
  attendance?: { status: AttStatus; seconds: number; percent: number } | null;
}

export interface LiveInput {
  title: string;
  startsAt: string;
  durationMin: number;
  groupId?: string | null;
  moduleName?: string;
  teacherName?: string;
  teacherEmail?: string;
  zoomPassword?: string;
  zoomMeetingId?: string;
  zoomJoinUrl?: string;
  classKey?: string;
  breakoutRoomsCount?: number;
  breakoutRooms?: BreakoutRoomConfig[];
}

export interface RosterRow {
  userId: string;
  name: string;
  email: string;
  status: AttStatus | null;
  source: string | null;
  note: string;
  seconds: number;
  percent: number;
  joins: number;
  disconnections: number;
  reconnectSeconds: number;
  firstJoin: string | null;
  lastLeave: string | null;
}

export interface Rules {
  minPercent: number;
  minMinutes: number;
  lateToleranceMin: number;
  maxGapMin: number;
  lateIsPresent: boolean;
}

export interface RankRow {
  position: number;
  userId?: string;
  name: string;
  seconds: number;
  classes: number;
  avgPercent: number;
}

const TOKEN_STORAGE_KEY = "aula_token";

function storedToken(): string | null {
  try {
    return localStorage.getItem(TOKEN_STORAGE_KEY);
  } catch {
    return null;
  }
}

export async function liveApiFetch(url: string, init: RequestInit = {}): Promise<Response> {
  const token = storedToken();
  const headers: Record<string, string> = {
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...((init.headers as Record<string, string>) || {}),
  };
  return fetch(url, { ...init, headers });
}

async function req<T>(path: string, options: RequestInit = {}): Promise<T> {
  const token = storedToken();
  const isGet = !options.method || options.method.toUpperCase() === "GET";
  const sep = path.includes("?") ? "&" : "?";
  const cacheBust = isGet ? `${sep}_t=${Date.now()}` : "";
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...((options.headers as Record<string, string>) || {}),
  };
  const res = await fetch(`/api${path}${cacheBust}`, { ...options, headers });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || data.success === false) {
    const err: any = new Error(data.message || "Ocurrió un error inesperado.");
    err.status = res.status;
    err.code = data.code;
    throw err;
  }
  return data as T;
}

const t = (token: string) => ({ headers: authHeaders(token) });
const json = (token: string, method: string, body?: unknown) => ({
  method,
  headers: authHeaders(token),
  body: body === undefined ? undefined : JSON.stringify(body),
});

const withQuery = (path: string, q: Record<string, string>) => {
  const p = new URLSearchParams();
  Object.entries(q).forEach(([k, v]) => {
    if (v) p.set(k, v);
  });
  const qs = p.toString();
  return qs ? `${path}?${qs}` : path;
};

export const liveApi = {
  liveSessions: (token: string) =>
    req<{ sessions: LiveSession[]; summary: { finished: number; attended: number; percent: number | null } }>(
      "/student/live/sessions",
      t(token)
    ),
  liveNotices: (token: string) =>
    req<{ notices: Array<{ id: string; sessionId: string; kind: string; message: string; createdAt: string }> }>(
      "/student/live/notices",
      t(token)
    ),
  liveRankingStudent: (token: string, scope = "month") =>
    req<{ published: boolean; ranking: RankRow[]; mine: RankRow | null }>(`/student/live/ranking?scope=${scope}`, t(token)),
  liveSdkSignature: (token: string, sessionId: string) =>
    req<{
      success: boolean;
      sdkConfigured: boolean;
      sdkScriptUrl?: string;
      sdkKey?: string;
      signature?: string;
      meetingNumber?: string;
      password?: string;
      userName?: string;
      userEmail?: string;
      joinUrl?: string | null;
      canHost?: boolean;
      isStaff?: boolean;
      userRole?: string;
      message?: string;
    }>(`/student/live/sessions/${encodeURIComponent(sessionId)}/sdk-signature`, json(token, "POST", {})),
  liveHostStart: (token: string, sessionId: string) =>
    req<{ success: boolean; startUrl: string }>(
      `/student/live/sessions/${encodeURIComponent(sessionId)}/host-start`,
      json(token, "POST", {})
    ),

  zoomStatus: (token: string) =>
    req<{ configured: boolean; sdkConfigured?: boolean; host: string; webhook: boolean; webhookUrl?: string | null }>(
      "/admin/live/zoom-status",
      t(token)
    ),
  zoomTest: (token: string) =>
    req<{
      ok: boolean;
      step: "credenciales" | "oauth" | "cuenta";
      message: string;
      account?: { email: string | null; name: string | null; type: number | null; timezone: string | null };
    }>("/admin/live/zoom-test", json(token, "POST", {})),
  adminLiveSessions: (token: string, q: Record<string, string> = {}) =>
    req<{ sessions: LiveSession[] }>(withQuery("/admin/live/sessions", q), t(token)),
  adminLiveCreate: (token: string, b: LiveInput) =>
    req<{ session: LiveSession; zoom: { ok: boolean; message: string } }>("/admin/live/sessions", json(token, "POST", b)),
  adminLiveUpdate: (token: string, id: string, b: LiveInput) =>
    req<{ session: LiveSession; zoom: { ok: boolean; message: string } }>(
      `/admin/live/sessions/${encodeURIComponent(id)}`,
      json(token, "PUT", b)
    ),
  adminLiveCancel: (token: string, id: string) =>
    req<{ zoom: { ok: boolean; message: string } }>(`/admin/live/sessions/${encodeURIComponent(id)}/cancel`, json(token, "POST", {})),
  adminLiveSync: (token: string, id: string) =>
    req<{ zoom: { ok: boolean; message: string }; session: LiveSession }>(
      `/admin/live/sessions/${encodeURIComponent(id)}/sync`,
      json(token, "POST", {})
    ),
  adminSyncLog: (token: string, errorsOnly = false) =>
    req<{
      log: Array<{ id: string; sessionId: string | null; title: string | null; action: string; ok: boolean; message: string; createdAt: string }>;
    }>(`/admin/live/sync-log${errorsOnly ? "?errorsOnly=1" : ""}`, t(token)),
  adminRules: (token: string) =>
    req<{ rules: Rules; rankingPublished: boolean; defaultBreakoutRooms?: number }>("/admin/live/rules", t(token)),
  adminSaveRules: (token: string, rules: Rules, rankingPublished: boolean, defaultBreakoutRooms?: number) =>
    req<{ rules: Rules }>(
      "/admin/live/rules",
      json(token, "PUT", {
        rules,
        rankingPublished,
        ...(defaultBreakoutRooms !== undefined ? { defaultBreakoutRooms } : {}),
      })
    ),
  adminAttendance: (token: string, id: string) =>
    req<{
      session: LiveSession;
      students: RosterRow[];
      unidentified: Array<{ id: string; name: string; email: string | null; joinTime: string; leaveTime: string; durationSec: number }>;
      stats: {
        enrolled: number;
        presente: number;
        ausente: number;
        tardanza: number;
        justificado: number;
        sinRegistrar: number;
        attendancePercent: number;
        avgSeconds: number;
        unidentified: number;
      };
    }>(`/admin/live/sessions/${encodeURIComponent(id)}/attendance`, t(token)),
  adminSaveAttendance: (token: string, id: string, items: Array<{ userId: string; status: AttStatus; note?: string }>) =>
    req<{ saved: number }>(`/admin/live/sessions/${encodeURIComponent(id)}/attendance`, json(token, "PUT", { items })),
  adminAttendanceLog: (token: string, id: string) =>
    req<{ log: Array<{ student: string; oldStatus: string | null; newStatus: string; source: string; note: string | null; by: string | null; at: string }> }>(
      `/admin/live/sessions/${encodeURIComponent(id)}/attendance-log`,
      t(token)
    ),
  adminZoomImport: (token: string, id: string) =>
    req<{ total: number; added: number; applied: number; skippedManual: number }>(
      `/admin/live/sessions/${encodeURIComponent(id)}/zoom-import`,
      json(token, "POST", {})
    ),
  adminLinkParticipant: (token: string, pid: string, userId: string) =>
    req<{ applied: number }>(`/admin/live/participants/${encodeURIComponent(pid)}/link`, json(token, "POST", { userId })),
  adminLiveDashboard: (token: string, q: Record<string, string> = {}) =>
    req<{
      totals: {
        enrolled: number;
        records: number;
        presente: number;
        ausente: number;
        tardanza: number;
        justificado: number;
        attendancePercent: number;
        avgSeconds: number;
        unidentified: number;
        pendingSync: number;
      };
    }>(withQuery("/admin/live/dashboard", q), t(token)),
  adminLiveRanking: (token: string, q: Record<string, string> = {}) =>
    req<{ ranking: RankRow[] }>(withQuery("/admin/live/ranking", q), t(token)),
  adminGroups: (token: string) => req<{ groups: Array<{ id: string; name: string }> }>("/admin/groups", t(token)),

  async downloadAttendanceCsv(token: string, q: Record<string, string> = {}) {
    const res = await liveApiFetch(withQuery("/api/admin/live/attendance.csv", q), { headers: authHeaders(token) });
    if (!res.ok) throw new Error("No se pudo exportar el archivo.");
    const url = URL.createObjectURL(await res.blob());
    const a = document.createElement("a");
    a.href = url;
    a.download = "asistencia-cayces.csv";
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  },
  async downloadBreakoutCsv(token: string, sessionId: string) {
    const res = await liveApiFetch(`/api/admin/live/sessions/${encodeURIComponent(sessionId)}/breakout-rooms.csv`, {
      headers: authHeaders(token),
    });
    if (!res.ok) throw new Error("No se pudo exportar las salas pequeñas.");
    const url = URL.createObjectURL(await res.blob());
    const a = document.createElement("a");
    a.href = url;
    a.download = `salas-zoom-${sessionId.slice(0, 8)}.csv`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  },
};
