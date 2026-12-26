import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  Bell,
  CalendarDays,
  CheckCircle2,
  Clock,
  ExternalLink,
  History,
  KeyRound,
  Layers,
  Loader2,
  Radio,
  ShieldCheck,
  Timer,
  Trophy,
  User,
  UserCheck,
  Users,
  Video,
  X,
} from "lucide-react";
import { liveApi, LiveSession, RankRow } from "../lib/liveApi";

const TZ = "America/Lima";
const hhmm = (iso: string) =>
  new Date(iso).toLocaleTimeString("es-PE", { hour: "2-digit", minute: "2-digit", timeZone: TZ });
const longDate = (iso: string) => {
  const s = new Date(iso).toLocaleDateString("es-PE", { weekday: "long", day: "numeric", month: "long", timeZone: TZ });
  return s[0].toUpperCase() + s.slice(1);
};
const dayNum = (iso: string) => new Date(iso).toLocaleDateString("es-PE", { day: "numeric", timeZone: TZ });
const monShort = (iso: string) =>
  new Date(iso).toLocaleDateString("es-PE", { month: "short", timeZone: TZ }).replace(".", "");
const mins = (s: number) =>
  s >= 3600 ? `${Math.floor(s / 3600)} h ${Math.round((s % 3600) / 60)} min` : `${Math.round(s / 60)} min`;

const ATT: Record<string, { label: string; cls: string }> = {
  presente: { label: "Presente", cls: "bg-emerald-100 text-emerald-800 border-emerald-200" },
  tardanza: { label: "Tardanza", cls: "bg-amber-100 text-amber-800 border-amber-200" },
  ausente: { label: "Ausente", cls: "bg-red-100 text-red-700 border-red-200" },
  justificado: { label: "Justificado", cls: "bg-sky-100 text-sky-800 border-sky-200" },
};

const STATUS: Record<string, { label: string; cls: string }> = {
  programada: { label: "Programada", cls: "bg-cyan-50 text-[#0a8fa8] border-cyan-200" },
  en_vivo: { label: "EN VIVO", cls: "bg-red-600 text-white border-red-600" },
  finalizada: { label: "Finalizada", cls: "bg-slate-100 text-slate-600 border-slate-200" },
  cancelada: { label: "Cancelada", cls: "bg-amber-50 text-amber-800 border-amber-200" },
};

function useNow(ms = 1000) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), ms);
    return () => window.clearInterval(id);
  }, [ms]);
  return now;
}

const Countdown: React.FC<{ to: string }> = ({ to }) => {
  const now = useNow();
  let s = Math.max(0, Math.floor((new Date(to).getTime() - now) / 1000));
  const d = Math.floor(s / 86400);
  s -= d * 86400;
  const h = Math.floor(s / 3600);
  s -= h * 3600;
  const m = Math.floor(s / 60);
  s -= m * 60;
  const cell = (v: number, l: string) => (
    <span className="flex flex-col items-center justify-center min-w-[60px] rounded-2xl bg-white/12 border border-white/20 px-2.5 py-2 leading-none">
      <b className="text-xl sm:text-2xl font-black tabular-nums">{String(v).padStart(2, "0")}</b>
      <small className="mt-1 text-[10px] font-bold uppercase tracking-wider opacity-80">{l}</small>
    </span>
  );
  return (
    <div className="mt-4 flex flex-wrap gap-2.5" aria-label="Tiempo para el inicio">
      {cell(d, "días")}
      {cell(h, "horas")}
      {cell(m, "min")}
      {cell(s, "seg")}
    </div>
  );
};

const JoinButton: React.FC<{
  s: LiveSession;
  big?: boolean;
  canHostStart?: boolean;
  isStaff?: boolean;
  hostLoadingId?: string | null;
  onHostStart?: (s: LiveSession) => void;
  onOpenEmbedded?: (s: LiveSession) => void;
}> = ({ s, big, canHostStart, isStaff, hostLoadingId, onHostStart, onOpenEmbedded }) => {
  const open = s.status === "programada" || s.status === "en_vivo";
  if (!open) return null;
  if (s.linkRestricted) {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-xl bg-amber-50 border border-amber-200 px-3 py-1.5 text-xs font-bold text-amber-800">
        <Clock className="h-3.5 w-3.5" />
        Solo para alumnos matriculados
      </span>
    );
  }
  if (!s.zoomJoinUrl && !s.zoomMeetingId) {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-xl bg-slate-100 px-3 py-1.5 text-xs font-semibold text-slate-600">
        <Clock className="h-3.5 w-3.5" />
        Enlace pendiente
      </span>
    );
  }
  const startingHost = hostLoadingId === s.id;
  const isLive = s.status === "en_vivo";
  return (
    <div className="flex flex-wrap items-center gap-2" onClick={(e) => e.stopPropagation()}>
      {canHostStart && onHostStart && (
        <button
          type="button"
          disabled={startingHost}
          className={`inline-flex items-center justify-center gap-2 rounded-xl font-extrabold shadow-md transition cursor-pointer ${
            big ? "px-4 py-2.5 text-xs sm:text-sm" : "px-3 py-1.5 text-xs"
          } bg-white text-[#174063] hover:bg-cyan-50 disabled:opacity-60`}
          onClick={() => onHostStart(s)}
          title="Abre Zoom Desktop directamente como anfitrión principal"
        >
          {startingHost ? <Loader2 className="h-4 w-4 animate-spin" /> : <Video className="h-4 w-4" />}
          {startingHost ? "Abriendo Zoom…" : "Iniciar como anfitrión (Admin)"}
        </button>
      )}
      {onOpenEmbedded && (
        <button
          type="button"
          className={`inline-flex items-center justify-center gap-2 rounded-xl font-extrabold shadow-md transition cursor-pointer ${
            big ? "px-5 py-2.5 text-xs sm:text-sm" : "px-3.5 py-2 text-xs"
          } ${
            isLive
              ? "bg-red-600 text-white hover:bg-red-500 ring-2 ring-red-300/60"
              : "bg-gradient-to-r from-[#174063] to-[#0a8fa8] text-white hover:brightness-110"
          }`}
          onClick={() => onOpenEmbedded(s)}
        >
          <Video className="h-4 w-4" />
          {isLive ? "Entrar al Zoom (Sala web)" : "Abrir sala web"}
        </button>
      )}
      {isStaff && s.zoomJoinUrl && (
        <a
          className={`inline-flex items-center justify-center gap-1.5 rounded-xl border border-white/30 bg-white/15 font-bold text-white hover:bg-white/25 transition ${
            big ? "px-3.5 py-2.5 text-xs" : "px-3 py-1.5 text-xs"
          }`}
          href={s.zoomJoinUrl}
          target="_blank"
          rel="noopener noreferrer"
          title="Abrir en aplicación externa de Zoom"
        >
          <ExternalLink className="h-3.5 w-3.5" />
          App Zoom
        </a>
      )}
    </div>
  );
};

export const ClasesEnVivoView: React.FC<{ token: string; userRole?: string }> = ({ token, userRole }) => {
  const isStaffRole = userRole === "admin" || userRole === "docente" || userRole === "teacher" || userRole === "tutor";
  const canHostStart = userRole === "admin";
  const [data, setData] = useState<Awaited<ReturnType<typeof liveApi.liveSessions>> | null>(null);
  const [notices, setNotices] = useState<Array<{ id: string; kind: string; message: string; createdAt?: string }>>([]);
  const [rank, setRank] = useState<{ published: boolean; ranking: RankRow[]; mine: RankRow | null } | null>(null);
  const [tab, setTab] = useState<"proximas" | "historial">("proximas");
  const [sel, setSel] = useState<LiveSession | null>(null);
  const [hostLoadingId, setHostLoadingId] = useState<string | null>(null);
  const [hostErr, setHostErr] = useState("");
  const [hostManualLink, setHostManualLink] = useState<string | null>(null);
  const [error, setError] = useState("");

  const openClientRoom = useCallback((s: LiveSession) => {
    window.location.assign(`/zoom-sala?sessionId=${encodeURIComponent(s.id)}&title=${encodeURIComponent(s.title)}`);
  }, []);

  const handleHostStart = async (s: LiveSession) => {
    if (hostLoadingId) return;
    setHostLoadingId(s.id);
    setHostErr("");
    setHostManualLink(null);
    try {
      const r = await liveApi.liveHostStart(token, s.id);
      if (r.startUrl) {
        const w = window.open(r.startUrl, "_blank", "noopener,noreferrer");
        if (!w) setHostManualLink(r.startUrl);
      }
    } catch (e: any) {
      setHostErr(e?.message || "No se pudo obtener el enlace de anfitrión en Zoom.");
    } finally {
      setHostLoadingId(null);
    }
  };

  const load = useCallback(() => {
    liveApi
      .liveSessions(token)
      .then((r) => {
        setData(r);
        setError("");
      })
      .catch((e) => setError(e?.message || "No se pudieron cargar tus clases en vivo."));
    liveApi.liveNotices(token).then((r) => setNotices(r.notices)).catch(() => {});
    if (!isStaffRole) {
      liveApi.liveRankingStudent(token).then(setRank).catch(() => {});
    }
  }, [token, isStaffRole]);

  useEffect(() => {
    load();
    const id = setInterval(load, 60_000);
    return () => clearInterval(id);
  }, [load]);

  useEffect(() => {
    if (!sel) return;
    const k = (e: KeyboardEvent) => e.key === "Escape" && setSel(null);
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, [sel]);

  const sessions = data?.sessions || [];
  const live = useMemo(() => sessions.filter((s) => s.status === "en_vivo"), [sessions]);
  const upcoming = useMemo(
    () => sessions.filter((s) => s.status === "programada").sort((a, b) => a.startsAt.localeCompare(b.startsAt)),
    [sessions]
  );
  const history = useMemo(
    () =>
      sessions
        .filter((s) => s.status === "finalizada" || s.status === "cancelada")
        .sort((a, b) => b.startsAt.localeCompare(a.startsAt)),
    [sessions]
  );
  const connected = useMemo(() => sessions.reduce((n, s) => n + (s.attendance?.seconds || 0), 0), [sessions]);
  const next = upcoming[0] || null;

  if (error && !data) {
    return (
      <div className="max-w-4xl mx-auto rounded-3xl bg-white border border-slate-200 p-10 text-center space-y-3 shadow-sm">
        <Radio className="h-10 w-10 text-slate-300 mx-auto" />
        <h2 className="text-lg font-extrabold text-[#174063]">No pudimos cargar tus clases en vivo</h2>
        <p className="text-sm text-slate-500">{error}</p>
        <button type="button" onClick={load} className="rounded-xl bg-[#174063] px-4 py-2 text-xs font-bold text-white cursor-pointer">
          Reintentar
        </button>
      </div>
    );
  }
  if (!data) {
    return (
      <div className="flex justify-center py-24 text-slate-400">
        <Loader2 className="h-7 w-7 animate-spin" />
      </div>
    );
  }

  const summary = data.summary;
  const featured = live[0] || next;
  const hasLiveNow = live.length > 0;

  const card = (s: LiveSession) => {
    const isSessionLive = s.status === "en_vivo";
    const st = s.soon && s.status === "programada" ? { label: "Comienza pronto", cls: "bg-emerald-50 text-emerald-700 border-emerald-200" } : STATUS[s.status];
    const att = s.attendance ? ATT[s.attendance.status] : null;
    return (
      <article
        key={s.id}
        onClick={() => setSel(s)}
        role="button"
        tabIndex={0}
        onKeyDown={(e) => e.key === "Enter" && setSel(s)}
        className={`flex flex-wrap sm:flex-nowrap items-center gap-4 rounded-2xl border bg-white p-4 shadow-sm transition hover:-translate-y-0.5 hover:shadow-md cursor-pointer ${
          isSessionLive ? "border-red-400 ring-2 ring-red-100" : "border-slate-200"
        } ${s.status === "cancelada" ? "opacity-70" : ""}`}
      >
        <div
          className={`flex h-16 w-14 shrink-0 flex-col items-center justify-center rounded-2xl leading-none ${
            isSessionLive
              ? "bg-red-50 text-red-700 border border-red-200"
              : s.status === "finalizada"
                ? "bg-slate-100 text-slate-500"
                : "bg-cyan-50 text-[#0a8fa8]"
          }`}
        >
          <b className="text-xl font-black">{dayNum(s.startsAt)}</b>
          <small className="mt-1 text-[10px] font-bold uppercase">{monShort(s.startsAt)}</small>
        </div>

        <div className="min-w-0 flex-1 space-y-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <span className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-extrabold ${st.cls}`}>
              {isSessionLive && <span className="h-2 w-2 rounded-full bg-white animate-ping" />}
              {st.label}
            </span>
            {s.groupName && (
              <span className="inline-flex items-center gap-1 text-xs font-semibold text-slate-500">
                <Users className="h-3.5 w-3.5" />
                {s.groupName}
              </span>
            )}
          </div>
          <h3 className="text-sm sm:text-base font-extrabold text-[#174063] truncate">{s.title}</h3>
          <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-500">
            <span className="inline-flex items-center gap-1">
              <Clock className="h-3.5 w-3.5" />
              {hhmm(s.startsAt)} – {hhmm(s.endsAt)} · {s.durationMin} min
            </span>
            <span className="inline-flex items-center gap-1">
              <User className="h-3.5 w-3.5" />
              {s.teacherName || "Docente por confirmar"}
            </span>
            {s.moduleName && (
              <span className="inline-flex items-center gap-1">
                <Layers className="h-3.5 w-3.5" />
                {s.moduleName}
              </span>
            )}
            {s.myBreakoutRoom && (
              <span className="inline-flex items-center gap-1 text-[#0a8fa8] font-semibold">
                <Users className="h-3.5 w-3.5" />
                Sala pequeña: {s.myBreakoutRoom.name}
              </span>
            )}
          </div>
          {!isStaffRole && tab === "historial" && s.status === "finalizada" && (
            <div className="flex flex-wrap items-center gap-2 pt-1">
              {att ? (
                <>
                  <span className={`rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${att.cls}`}>{att.label}</span>
                  {s.attendance!.seconds > 0 && (
                    <span className="text-xs text-slate-500 font-semibold">
                      {mins(s.attendance!.seconds)} · {s.attendance!.percent}%
                    </span>
                  )}
                </>
              ) : (
                <span className="text-xs text-slate-400">Asistencia aún sin registrar</span>
              )}
            </div>
          )}
        </div>

        <div className="w-full sm:w-auto shrink-0">
          <JoinButton
            s={s}
            canHostStart={canHostStart}
            isStaff={isStaffRole}
            hostLoadingId={hostLoadingId}
            onHostStart={handleHostStart}
            onOpenEmbedded={openClientRoom}
          />
        </div>
      </article>
    );
  };

  const list = tab === "proximas" ? [...live, ...upcoming] : history;

  return (
    <div className="max-w-[1380px] mx-auto space-y-5 pb-28">
      {/* Banner Hero Superior */}
      <section className="relative overflow-hidden rounded-3xl p-6 sm:p-8 text-white shadow-xl bg-gradient-to-r from-[#0f2e48] via-[#174063] to-[#0a8fa8]">
        <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_250px] items-center">
          <div>
            <span
              className={`inline-flex items-center gap-2 rounded-full px-3.5 py-1 text-xs font-black uppercase tracking-wider border ${
                hasLiveNow
                  ? "bg-red-600 border-red-400 text-white shadow-md shadow-red-900/30"
                  : "bg-white/15 border-white/25 text-cyan-100"
              }`}
            >
              {hasLiveNow ? (
                <>
                  <span className="h-2.5 w-2.5 rounded-full bg-white animate-ping" />
                  ZOOM EN VIVO AHORA
                </>
              ) : (
                <>
                  <Radio className="h-3.5 w-3.5" />
                  Clases en vivo (Zoom)
                </>
              )}
            </span>

            {featured ? (
              <>
                <h1 className="mt-3 text-2xl sm:text-3xl font-black tracking-tight">{featured.title}</h1>
                <div className="mt-3 flex flex-wrap gap-2 text-xs font-semibold">
                  <span className="inline-flex items-center gap-1.5 rounded-xl bg-black/20 px-3 py-1.5">
                    <CalendarDays className="h-3.5 w-3.5" />
                    {longDate(featured.startsAt)}
                  </span>
                  <span className="inline-flex items-center gap-1.5 rounded-xl bg-black/20 px-3 py-1.5">
                    <Clock className="h-3.5 w-3.5" />
                    {hhmm(featured.startsAt)} – {hhmm(featured.endsAt)} (Lima)
                  </span>
                  <span className="inline-flex items-center gap-1.5 rounded-xl bg-black/20 px-3 py-1.5">
                    <User className="h-3.5 w-3.5" />
                    {featured.teacherName || "Docente por confirmar"}
                  </span>
                  {featured.groupName && (
                    <span className="inline-flex items-center gap-1.5 rounded-xl bg-black/20 px-3 py-1.5">
                      <Users className="h-3.5 w-3.5" />
                      {featured.groupName}
                    </span>
                  )}
                </div>
                {featured.status === "programada" && <Countdown to={featured.startsAt} />}
                <div className="mt-5 flex flex-wrap items-center gap-3">
                  <JoinButton
                    s={featured}
                    big
                    canHostStart={canHostStart}
                    isStaff={isStaffRole}
                    hostLoadingId={hostLoadingId}
                    onHostStart={handleHostStart}
                    onOpenEmbedded={openClientRoom}
                  />
                  <button
                    type="button"
                    onClick={() => setSel(featured)}
                    className="rounded-xl border border-white/30 bg-white/10 px-4 py-2.5 text-xs font-bold text-white hover:bg-white/20 cursor-pointer"
                  >
                    Ver detalles
                  </button>
                </div>
              </>
            ) : (
              <>
                <h1 className="mt-3 text-2xl sm:text-3xl font-black tracking-tight">No hay clases en vivo programadas</h1>
                <p className="mt-2 max-w-xl text-sm text-white/85">
                  Cuando la academia programe una clase Zoom para tu grupo aparecerá aquí para ingresar directamente dentro de CAYCES HUB.
                </p>
              </>
            )}
          </div>

          <aside className="flex flex-col items-center justify-center rounded-2xl bg-white/12 border border-white/20 p-5 text-center backdrop-blur-xs">
            {isStaffRole ? (
              <>
                <div className="flex h-20 w-20 items-center justify-center rounded-full bg-white/15 text-3xl font-black">
                  {live.length + upcoming.length}
                </div>
                <b className="mt-2 text-sm font-extrabold">Sesiones programadas</b>
                <small className="text-xs text-white/80">
                  {hasLiveNow ? `${live.length} clase en vivo ahora` : "Listas para dictar en Zoom"}
                </small>
              </>
            ) : (
              <>
                <div className="flex h-24 w-24 items-center justify-center rounded-full border-4 border-white/30 bg-black/15 text-2xl font-black">
                  {summary.percent === null ? "—" : `${summary.percent}%`}
                </div>
                <b className="mt-2 text-sm font-extrabold">Tu asistencia</b>
                <small className="text-xs text-white/80">
                  {summary.attended} de {summary.finished} clases finalizadas
                </small>
                <span className="mt-2 inline-flex items-center gap-1 rounded-full bg-white/15 px-3 py-1 text-[11px] font-bold">
                  <Timer className="h-3.5 w-3.5" />
                  {mins(connected)} conectado
                </span>
              </>
            )}
          </aside>
        </div>
      </section>

      {(hostErr || hostManualLink) && (
        <div className="rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-xs font-semibold text-amber-900 flex flex-wrap items-center justify-between gap-2">
          <span>{hostErr || "Tu navegador bloqueó la ventana emergente de Zoom. Pulsa para abrir como anfitrión:"}</span>
          {hostManualLink && (
            <a
              href={hostManualLink}
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => setHostManualLink(null)}
              className="inline-flex items-center gap-1 rounded-lg bg-[#174063] px-3 py-1.5 font-extrabold text-white"
            >
              <ExternalLink className="h-3.5 w-3.5" /> Abrir Zoom anfitrión
            </a>
          )}
        </div>
      )}

      {notices.length > 0 && (
        <section className="flex items-start gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-cyan-50 text-[#0a8fa8]">
            <Bell className="h-4 w-4" />
          </span>
          <ul className="space-y-1 text-xs sm:text-sm text-slate-700 font-medium">
            {notices.slice(0, 4).map((n) => (
              <li key={n.id}>{n.message}</li>
            ))}
          </ul>
        </section>
      )}

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)] items-start">
        <div className="space-y-3">
          <div className="inline-flex gap-1 rounded-2xl bg-slate-200/70 p-1">
            <button
              type="button"
              onClick={() => setTab("proximas")}
              className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs sm:text-sm font-bold transition cursor-pointer ${
                tab === "proximas" ? "bg-white text-[#174063] shadow-sm" : "text-slate-600"
              }`}
            >
              <Radio className="h-4 w-4" />
              Próximas y en curso
              <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px]">{live.length + upcoming.length}</span>
            </button>
            <button
              type="button"
              onClick={() => setTab("historial")}
              className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs sm:text-sm font-bold transition cursor-pointer ${
                tab === "historial" ? "bg-white text-[#174063] shadow-sm" : "text-slate-600"
              }`}
            >
              <History className="h-4 w-4" />
              Historial
              <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px]">{history.length}</span>
            </button>
          </div>

          {list.length > 0 ? (
            <div className="space-y-3">{list.map(card)}</div>
          ) : (
            <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center space-y-2">
              {tab === "proximas" ? <CalendarDays className="h-8 w-8 text-slate-300 mx-auto" /> : <History className="h-8 w-8 text-slate-300 mx-auto" />}
              <p className="text-sm font-bold text-[#174063]">
                {tab === "proximas" ? "Sin clases próximas" : "Aún no tienes clases finalizadas"}
              </p>
              <p className="text-xs text-slate-500">
                {tab === "proximas"
                  ? "Las nuevas sesiones Zoom aparecerán aquí y en tu calendario."
                  : "Aquí verás tu asistencia y tiempo de permanencia por clase."}
              </p>
            </div>
          )}
        </div>

        <div className="space-y-4">
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <h3 className="text-sm font-extrabold text-[#174063]">Cómo se registra tu asistencia</h3>
            <div className="mt-3 space-y-3 text-xs text-slate-600 leading-relaxed">
              <p className="flex gap-2.5">
                <UserCheck className="h-4 w-4 shrink-0 text-[#0a8fa8]" />
                Ingresa directamente desde la Sala Web dentro de CAYCES HUB: tu acceso y asistencia quedan vinculados a tu cuenta.
              </p>
              <p className="flex gap-2.5">
                <Timer className="h-4 w-4 shrink-0 text-[#0a8fa8]" />
                Si la clase usa salas pequeñas, el docente o anfitrión te ubicará en tu sala al iniciar.
              </p>
              <p className="flex gap-2.5">
                <ShieldCheck className="h-4 w-4 shrink-0 text-[#0a8fa8]" />
                Las transmisiones en vivo solo están habilitadas aquí dentro para alumnos matriculados activos.
              </p>
            </div>
          </div>

          {!isStaffRole && rank?.published && (
            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
              <div className="flex items-center justify-between mb-3">
                <h3 className="flex items-center gap-1.5 text-sm font-extrabold text-[#174063]">
                  <Trophy className="h-4 w-4 text-amber-500" />
                  Ranking de permanencia
                </h3>
                <span className="rounded-full bg-cyan-50 px-2.5 py-0.5 text-[11px] font-bold text-[#0a8fa8]">Este mes</span>
              </div>
              <ol className="space-y-1.5 text-xs">
                {rank.ranking.map((r) => (
                  <li
                    key={r.position}
                    className={`flex items-center gap-2.5 rounded-xl px-3 py-2 ${r.name.includes("(tú)") ? "bg-cyan-50 font-bold text-[#174063]" : "bg-slate-50"}`}
                  >
                    <span className={`grid h-6 w-6 place-items-center rounded-lg font-extrabold ${r.position <= 3 ? "bg-[#174063] text-white" : "bg-white text-slate-500"}`}>
                      {r.position}
                    </span>
                    <span className="min-w-0 flex-1 truncate">{r.name}</span>
                    <span className="text-slate-500 font-semibold">{mins(r.seconds)}</span>
                  </li>
                ))}
                {rank.ranking.length === 0 && <li className="text-slate-400">Todavía no hay registros este mes.</li>}
              </ol>
              {rank.mine && rank.mine.position > 10 && (
                <p className="mt-3 text-xs text-slate-500">
                  Tu posición: {rank.mine.position} · {mins(rank.mine.seconds)}
                </p>
              )}
            </div>
          )}
        </div>
      </div>

      {sel && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs" role="dialog" aria-modal="true" aria-label={sel.title}>
          <div className="w-full max-w-lg rounded-3xl border border-slate-200 bg-white shadow-2xl overflow-hidden">
            <header className="flex items-start justify-between gap-3 border-b border-slate-100 p-5">
              <div>
                <span className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-extrabold ${STATUS[sel.status].cls}`}>
                  {sel.status === "en_vivo" && <span className="h-2 w-2 rounded-full bg-white animate-ping" />}
                  {STATUS[sel.status].label}
                </span>
                <h3 className="mt-2 text-lg font-black text-[#174063]">{sel.title}</h3>
                <p className="text-xs text-slate-500">{longDate(sel.startsAt)}</p>
              </div>
              <button type="button" onClick={() => setSel(null)} aria-label="Cerrar" className="rounded-xl p-1.5 text-slate-400 hover:bg-slate-100 cursor-pointer">
                <X className="h-5 w-5" />
              </button>
            </header>
            <div className="p-5 space-y-4">
              <dl className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                <div>
                  <dt className="font-bold uppercase text-slate-400">Horario</dt>
                  <dd className="mt-0.5 text-sm font-semibold text-slate-800">{hhmm(sel.startsAt)} – {hhmm(sel.endsAt)} · Lima</dd>
                </div>
                <div>
                  <dt className="font-bold uppercase text-slate-400">Duración</dt>
                  <dd className="mt-0.5 text-sm font-semibold text-slate-800">{sel.durationMin} minutos</dd>
                </div>
                <div>
                  <dt className="font-bold uppercase text-slate-400">Docente</dt>
                  <dd className="mt-0.5 text-sm font-semibold text-slate-800">{sel.teacherName || "Por confirmar"}</dd>
                </div>
                <div>
                  <dt className="font-bold uppercase text-slate-400">Grupo</dt>
                  <dd className="mt-0.5 text-sm font-semibold text-slate-800">{sel.groupName || "Todos los grupos"}</dd>
                </div>
                {sel.moduleName && (
                  <div>
                    <dt className="font-bold uppercase text-slate-400">Módulo</dt>
                    <dd className="mt-0.5 text-sm font-semibold text-slate-800">{sel.moduleName}</dd>
                  </div>
                )}
                {sel.myBreakoutRoom && (
                  <div>
                    <dt className="font-bold uppercase text-slate-400">Sala pequeña asignada</dt>
                    <dd className="mt-0.5 text-sm font-semibold text-slate-800">
                      {sel.myBreakoutRoom.name}
                      {sel.myBreakoutRoom.teacherName ? ` · ${sel.myBreakoutRoom.teacherName}` : ""}
                    </dd>
                  </div>
                )}
                {!isStaffRole && sel.attendance && (
                  <div>
                    <dt className="font-bold uppercase text-slate-400">Tu asistencia</dt>
                    <dd className="mt-0.5 text-sm font-semibold text-slate-800">
                      {ATT[sel.attendance.status]?.label}
                      {sel.attendance.seconds > 0 ? ` · ${mins(sel.attendance.seconds)} (${sel.attendance.percent}%)` : ""}
                    </dd>
                  </div>
                )}
              </dl>

              {(sel.status === "programada" || sel.status === "en_vivo") && (
                <div className="border-t border-slate-100 pt-4 space-y-2">
                  <JoinButton
                    s={sel}
                    big
                    canHostStart={canHostStart}
                    isStaff={isStaffRole}
                    hostLoadingId={hostLoadingId}
                    onHostStart={handleHostStart}
                    onOpenEmbedded={(s) => {
                      setSel(null);
                      openClientRoom(s);
                    }}
                  />
                  {isStaffRole && sel.zoomPassword && (
                    <p className="flex items-center gap-1.5 text-xs text-slate-500">
                      <KeyRound className="h-3.5 w-3.5" />
                      Código de acceso: <b>{sel.zoomPassword}</b>
                    </p>
                  )}
                </div>
              )}

              {!isStaffRole && sel.status === "finalizada" && !sel.attendance && (
                <p className="flex items-center gap-1.5 text-xs text-slate-500">
                  <CheckCircle2 className="h-4 w-4 text-slate-400" />
                  La asistencia de esta clase aún no se ha registrado.
                </p>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
