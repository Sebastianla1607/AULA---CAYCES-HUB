import React, { useCallback, useEffect, useRef, useState } from "react";
import { Video, Download, RefreshCw, AlertTriangle, CheckCircle2, Loader2, Plus, X, ExternalLink, Copy, Users } from "lucide-react";
import { liveApi, liveApiFetch, LiveSession, LiveInput, BreakoutRoomConfig, RosterRow, AttStatus, Rules, RankRow } from "../../lib/liveApi";
import { api } from "../../lib/api";
import { LiveCalendar, STATUS_STYLE, hhmm, longDate, dayKey } from "../LiveCalendar";

const input =
  "w-full px-3 py-2 rounded-xl border border-slate-200 bg-white text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#00B9D3]/25 focus:border-[#0a8fa8]";
const label = "mb-1 block text-xs font-bold text-slate-600";
const primary =
  "inline-flex items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-[#174063] to-[#0a8fa8] px-4 py-2 text-xs font-extrabold text-white shadow-sm hover:brightness-110 disabled:opacity-50 cursor-pointer";
const ghost =
  "inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50 disabled:opacity-50 cursor-pointer";

const mins = (s: number) => (s ? `${Math.round(s / 60)} min` : "—");
const STATES: AttStatus[] = ["presente", "tardanza", "ausente", "justificado"];
const ST_LABEL: Record<AttStatus, string> = {
  presente: "Presente",
  tardanza: "Tardanza",
  ausente: "Ausente",
  justificado: "Justificado",
};
const ST_CLS: Record<AttStatus, string> = {
  presente: "bg-emerald-50 text-emerald-700",
  tardanza: "bg-amber-50 text-amber-800",
  ausente: "bg-red-50 text-red-700",
  justificado: "bg-sky-50 text-sky-700",
};

const limaToIso = (date: string, time: string) => `${date}T${time}:00-05:00`;
const isoToLimaParts = (iso: string) => ({ date: dayKey(iso), time: hhmm(iso) });

type Group = { id: string; name: string };
type TeacherOption = { name: string; email?: string };
type SessionFormTarget = LiveSession | "new" | { duplicateFrom: LiveSession } | null;

const SyncBadge: React.FC<{ s: LiveSession }> = ({ s }) => {
  const m = {
    sincronizada: { t: "Sincronizada con Zoom", c: "bg-emerald-50 text-emerald-700" },
    error: { t: "Error de sincronización", c: "bg-red-50 text-red-700" },
    sin_configurar: { t: "Zoom sin configurar", c: "bg-amber-50 text-amber-800" },
  }[s.syncStatus || "sin_configurar"];
  return <span className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${m.c}`}>{m.t}</span>;
};

// ---------- Formulario ----------
const SessionForm: React.FC<{
  token: string;
  groups: Group[];
  classes: Array<{ classKey: string; title: string }>;
  teachers: TeacherOption[];
  defaultBreakoutRooms?: number;
  target: Exclude<SessionFormTarget, null>;
  onClose: () => void;
  onSaved: (msg: string, ok: boolean) => void;
}> = ({ token, groups, classes, teachers, defaultBreakoutRooms = 0, target, onClose, onSaved }) => {
  const isDuplicate = typeof target === "object" && "duplicateFrom" in target;
  const session = typeof target === "object" && !isDuplicate ? target : null;
  const src = session || (isDuplicate ? target.duplicateFrom : null);
  const p = src ? isoToLimaParts(src.startsAt) : { date: "", time: "19:00" };
  const initialRooms: BreakoutRoomConfig[] = Array.isArray(src?.breakoutRooms) ? src.breakoutRooms : [];
  const initialCount = src ? Number(src.breakoutRoomsCount ?? initialRooms.length ?? 0) : defaultBreakoutRooms;
  const buildRooms = (count: number, cur: BreakoutRoomConfig[]): BreakoutRoomConfig[] => {
    const n = Math.max(0, Math.min(50, Math.trunc(Number(count) || 0)));
    return Array.from({ length: n }, (_, i) => {
      const prev = cur[i];
      return {
        roomNumber: i + 1,
        name: prev?.name || `Sala ${i + 1}`,
        classKey: prev?.classKey || null,
        groupId: prev?.groupId || null,
        teacherName: prev?.teacherName || null,
        teacherEmail: prev?.teacherEmail || null,
      };
    });
  };
  const [f, setF] = useState({
    title: src?.title || "",
    date: session ? p.date : "",
    time: p.time,
    durationMin: src?.durationMin || 120,
    groupId: src?.groupId || "",
    classKey: src?.classKey || "",
    moduleName: src?.moduleName || "",
    teacherName: src?.teacherName || "",
    teacherEmail: src?.teacherEmail || "",
    zoomMeetingId: session?.zoomMeetingId || "",
    zoomJoinUrl: session?.zoomJoinUrl || "",
    zoomPassword: session?.zoomPassword || "",
    breakoutRoomsCount: initialCount,
    breakoutRooms: buildRooms(initialCount, initialRooms),
  });
  const setRoomsCount = (nextCount: number) => {
    const n = Math.max(0, Math.min(50, Math.trunc(Number(nextCount) || 0)));
    setF((x) => ({
      ...x,
      breakoutRoomsCount: n,
      breakoutRooms: buildRooms(n, x.breakoutRooms),
    }));
  };
  const patchRoom = (idx: number, patch: Partial<BreakoutRoomConfig>) => {
    setF((x) => {
      const next = x.breakoutRooms.slice();
      const updated = { ...next[idx], ...patch };
      if (("classKey" in patch || "groupId" in patch) && (!next[idx].name || /^Sala \d+/.test(next[idx].name))) {
        const cName = classes.find((c) => c.classKey === updated.classKey)?.title;
        const gName = groups.find((g) => g.id === updated.groupId)?.name;
        const autoLabel = [cName, gName].filter(Boolean).join(" · ");
        updated.name = autoLabel ? `Sala ${idx + 1} · ${autoLabel}`.slice(0, 95) : `Sala ${idx + 1}`;
      }
      next[idx] = updated;
      return { ...x, breakoutRooms: next };
    });
  };
  const matchesTeacher = (valName: string, valEmail: string) =>
    teachers.find(
      (t) =>
        (valEmail && t.email && t.email.toLowerCase() === valEmail.toLowerCase()) ||
        (valName && t.name.toLowerCase() === valName.trim().toLowerCase())
    );
  const matchedOnInit = matchesTeacher(f.teacherName, f.teacherEmail);
  const [manualTeacher, setManualTeacher] = useState(() => Boolean((f.teacherName || f.teacherEmail) && !matchedOnInit));
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const set = (k: string, v: any) => setF((x) => ({ ...x, [k]: v }));

  const teacherSelectValue = manualTeacher
    ? "__manual__"
    : matchedOnInit
      ? `${matchedOnInit.name}|||${matchedOnInit.email || ""}`
      : "";

  const handleTeacherPick = (val: string) => {
    if (val === "__manual__") {
      setManualTeacher(true);
      return;
    }
    setManualTeacher(false);
    if (!val) {
      setF((x) => ({ ...x, teacherName: "", teacherEmail: "" }));
      return;
    }
    const [tName, tEmail] = val.split("|||");
    setF((x) => ({ ...x, teacherName: tName || "", teacherEmail: tEmail || "" }));
  };

  const save = async () => {
    if (!f.title.trim()) return setErr("Ingresa el nombre de la clase.");
    if (!f.date || !f.time) return setErr("Elige la fecha y hora de la clase.");
    setBusy(true);
    setErr("");
    const body: LiveInput = {
      title: f.title.trim(),
      startsAt: limaToIso(f.date, f.time),
      durationMin: Number(f.durationMin),
      groupId: f.groupId || null,
      classKey: f.classKey || undefined,
      moduleName: f.moduleName,
      teacherName: f.teacherName,
      teacherEmail: f.teacherEmail,
      zoomMeetingId: f.zoomMeetingId.trim() || undefined,
      zoomJoinUrl: f.zoomJoinUrl.trim() || undefined,
      zoomPassword: f.zoomPassword,
      breakoutRoomsCount: f.breakoutRoomsCount,
      breakoutRooms: f.breakoutRooms,
    };
    try {
      const r = session ? await liveApi.adminLiveUpdate(token, session.id, body) : await liveApi.adminLiveCreate(token, body);
      onSaved(r.zoom.ok ? "Clase guardada y sincronizada con Zoom." : `Clase guardada. Zoom: ${r.zoom.message}`, r.zoom.ok);
    } catch (e: any) {
      setErr(e?.message || "No se pudo guardar.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
      <div className="mb-4 flex items-center justify-between">
        <div>
          <h3 className="text-base font-bold text-slate-900">
            {session ? "Editar clase en vivo" : isDuplicate ? "Duplicar clase para otra fecha" : "Nueva clase en vivo (Zoom)"}
          </h3>
          {isDuplicate && (
            <p className="text-xs text-slate-500">Se conservaron grupo, curso y docente; elige la nueva fecha para crear otra reunión de Zoom.</p>
          )}
        </div>
        <button type="button" onClick={onClose} aria-label="Cerrar" className="rounded p-1 text-slate-400 hover:bg-slate-100 cursor-pointer">
          <X className="h-4 w-4" />
        </button>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="sm:col-span-2">
          <label className={label}>Nombre de la clase</label>
          <input className={input} value={f.title} onChange={(e) => set("title", e.target.value)} placeholder="Ej: Normativa MINSA en vivo" />
        </div>
        <div>
          <label className={label}>Grupo asignado (cohorte)</label>
          <select className={input} value={f.groupId} onChange={(e) => set("groupId", e.target.value)}>
            <option value="">Todos los alumnos activos</option>
            {groups.map((g) => (
              <option key={g.id} value={g.id}>
                {g.name}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className={label}>Clase vinculada (opcional)</label>
          <select className={input} value={f.classKey} onChange={(e) => set("classKey", e.target.value)}>
            <option value="">Sin vincular a clase</option>
            {classes.map((c) => (
              <option key={c.classKey} value={c.classKey}>
                {c.title}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className={label}>Módulo / área temática</label>
          <input className={input} value={f.moduleName} onChange={(e) => set("moduleName", e.target.value)} placeholder="Ej: Salud Pública" />
        </div>
        <div>
          <label className={label}>Fecha (hora de Lima)</label>
          <input type="date" className={input} value={f.date} onChange={(e) => set("date", e.target.value)} />
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className={label}>Inicio</label>
            <input type="time" className={input} value={f.time} onChange={(e) => set("time", e.target.value)} />
          </div>
          <div>
            <label className={label}>Duración (min)</label>
            <input type="number" min={10} max={600} className={input} value={f.durationMin} onChange={(e) => set("durationMin", e.target.value)} />
          </div>
        </div>
        <div className={manualTeacher ? "" : "sm:col-span-2"}>
          <label className={label}>Docente que dicta la clase</label>
          <select className={input} value={teacherSelectValue} onChange={(e) => handleTeacherPick(e.target.value)}>
            <option value="">Sin asignar docente</option>
            {teachers.map((t) => (
              <option key={`${t.name}-${t.email || ""}`} value={`${t.name}|||${t.email || ""}`}>
                {t.name}
                {t.email ? ` (${t.email})` : ""}
              </option>
            ))}
            <option value="__manual__">Otro / escribir nombre manualmente…</option>
          </select>
        </div>
        {manualTeacher && (
          <>
            <div>
              <label className={label}>Nombre del docente (manual)</label>
              <input className={input} value={f.teacherName} onChange={(e) => set("teacherName", e.target.value)} placeholder="Nombre completo" />
            </div>
            <div>
              <label className={label}>Correo del docente (opcional)</label>
              <input type="email" className={input} value={f.teacherEmail} onChange={(e) => set("teacherEmail", e.target.value)} placeholder="correo@cayces.com" />
            </div>
          </>
        )}
        <div>
          <label className={label}>Link de reunión Zoom existente (opcional)</label>
          <input className={input} value={f.zoomJoinUrl} onChange={(e) => set("zoomJoinUrl", e.target.value)} placeholder="https://zoom.us/j/123456789?pwd=..." />
        </div>
        <div>
          <label className={label}>ID de reunión Zoom (opcional si pegaste el link)</label>
          <input className={input} value={f.zoomMeetingId} onChange={(e) => set("zoomMeetingId", e.target.value)} placeholder="Ej. 812 3456 7890" />
        </div>
        <div>
          <label className={label}>Contraseña / Passcode de la reunión (opcional)</label>
          <input className={input} maxLength={40} value={f.zoomPassword} onChange={(e) => set("zoomPassword", e.target.value)} />
        </div>

        <div className="sm:col-span-2 mt-1 rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h4 className="text-sm font-semibold text-slate-900 flex items-center gap-1.5">
                <Users className="h-4 w-4 text-[#0a8fa8]" />
                Salas pequeñas de Zoom (Breakout Rooms · 1 cuenta)
              </h4>
              <p className="text-[11px] text-slate-500">
                El Administrador abre la reunión principal como Anfitrión único y los alumnos entran por la Sala Web integrada.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <label className="text-xs font-medium text-slate-600" htmlFor="breakout-count-inp">
                Cantidad de salas
              </label>
              <input
                id="breakout-count-inp"
                type="number"
                min={0}
                max={50}
                className={`${input} !w-20 text-center`}
                value={f.breakoutRoomsCount}
                onChange={(e) => setRoomsCount(Number(e.target.value))}
              />
            </div>
          </div>

          {f.breakoutRoomsCount > 0 && (
            <div className="space-y-2">
              {f.breakoutRooms.map((rm, idx) => (
                <div key={rm.roomNumber} className="grid gap-2 sm:grid-cols-4 rounded-lg border border-slate-200 bg-white p-2.5">
                  <div>
                    <label className="text-[11px] font-medium text-slate-500">Nombre sala {rm.roomNumber}</label>
                    <input
                      className={input}
                      value={rm.name}
                      onChange={(e) => patchRoom(idx, { name: e.target.value })}
                      placeholder={`Sala ${rm.roomNumber}`}
                    />
                  </div>
                  <div>
                    <label className="text-[11px] font-medium text-slate-500">Clase (filtra carrera)</label>
                    <select className={input} value={rm.classKey || ""} onChange={(e) => patchRoom(idx, { classKey: e.target.value || null })}>
                      <option value="">Cualquier clase</option>
                      {classes.map((c) => (
                        <option key={c.classKey} value={c.classKey}>
                          {c.title}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="text-[11px] font-medium text-slate-500">Grupo (alumnos)</label>
                    <select className={input} value={rm.groupId || ""} onChange={(e) => patchRoom(idx, { groupId: e.target.value || null })}>
                      <option value="">Todos / manual</option>
                      {groups.map((g) => (
                        <option key={g.id} value={g.id}>
                          {g.name}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="text-[11px] font-medium text-slate-500">Docente coanfitrión</label>
                    <select
                      className={input}
                      value={rm.teacherEmail || rm.teacherName ? `${rm.teacherName || ""}|||${rm.teacherEmail || ""}` : ""}
                      onChange={(e) => {
                        if (!e.target.value) {
                          patchRoom(idx, { teacherName: null, teacherEmail: null });
                          return;
                        }
                        const [tn, te] = e.target.value.split("|||");
                        patchRoom(idx, { teacherName: tn || null, teacherEmail: te || null });
                      }}
                    >
                      <option value="">Sin asignar</option>
                      {teachers.map((t) => (
                        <option key={`${t.name}-${t.email || ""}`} value={`${t.name}|||${t.email || ""}`}>
                          {t.name}
                          {t.email ? ` (${t.email})` : ""}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              ))}
              <p className="text-[11px] text-slate-500">
                Al guardar, puedes descargar el archivo CSV oficial para preasignar correos en bloque en Zoom.
              </p>
            </div>
          )}
        </div>
      </div>
      {err && <p className="mt-3 text-sm text-red-600">{err}</p>}
      <div className="mt-4 flex gap-2">
        <button type="button" className={primary} onClick={save} disabled={busy}>
          {busy && <Loader2 className="h-4 w-4 animate-spin" />}
          {session ? "Guardar cambios" : "Crear clase Zoom"}
        </button>
        <button type="button" className={ghost} onClick={onClose}>
          Cancelar
        </button>
      </div>
    </div>
  );
};

// ---------- Asistencia de una clase ----------
const AttendancePanel: React.FC<{ token: string; session: LiveSession; onChanged: () => void }> = ({ token, session, onChanged }) => {
  const [d, setD] = useState<Awaited<ReturnType<typeof liveApi.adminAttendance>> | null>(null);
  const [edits, setEdits] = useState<Record<string, { status?: AttStatus; note?: string }>>({});
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [log, setLog] = useState<Awaited<ReturnType<typeof liveApi.adminAttendanceLog>>["log"] | null>(null);
  const [msg, setMsg] = useState<{ t: string; ok: boolean } | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(() => {
    liveApi
      .adminAttendance(token, session.id)
      .then((r) => {
        setD(r);
        setEdits({});
        setPicked(new Set());
      })
      .catch((e) => setMsg({ t: e?.message, ok: false }));
  }, [token, session.id]);
  useEffect(load, [load]);

  const dirty = Object.keys(edits).length;
  const save = async () => {
    const entries = Object.entries(edits);
    const missingStatus = entries.some(([userId, v]) => {
      const row = d?.students.find((s) => s.userId === userId);
      return !(v.status || row?.status);
    });
    if (missingStatus) {
      setMsg({ t: "Selecciona un estado de asistencia antes de guardar observaciones.", ok: false });
      return;
    }
    setBusy(true);
    try {
      const items = entries.map(([userId, v]) => {
        const row = d!.students.find((s) => s.userId === userId)!;
        return { userId, status: (v.status || row.status) as AttStatus, note: v.note ?? row.note };
      });
      const r = await liveApi.adminSaveAttendance(token, session.id, items);
      setMsg({ t: `${r.saved} registros guardados.`, ok: true });
      load();
      onChanged();
    } catch (e: any) {
      setMsg({ t: e?.message || "No se pudo guardar.", ok: false });
    } finally {
      setBusy(false);
    }
  };
  const bulk = (st: AttStatus) => {
    const e = { ...edits };
    picked.forEach((id) => (e[id] = { ...e[id], status: st }));
    setEdits(e);
  };
  const importZoom = async () => {
    setBusy(true);
    setMsg(null);
    try {
      const r = await liveApi.adminZoomImport(token, session.id);
      setMsg({
        t: `Zoom devolvió ${r.total} conexiones (${r.added} nuevas). Asistencia calculada para ${r.applied} alumnos${
          r.skippedManual ? `; ${r.skippedManual} registros manuales se conservaron` : ""
        }.`,
        ok: true,
      });
      load();
      onChanged();
    } catch (e: any) {
      setMsg({ t: e?.message || "No se pudo importar.", ok: false });
    } finally {
      setBusy(false);
    }
  };
  const link = async (pid: string, userId: string) => {
    if (!userId || busy) return;
    setBusy(true);
    try {
      await liveApi.adminLinkParticipant(token, pid, userId);
      setMsg({ t: "Participante vinculado y asistencia recalculada.", ok: true });
      load();
      onChanged();
    } catch (e: any) {
      setMsg({ t: e?.message || "No se pudo vincular al participante.", ok: false });
    } finally {
      setBusy(false);
    }
  };

  if (!d)
    return (
      <div className="py-8 text-center text-slate-400">
        <Loader2 className="mx-auto h-5 w-5 animate-spin" />
      </div>
    );
  const st = d.stats;
  const cell = (k: string, v: string | number) => (
    <div className="rounded-lg bg-slate-50 px-3 py-2">
      <p className="text-[11px] text-slate-400">{k}</p>
      <p className="text-base font-semibold text-slate-900">{v}</p>
    </div>
  );

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-3 gap-2 sm:grid-cols-5 lg:grid-cols-9">
        {cell("Matriculados", st.enrolled)}
        {cell("Presentes", st.presente)}
        {cell("Ausentes", st.ausente)}
        {cell("Tardíos", st.tardanza)}
        {cell("Justificados", st.justificado)}
        {cell("Asistencia", `${st.attendancePercent}%`)}
        {cell("Permanencia prom.", mins(st.avgSeconds))}
        {cell("Sin identificar", st.unidentified)}
        {cell("Sin registrar", st.sinRegistrar)}
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <button type="button" className={primary} onClick={importZoom} disabled={busy || !session.zoomMeetingId}>
          <RefreshCw className="h-4 w-4" />
          Traer asistencia desde Zoom
        </button>
        {!session.zoomMeetingId && <span className="text-xs text-amber-700">Esta clase aún no tiene reunión de Zoom vinculada.</span>}
        <button
          type="button"
          className={ghost}
          onClick={() =>
            liveApi
              .adminAttendanceLog(token, session.id)
              .then((r) => setLog(r.log))
              .catch((e: any) => setMsg({ t: e?.message || "No se pudo cargar el historial.", ok: false }))
          }
        >
          Ver historial de cambios
        </button>
        <button
          type="button"
          className={ghost}
          onClick={() =>
            void liveApi
              .downloadAttendanceCsv(token, { sessionId: session.id })
              .catch((e: any) => setMsg({ t: e?.message || "No se pudo exportar el CSV.", ok: false }))
          }
        >
          <Download className="h-4 w-4" />
          Exportar CSV
        </button>
      </div>
      {msg && <p className={`rounded-lg px-3 py-2 text-sm ${msg.ok ? "bg-emerald-50 text-emerald-800" : "bg-red-50 text-red-700"}`}>{msg.t}</p>}

      {picked.size > 0 && (
        <div className="flex flex-wrap items-center gap-2 rounded-lg border border-cyan-200 bg-cyan-50/40 px-3 py-2 text-sm">
          <span className="text-slate-600">{picked.size} seleccionados:</span>
          {STATES.map((s) => (
            <button key={s} type="button" onClick={() => bulk(s)} className={`rounded-full px-3 py-1 text-xs font-medium cursor-pointer ${ST_CLS[s]}`}>
              Marcar {ST_LABEL[s].toLowerCase()}
            </button>
          ))}
        </div>
      )}

      <div className="overflow-x-auto rounded-xl border border-slate-200">
        <table className="w-full min-w-[820px] text-sm">
          <thead className="bg-slate-50 text-left text-xs text-slate-500">
            <tr>
              <th className="w-8 px-3 py-2">
                <input
                  type="checkbox"
                  aria-label="Seleccionar todos"
                  checked={picked.size === d.students.length && d.students.length > 0}
                  onChange={(e) => setPicked(e.target.checked ? new Set(d.students.map((s) => s.userId)) : new Set())}
                />
              </th>
              <th className="px-3 py-2">Alumno</th>
              <th className="px-3 py-2">Estado</th>
              <th className="px-3 py-2">Ingreso / salida</th>
              <th className="px-3 py-2">Conectado</th>
              <th className="px-3 py-2">Ingresos</th>
              <th className="px-3 py-2">Reconexión</th>
              <th className="px-3 py-2">Observación</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {d.students.length === 0 && (
              <tr>
                <td colSpan={8} className="px-3 py-8 text-center text-slate-500">
                  No hay alumnos matriculados en este grupo.
                </td>
              </tr>
            )}
            {d.students.map((r: RosterRow) => {
              const e = edits[r.userId];
              const status = (e?.status ?? r.status) as AttStatus | null;
              return (
                <tr key={r.userId} className={e ? "bg-amber-50/40" : ""}>
                  <td className="px-3 py-2">
                    <input
                      type="checkbox"
                      aria-label={`Seleccionar ${r.name}`}
                      checked={picked.has(r.userId)}
                      onChange={(ev) => {
                        const n = new Set(picked);
                        ev.target.checked ? n.add(r.userId) : n.delete(r.userId);
                        setPicked(n);
                      }}
                    />
                  </td>
                  <td className="px-3 py-2">
                    <p className="font-medium text-slate-900">{r.name}</p>
                    <p className="text-xs text-slate-400">{r.email}</p>
                  </td>
                  <td className="px-3 py-2">
                    <select
                      aria-label={`Estado de ${r.name}`}
                      className={`rounded-lg border-0 px-2 py-1 text-xs font-medium ${status ? ST_CLS[status] : "bg-slate-100 text-slate-500"}`}
                      value={status || ""}
                      onChange={(ev) => setEdits({ ...edits, [r.userId]: { ...e, status: ev.target.value as AttStatus } })}
                    >
                      <option value="" disabled>
                        Sin registrar
                      </option>
                      {STATES.map((s) => (
                        <option key={s} value={s}>
                          {ST_LABEL[s]}
                        </option>
                      ))}
                    </select>
                    {r.source === "zoom" && !e && <span className="ml-1.5 text-[10px] text-slate-400">auto</span>}
                  </td>
                  <td className="px-3 py-2 text-xs text-slate-600">{r.firstJoin ? `${hhmm(r.firstJoin)} – ${r.lastLeave ? hhmm(r.lastLeave) : "…"}` : "—"}</td>
                  <td className="px-3 py-2 text-xs text-slate-600">{r.seconds ? `${mins(r.seconds)} · ${r.percent}%` : "—"}</td>
                  <td className="px-3 py-2 text-xs text-slate-600">{r.joins ? `${r.joins} (${r.disconnections} desc.)` : "—"}</td>
                  <td className="px-3 py-2 text-xs text-slate-600">{r.reconnectSeconds ? mins(r.reconnectSeconds) : "—"}</td>
                  <td className="px-3 py-2">
                    <input
                      aria-label={`Observación de ${r.name}`}
                      className={`${input} h-8 w-40 px-2 text-xs`}
                      maxLength={300}
                      value={e?.note ?? r.note}
                      onChange={(ev) => setEdits({ ...edits, [r.userId]: { ...e, status: e?.status ?? r.status ?? undefined, note: ev.target.value } })}
                    />
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <div className="flex items-center gap-3">
        <button type="button" className={primary} onClick={save} disabled={!dirty || busy}>
          Guardar asistencia{dirty ? ` (${dirty})` : ""}
        </button>
        {dirty > 0 && (
          <button type="button" className={ghost} onClick={() => setEdits({})}>
            Descartar
          </button>
        )}
      </div>

      {d.unidentified.length > 0 && (
        <div className="rounded-xl border border-amber-200 bg-amber-50/50 p-4">
          <p className="mb-1 flex items-center gap-2 text-sm font-semibold text-amber-900">
            <AlertTriangle className="h-4 w-4" />
            Participantes sin identificar ({d.unidentified.length})
          </p>
          <p className="mb-3 text-xs text-amber-900/80">
            Zoom no entregó un correo que coincida con un alumno matriculado. Revisa y vincula manualmente.
          </p>
          <ul className="space-y-2">
            {d.unidentified.map((p) => (
              <li key={p.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-white px-3 py-2 text-sm">
                <span>
                  <b>{p.name || "(sin nombre)"}</b>{" "}
                  <span className="text-xs text-slate-400">
                    {p.email || "sin correo"} · {hhmm(p.joinTime)}–{hhmm(p.leaveTime)} · {mins(p.durationSec)}
                  </span>
                </span>
                <select
                  aria-label="Vincular con alumno"
                  disabled={busy}
                  className={`${input} h-8 w-auto text-xs`}
                  value=""
                  onChange={(e) => {
                    const uid = e.target.value;
                    e.target.value = "";
                    void link(p.id, uid);
                  }}
                >
                  <option value="">Vincular con…</option>
                  {d.students.map((s) => (
                    <option key={s.userId} value={s.userId}>
                      {s.name}
                    </option>
                  ))}
                </select>
              </li>
            ))}
          </ul>
        </div>
      )}

      {log && (
        <div className="rounded-xl border border-slate-200 p-4">
          <div className="mb-2 flex items-center justify-between">
            <p className="text-sm font-semibold text-slate-900">Historial de cambios</p>
            <button type="button" onClick={() => setLog(null)} className="text-xs text-slate-400 cursor-pointer">
              Cerrar
            </button>
          </div>
          {log.length === 0 ? (
            <p className="text-sm text-slate-500">Sin cambios registrados.</p>
          ) : (
            <ul className="space-y-1 text-xs text-slate-600">
              {log.map((l, i) => (
                <li key={i}>
                  {new Date(l.at).toLocaleString("es-PE", { timeZone: "America/Lima" })} · <b>{l.student}</b>: {l.oldStatus || "sin registro"} →{" "}
                  {l.newStatus} ({l.source === "zoom" ? "Zoom" : `manual por ${l.by || "—"}`}){l.note ? ` · ${l.note}` : ""}
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
};

// ---------- Principal ----------
export const AdminEnVivo: React.FC<{ token: string }> = ({ token }) => {
  const [tab, setTab] = useState<"calendario" | "estadisticas" | "ranking" | "reglas" | "zoom">("calendario");
  const [sessions, setSessions] = useState<LiveSession[]>([]);
  const [groups, setGroups] = useState<Group[]>([]);
  const [classesList, setClassesList] = useState<Array<{ classKey: string; title: string }>>([]);
  const [teachersList, setTeachersList] = useState<TeacherOption[]>([]);
  const [defaultBreakoutRooms, setDefaultBreakoutRooms] = useState<number>(0);
  const [zoomCfg, setZoomCfg] = useState<{
    configured: boolean;
    sdkConfigured?: boolean;
    host: string;
    webhook: boolean;
    webhookUrl?: string | null;
  } | null>(null);
  const [form, setForm] = useState<SessionFormTarget>(null);
  const [sel, setSel] = useState<LiveSession | null>(null);
  const [flash, setFlash] = useState<{ t: string; ok: boolean } | null>(null);
  const [actBusy, setActBusy] = useState(false);
  const [hostUrlMap, setHostUrlMap] = useState<Record<string, string>>({});
  const [filters, setFilters] = useState({ groupId: "", teacher: "", from: "", to: "" });

  const load = useCallback(() => {
    liveApi
      .adminLiveSessions(token, {
        groupId: filters.groupId,
        teacher: filters.teacher,
        from: filters.from ? limaToIso(filters.from, "00:00") : "",
        to: filters.to ? limaToIso(filters.to, "23:59") : "",
      })
      .then((r) => {
        setSessions(r.sessions);
        setSel((s) => (s ? r.sessions.find((x) => x.id === s.id) || null : s));
      })
      .catch((e) => setFlash({ t: e?.message, ok: false }));
  }, [token, filters]);
  useEffect(load, [load]);
  useEffect(() => {
    liveApi.adminGroups(token).then((r) => setGroups(r.groups)).catch(() => {});
    liveApi.zoomStatus(token).then(setZoomCfg).catch(() => {});
    liveApi.adminRules(token).then((r) => setDefaultBreakoutRooms(Number(r.defaultBreakoutRooms || 0))).catch(() => {});
    api
      .adminListClasses(token)
      .then((r) => setClassesList((r.classes || []).map((c: any) => ({ classKey: c.classKey, title: c.title }))))
      .catch(() => {});
    api
      .adminListTeachers(token)
      .then((res) => {
        const list: TeacherOption[] = [];
        for (const card of res.teachers || []) {
          if (card.status && card.status !== "active") continue;
          const n = String(card.name || "").trim();
          if (n) list.push({ name: n, email: card.email ? String(card.email) : undefined });
        }
        setTeachersList(list.sort((a, b) => a.name.localeCompare(b.name, "es")));
      })
      .catch(() => {});
  }, [token]);

  const act = async (fn: () => Promise<any>, ok: string) => {
    if (actBusy) return;
    setActBusy(true);
    try {
      const r = await fn();
      setFlash({ t: r?.zoom && !r.zoom.ok ? `${ok} Zoom: ${r.zoom.message}` : ok, ok: !(r?.zoom && !r.zoom.ok) });
      load();
    } catch (e: any) {
      setFlash({ t: e?.message || "No se pudo completar.", ok: false });
    } finally {
      setActBusy(false);
    }
  };

  const tabs: Array<[typeof tab, string]> = [
    ["calendario", "Calendario y asistencia"],
    ["estadisticas", "Estadísticas"],
    ["ranking", "Ranking"],
    ["reglas", "Reglas"],
    ["zoom", "Zoom y sincronización"],
  ];

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="flex items-center gap-2 text-lg font-extrabold text-slate-900">
            <Video className="h-5 w-5 text-[#0a8fa8]" />
            Clases en vivo y asistencia (Zoom)
          </h2>
          <p className="text-sm text-slate-500">Crea la clase aquí y la reunión de Zoom se genera y sincroniza automáticamente.</p>
        </div>
        <button
          type="button"
          className={primary}
          onClick={() => {
            setForm("new");
            setTab("calendario");
          }}
        >
          <Plus className="h-4 w-4" />
          Nueva clase Zoom
        </button>
      </div>

      {zoomCfg && !zoomCfg.configured && (
        <p className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
          Zoom todavía no está conectado en el servidor. Puedes crear sesiones pegando el enlace o ID manual de Zoom, o configurar las credenciales en la pestaña Zoom.
        </p>
      )}
      {flash && <p className={`rounded-lg px-3 py-2 text-sm ${flash.ok ? "bg-emerald-50 text-emerald-800" : "bg-red-50 text-red-700"}`}>{flash.t}</p>}

      <div className="flex flex-wrap gap-1 border-b border-slate-200 text-sm">
        {tabs.map(([k, l]) => (
          <button
            key={k}
            type="button"
            onClick={() => setTab(k)}
            className={`border-b-2 px-3 py-2 font-semibold cursor-pointer ${
              tab === k ? "border-[#0a8fa8] text-[#0a8fa8]" : "border-transparent text-slate-500 hover:text-slate-700"
            }`}
          >
            {l}
          </button>
        ))}
      </div>

      {(tab === "calendario" || tab === "estadisticas") && (
        <div className="flex flex-wrap gap-2">
          <select aria-label="Grupo" className={`${input} w-auto`} value={filters.groupId} onChange={(e) => setFilters({ ...filters, groupId: e.target.value })}>
            <option value="">Todos los grupos</option>
            {groups.map((g) => (
              <option key={g.id} value={g.id}>
                {g.name}
              </option>
            ))}
          </select>
          <input aria-label="Docente" placeholder="Docente" className={`${input} sm:w-44`} value={filters.teacher} onChange={(e) => setFilters({ ...filters, teacher: e.target.value })} />
          <input aria-label="Desde" type="date" className={`${input} w-auto`} value={filters.from} onChange={(e) => setFilters({ ...filters, from: e.target.value })} />
          <input aria-label="Hasta" type="date" className={`${input} w-auto`} value={filters.to} onChange={(e) => setFilters({ ...filters, to: e.target.value })} />
        </div>
      )}

      {tab === "calendario" && (
        <div className="space-y-4">
          {form && (
            <SessionForm
              key={form === "new" ? "new" : "duplicateFrom" in form ? `dup-${form.duplicateFrom.id}` : form.id}
              token={token}
              groups={groups}
              classes={classesList}
              teachers={teachersList}
              defaultBreakoutRooms={defaultBreakoutRooms}
              target={form}
              onClose={() => setForm(null)}
              onSaved={(t, ok) => {
                setFlash({ t, ok });
                setForm(null);
                load();
              }}
            />
          )}
          <LiveCalendar sessions={sessions} onSelect={setSel} selectedId={sel?.id} />
          {sel && (
            <div className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h3 className="text-base font-bold text-slate-900">{sel.title}</h3>
                  <p className="text-sm text-slate-500">
                    {longDate(sel.startsAt)} · {hhmm(sel.startsAt)}–{hhmm(sel.endsAt)} · {sel.groupName || "Todos"} · {sel.teacherName || "Sin docente"}
                  </p>
                  <div className="mt-2 flex flex-wrap items-center gap-2">
                    <span className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${STATUS_STYLE[sel.status].chip}`}>{STATUS_STYLE[sel.status].label}</span>
                    <SyncBadge s={sel} />
                    {Number(sel.breakoutRoomsCount || 0) > 0 && (
                      <span className="rounded-full bg-indigo-50 px-2.5 py-0.5 text-xs font-medium text-indigo-700">
                        {sel.breakoutRoomsCount} sala{sel.breakoutRoomsCount === 1 ? "" : "s"} pequeña{sel.breakoutRoomsCount === 1 ? "" : "s"}
                      </span>
                    )}
                    {sel.zoomJoinUrl && (
                      <a className="text-xs text-[#0a8fa8] underline" href={sel.zoomJoinUrl} target="_blank" rel="noopener noreferrer">
                        Enlace de Zoom
                      </a>
                    )}
                  </div>
                  {sel.syncError && <p className="mt-2 text-xs text-red-600">{sel.syncError}</p>}
                </div>
                <div className="flex flex-wrap gap-2">
                  {sel.zoomMeetingId && sel.status !== "cancelada" && sel.status !== "finalizada" && (
                    <button
                      type="button"
                      className={primary}
                      disabled={actBusy}
                      onClick={() =>
                        act(async () => {
                          const r = await liveApi.liveHostStart(token, sel.id);
                          if (r.startUrl) {
                            const w = window.open(r.startUrl, "_blank", "noopener,noreferrer");
                            if (!w) setFlash({ t: "Tu navegador bloqueó la ventana emergente. Haz clic en «Zoom (anfitrión)».", ok: false });
                            setHostUrlMap((p) => ({ ...p, [sel.id]: r.startUrl }));
                          }
                        }, "Abriendo reunión de Zoom como anfitrión.")
                      }
                    >
                      <Video className="h-4 w-4" />
                      Iniciar como anfitrión (Admin)
                    </button>
                  )}
                  {hostUrlMap[sel.id] && sel.status !== "cancelada" && sel.status !== "finalizada" && (
                    <a className={ghost} href={hostUrlMap[sel.id]} target="_blank" rel="noopener noreferrer">
                      Zoom (anfitrión) <ExternalLink className="h-3.5 w-3.5" />
                    </a>
                  )}
                  {(sel.breakoutRooms?.length || Number(sel.breakoutRoomsCount || 0) > 0) && (
                    <button
                      type="button"
                      className={ghost}
                      onClick={() => void liveApi.downloadBreakoutCsv(token, sel.id).catch((e: any) => setFlash({ t: e?.message || "No se pudo descargar el CSV.", ok: false }))}
                      title="Descarga la plantilla CSV oficial para preasignar salas pequeñas en Zoom"
                    >
                      <Download className="h-4 w-4" />
                      CSV Salas Zoom
                    </button>
                  )}
                  <button type="button" className={ghost} onClick={() => setForm(sel)} disabled={sel.status === "cancelada" || actBusy}>
                    Editar
                  </button>
                  <button type="button" className={ghost} onClick={() => setForm({ duplicateFrom: sel })} disabled={actBusy} title="Crea otra sesión con el mismo grupo, clase y docente">
                    <Copy className="h-4 w-4" />
                    Duplicar
                  </button>
                  <button type="button" className={ghost} disabled={actBusy} onClick={() => act(() => liveApi.adminLiveSync(token, sel.id), "Sincronización terminada.")}>
                    <RefreshCw className="h-4 w-4" />
                    Sincronizar
                  </button>
                  {sel.status !== "cancelada" && (
                    <button
                      type="button"
                      className={`${ghost} !text-red-600`}
                      disabled={actBusy}
                      onClick={() =>
                        confirm("¿Cancelar esta clase? Se avisará a los alumnos y se elimina la reunión de Zoom.") &&
                        act(() => liveApi.adminLiveCancel(token, sel.id), "Clase cancelada.")
                      }
                    >
                      Cancelar clase
                    </button>
                  )}
                </div>
              </div>
              {sel.breakoutRooms && sel.breakoutRooms.length > 0 && (
                <div className="rounded-xl border border-indigo-100 bg-indigo-50/50 p-3 space-y-2">
                  <p className="text-xs font-semibold text-indigo-900">Salas pequeñas configuradas (en la misma reunión de Zoom)</p>
                  <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                    {sel.breakoutRooms.map((rm) => (
                      <div key={rm.roomNumber} className="rounded-lg border border-indigo-100 bg-white px-3 py-2 text-xs">
                        <p className="font-semibold text-slate-900">{rm.name}</p>
                        <p className="text-slate-500">
                          {rm.classKey ? classesList.find((c) => c.classKey === rm.classKey)?.title || rm.classKey : "Cualquier clase"}
                          {" · "}
                          {rm.groupId ? groups.find((g) => g.id === rm.groupId)?.name || rm.groupId : "Todos los grupos"}
                        </p>
                        {rm.teacherName && <p className="text-[#0a8fa8] font-medium">Coanfitrión: {rm.teacherName}</p>}
                      </div>
                    ))}
                  </div>
                </div>
              )}
              <AttendancePanel key={sel.id} token={token} session={sel} onChanged={load} />
            </div>
          )}
        </div>
      )}
      {tab === "estadisticas" && <Stats token={token} filters={filters} />}
      {tab === "ranking" && <Ranking token={token} groups={groups} />}
      {tab === "reglas" && <RulesForm token={token} onSavedDefaults={setDefaultBreakoutRooms} />}
      {tab === "zoom" && <ZoomTab token={token} cfg={zoomCfg} sessions={sessions} onRetry={(id) => act(() => liveApi.adminLiveSync(token, id), "Sincronización terminada.")} />}
    </div>
  );
};

const Stats: React.FC<{ token: string; filters: Record<string, string> }> = ({ token, filters }) => {
  const [t, setT] = useState<Awaited<ReturnType<typeof liveApi.adminLiveDashboard>>["totals"] | null>(null);
  const [rows, setRows] = useState<Array<{ name: string; sessionTitle: string; startsAt: string; status: string; seconds: number; note: string }>>([]);
  const [err, setErr] = useState("");
  const [rowsErr, setRowsErr] = useState("");
  useEffect(() => {
    setErr("");
    setRowsErr("");
    const q = {
      groupId: filters.groupId,
      teacher: filters.teacher,
      from: filters.from ? limaToIso(filters.from, "00:00") : "",
      to: filters.to ? limaToIso(filters.to, "23:59") : "",
    };
    liveApi.adminLiveDashboard(token, q).then((r) => setT(r.totals)).catch((e: any) => setErr(e?.message || "No se pudieron cargar las estadísticas."));
    liveApiFetch(`/api/admin/live/attendance?${new URLSearchParams(Object.entries(q).filter(([, v]) => v))}`, {
      headers: { Authorization: `Bearer ${token}` },
    })
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error("No se pudo cargar el detalle de asistencia."))))
      .then((r) => setRows(r.records || []))
      .catch((e: any) => {
        setRows([]);
        setRowsErr(e?.message || "No se pudo cargar el detalle de asistencia.");
      });
  }, [token, filters]);
  if (err) return <p className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700">{err}</p>;
  if (!t) return <Loader2 className="mx-auto h-5 w-5 animate-spin text-slate-400" />;
  const c = (k: string, v: string | number) => (
    <div className="rounded-xl border border-slate-200 bg-white px-4 py-3">
      <p className="text-xs text-slate-400">{k}</p>
      <p className="text-xl font-semibold text-slate-900">{v}</p>
    </div>
  );
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
        {c("Alumnos matriculados", t.enrolled)}
        {c("Presentes", t.presente)}
        {c("Ausentes", t.ausente)}
        {c("Tardíos", t.tardanza)}
        {c("Justificados", t.justificado)}
        {c("% de asistencia", `${t.attendancePercent}%`)}
        {c("Permanencia promedio", mins(t.avgSeconds))}
        {c("No identificados", t.unidentified)}
        {c("Pendientes de sincronizar", t.pendingSync)}
        {c("Registros", t.records)}
      </div>
      <div className="flex justify-end">
        <button
          type="button"
          className={ghost}
          onClick={() =>
            void liveApi
              .downloadAttendanceCsv(token, {
                groupId: filters.groupId,
                teacher: filters.teacher,
                from: filters.from ? limaToIso(filters.from, "00:00") : "",
                to: filters.to ? limaToIso(filters.to, "23:59") : "",
              })
              .catch((e: any) => setRowsErr(e?.message || "No se pudo exportar el CSV."))
          }
        >
          <Download className="h-4 w-4" />
          Exportar CSV
        </button>
      </div>
      {rowsErr && <p className="rounded-xl bg-red-50 px-4 py-2.5 text-sm text-red-700">{rowsErr}</p>}
      <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
        <table className="w-full min-w-[640px] text-sm">
          <thead className="bg-slate-50 text-left text-xs text-slate-500">
            <tr>
              <th className="px-3 py-2">Alumno</th>
              <th className="px-3 py-2">Clase</th>
              <th className="px-3 py-2">Fecha</th>
              <th className="px-3 py-2">Estado</th>
              <th className="px-3 py-2">Permanencia</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {rows.length === 0 && !rowsErr && (
              <tr>
                <td colSpan={5} className="px-3 py-8 text-center text-slate-500">
                  Sin registros de asistencia con estos filtros.
                </td>
              </tr>
            )}
            {rows.slice(0, 200).map((r, i) => (
              <tr key={i}>
                <td className="px-3 py-2">{r.name}</td>
                <td className="px-3 py-2">{r.sessionTitle}</td>
                <td className="px-3 py-2">{dayKey(r.startsAt)}</td>
                <td className="px-3 py-2">
                  <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${ST_CLS[r.status as AttStatus]}`}>
                    {ST_LABEL[r.status as AttStatus]}
                  </span>
                </td>
                <td className="px-3 py-2">{mins(r.seconds)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {rows.length > 200 && <p className="text-xs text-slate-500">Mostrando 200 de {rows.length} registros. Usa «Exportar CSV» para descargar todos.</p>}
    </div>
  );
};

const Ranking: React.FC<{ token: string; groups: Group[] }> = ({ token, groups }) => {
  const [scope, setScope] = useState("month");
  const [groupId, setGroupId] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [rows, setRows] = useState<RankRow[] | null>(null);
  useEffect(() => {
    liveApi
      .adminLiveRanking(token, {
        scope,
        groupId,
        from: scope === "period" && from ? limaToIso(from, "00:00") : "",
        to: scope === "period" && to ? limaToIso(to, "23:59") : "",
      })
      .then((r) => setRows(r.ranking))
      .catch(() => setRows([]));
  }, [token, scope, groupId, from, to]);
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-2">
        <select aria-label="Alcance" className={`${input} w-auto`} value={scope} onChange={(e) => setScope(e.target.value)}>
          <option value="week">Esta semana</option>
          <option value="month">Este mes</option>
          <option value="course">Grupo completo</option>
          <option value="period">Periodo académico</option>
        </select>
        <select aria-label="Grupo" className={`${input} w-auto`} value={groupId} onChange={(e) => setGroupId(e.target.value)}>
          <option value="">Todos los grupos</option>
          {groups.map((g) => (
            <option key={g.id} value={g.id}>
              {g.name}
            </option>
          ))}
        </select>
        {scope === "period" && (
          <>
            <input aria-label="Desde" type="date" className={`${input} w-auto`} value={from} onChange={(e) => setFrom(e.target.value)} />
            <input aria-label="Hasta" type="date" className={`${input} w-auto`} value={to} onChange={(e) => setTo(e.target.value)} />
          </>
        )}
      </div>
      <p className="text-xs text-slate-500">
        Solo cuenta asistencia calculada desde Zoom. Mide tiempo conectado. Para ver el detalle de una sola clase, ábrela en el calendario.
      </p>
      <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
        <table className="w-full min-w-[560px] text-sm">
          <thead className="bg-slate-50 text-left text-xs text-slate-500">
            <tr>
              <th className="px-3 py-2">#</th>
              <th className="px-3 py-2">Alumno</th>
              <th className="px-3 py-2">Tiempo conectado</th>
              <th className="px-3 py-2">Clases asistidas</th>
              <th className="px-3 py-2">Permanencia promedio</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {rows === null ? (
              <tr>
                <td colSpan={5} className="px-3 py-8 text-center">
                  <Loader2 className="mx-auto h-4 w-4 animate-spin text-slate-400" />
                </td>
              </tr>
            ) : rows.length === 0 ? (
              <tr>
                <td colSpan={5} className="px-3 py-8 text-center text-slate-500">
                  No hay registros válidos en este periodo.
                </td>
              </tr>
            ) : (
              rows.map((r) => (
                <tr key={r.position}>
                  <td className="px-3 py-2 text-slate-400">{r.position}</td>
                  <td className="px-3 py-2 font-medium">{r.name}</td>
                  <td className="px-3 py-2">{mins(r.seconds)}</td>
                  <td className="px-3 py-2">{r.classes}</td>
                  <td className="px-3 py-2">{r.avgPercent}%</td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
};

const RulesForm: React.FC<{ token: string; onSavedDefaults?: (n: number) => void }> = ({ token, onSavedDefaults }) => {
  const [rules, setRules] = useState<Rules | null>(null);
  const [pub, setPub] = useState(false);
  const [defRooms, setDefRooms] = useState(0);
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState<{ t: string; ok: boolean } | null>(null);
  const [loadErr, setLoadErr] = useState("");
  useEffect(() => {
    liveApi
      .adminRules(token)
      .then((r) => {
        setRules(r.rules);
        setPub(r.rankingPublished);
        setDefRooms(Number(r.defaultBreakoutRooms || 0));
      })
      .catch((e: any) => setLoadErr(e?.message || "No se pudieron cargar las reglas."));
  }, [token]);
  if (loadErr) return <p className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700">{loadErr}</p>;
  if (!rules) return <Loader2 className="mx-auto h-5 w-5 animate-spin text-slate-400" />;
  const num = (k: keyof Rules, l: string, hint: string) => (
    <div>
      <label className={label}>{l}</label>
      <input type="number" className={input} value={rules[k] as number} onChange={(e) => setRules({ ...rules, [k]: Number(e.target.value) })} />
      <p className="mt-1 text-[11px] text-slate-400">{hint}</p>
    </div>
  );
  const example = Math.max(Math.round((rules.minPercent / 100) * 120), rules.minMinutes);
  return (
    <div className="space-y-4">
      <div className="max-w-2xl space-y-4 rounded-2xl border border-slate-200 bg-white p-5">
        <p className="text-sm text-slate-600">
          Ejemplo: en una clase de 120 minutos, el alumno debe estar al menos <b>{example} minutos</b> para contar como presente.
        </p>
        <div className="grid gap-4 sm:grid-cols-2">
          {num("minPercent", "Permanencia mínima (%)", "Porcentaje de la duración programada.")}
          {num("minMinutes", "Permanencia mínima (minutos)", "0 = sin mínimo. Se aplica el valor más exigente.")}
          {num("lateToleranceMin", "Tolerancia de ingreso (min)", "Pasado este tiempo, se considera tardanza.")}
          {num("maxGapMin", "Desconexión permitida (min)", "Cortes de hasta este tiempo cuentan como una misma conexión.")}
        </div>
        <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-2">
          <label className={label} htmlFor="def-breakout-inp">
            Cantidad predeterminada de salas pequeñas (0 = sin salas)
          </label>
          <input
            id="def-breakout-inp"
            type="number"
            min={0}
            max={50}
            className={`${input} !w-28`}
            value={defRooms}
            onChange={(e) => setDefRooms(Math.max(0, Math.min(50, Number(e.target.value) || 0)))}
          />
          <p className="text-[11px] text-slate-500">
            Al crear una clase en vivo nueva, aparecerá preconfigurada con este número de salas pequeñas.
          </p>
        </div>
        <label className="flex items-start gap-2 text-sm text-slate-700">
          <input type="checkbox" className="mt-1" checked={rules.lateIsPresent} onChange={(e) => setRules({ ...rules, lateIsPresent: e.target.checked })} />
          El ingreso tardío que cumple la permanencia mínima cuenta como presente (sin tardanza).
        </label>
        <label className="flex items-start gap-2 text-sm text-slate-700">
          <input type="checkbox" className="mt-1" checked={pub} onChange={(e) => setPub(e.target.checked)} />
          Publicar el ranking de permanencia a los alumnos (ven nombre abreviado y su propia posición).
        </label>
        <div className="flex items-center gap-3">
          <button
            type="button"
            disabled={saving}
            className={primary}
            onClick={async () => {
              if (saving) return;
              setSaving(true);
              setMsg(null);
              try {
                await liveApi.adminSaveRules(token, rules, pub, defRooms);
                onSavedDefaults?.(defRooms);
                setMsg({ t: "Reglas guardadas.", ok: true });
              } catch (e: any) {
                setMsg({ t: e?.message || "No se pudo guardar.", ok: false });
              } finally {
                setSaving(false);
              }
            }}
          >
            {saving ? "Guardando…" : "Guardar reglas"}
          </button>
          {msg && <span className={`text-sm font-medium ${msg.ok ? "text-emerald-700" : "text-red-600"}`}>{msg.t}</span>}
        </div>
      </div>

      <div className="max-w-2xl rounded-2xl border border-cyan-200 bg-cyan-50/60 p-5 text-xs text-[#0f2e48] space-y-2">
        <h4 className="text-sm font-semibold text-[#174063]">Operación con 1 cuenta Zoom y Salas Pequeñas</h4>
        <ul className="list-disc pl-4 space-y-1 leading-relaxed">
          <li>
            <b>Capacidad de participantes:</b> el tope de tu plan Zoom (100 / 300 / 500 / 1000) aplica sobre <b>toda la reunión completa</b> sumando todas las salas pequeñas.
          </li>
          <li>
            <b>Roles:</b> el <b>Administrador</b> inicia como Anfitrión y los <b>Alumnos</b> ingresan desde la Sala Web integrada dentro de CAYCES HUB.
          </li>
          <li>
            <b>Grabación de salas pequeñas:</b> la nube de Zoom solo graba la sala principal; para grabar las salas pequeñas activa grabación local para coanfitriones.
          </li>
        </ul>
      </div>
    </div>
  );
};

const ZoomTab: React.FC<{
  token: string;
  cfg: { configured: boolean; sdkConfigured?: boolean; host: string; webhook: boolean; webhookUrl?: string | null } | null;
  sessions: LiveSession[];
  onRetry: (id: string) => void;
}> = ({ token, cfg, sessions, onRetry }) => {
  const [log, setLog] = useState<Awaited<ReturnType<typeof liveApi.adminSyncLog>>["log"]>([]);
  const [errs, setErrs] = useState(false);
  const [test, setTest] = useState<Awaited<ReturnType<typeof liveApi.zoomTest>> | null>(null);
  const [testing, setTesting] = useState(false);
  const [copied, setCopied] = useState(false);
  const copyTimerRef = useRef<number | undefined>(undefined);
  useEffect(() => () => { window.clearTimeout(copyTimerRef.current); }, []);
  const loadLog = useCallback(() => {
    liveApi.adminSyncLog(token, errs).then((r) => setLog(r.log)).catch(() => {});
  }, [token, errs]);
  useEffect(() => {
    loadLog();
  }, [loadLog, sessions]);
  const failing = sessions.filter((s) => s.status !== "cancelada" && s.syncStatus !== "sincronizada");
  const runTest = async () => {
    setTesting(true);
    try {
      setTest(await liveApi.zoomTest(token));
    } catch (e: any) {
      setTest({ ok: false, step: "credenciales", message: e?.message || "No se pudo ejecutar la prueba." });
    } finally {
      setTesting(false);
      loadLog();
    }
  };
  const webhookUrl = cfg?.webhookUrl || `${window.location.origin}/api/zoom/webhook`;
  const connected = test?.ok === true;
  const status = !cfg ? "Consultando…" : !cfg.configured ? "Sin conectar" : connected ? "Conectado y verificado" : "Credenciales cargadas · sin verificar";
  const tone = !cfg?.configured ? "warn" : connected ? "ok" : test && !test.ok ? "err" : "info";
  const Check = ({ ok, title, text }: { ok: boolean | null; title: string; text: string }) => (
    <li className="flex gap-3 rounded-xl border border-slate-200 bg-white p-3.5">
      <span
        className={`mt-0.5 grid h-8 w-8 shrink-0 place-items-center rounded-lg ${
          ok === null ? "bg-slate-100 text-slate-400" : ok ? "bg-emerald-50 text-emerald-700" : "bg-amber-50 text-amber-700"
        }`}
      >
        {ok === null ? <Loader2 className="h-4 w-4" /> : ok ? <CheckCircle2 className="h-4 w-4" /> : <AlertTriangle className="h-4 w-4" />}
      </span>
      <span className="min-w-0">
        <b className="block text-sm text-slate-900">{title}</b>
        <span className="text-xs leading-relaxed text-slate-500">{text}</span>
      </span>
    </li>
  );
  const steps = [
    [
      "Crea la app en Zoom",
      "Entra a marketplace.zoom.us con la cuenta de la academia → Develop → Build App → «Server-to-Server OAuth» para crear reuniones y leer asistencia.",
    ],
    [
      "Agrega los permisos (scopes)",
      "meeting:write:admin, meeting:read:admin, user:read:admin y report:read:admin (requiere plan Pro o superior para leer participantes).",
    ],
    [
      "Configura las variables del servidor",
      "Agrega ZOOM_ACCOUNT_ID, ZOOM_CLIENT_ID, ZOOM_CLIENT_SECRET y ZOOM_HOST_EMAIL en tus variables de entorno (y ZOOM_SDK_KEY / ZOOM_SDK_SECRET de una app Meeting SDK para la sala web embebida).",
    ],
    ["Activa la app y reinicia", "En Zoom pulsa «Activate your app» y reinicia el servidor Node.js para cargar las credenciales."],
    [
      "Configura el webhook (opcional)",
      "En Event Subscriptions agrega «Meeting has ended» con la URL de abajo y guarda el Secret Token en ZOOM_WEBHOOK_SECRET.",
    ],
    ["Verifica aquí", "Pulsa «Probar conexión». Desde «Calendario y asistencia» podrás generar reuniones de Zoom automáticamente."],
  ];
  return (
    <div className="space-y-5">
      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
        <div className="flex flex-wrap items-center justify-between gap-4 bg-gradient-to-r from-[#174063] to-[#0a8fa8] px-5 py-5 text-white">
          <div className="flex items-center gap-4">
            <span className="grid h-12 w-12 place-items-center rounded-xl bg-white/15">
              <Video className="h-6 w-6" />
            </span>
            <div>
              <p className="text-xs uppercase tracking-wider text-white/70">Integración oficial · Server-to-Server OAuth + Web SDK</p>
              <h3 className="text-lg font-semibold">Conexión con Zoom</h3>
              <span
                className={`mt-1 inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                  tone === "ok"
                    ? "bg-emerald-50 text-emerald-700"
                    : tone === "err"
                      ? "bg-red-50 text-red-700"
                      : tone === "warn"
                        ? "bg-amber-50 text-amber-800"
                        : "bg-white/90 text-[#174063]"
                }`}
              >
                {status}
              </span>
            </div>
          </div>
          <button
            type="button"
            className="inline-flex items-center gap-2 rounded-xl bg-white px-4 py-2 text-xs font-extrabold text-[#174063] hover:bg-cyan-50 disabled:opacity-60 cursor-pointer"
            onClick={runTest}
            disabled={testing || !cfg}
          >
            {testing ? <Loader2 className="h-4 w-4 animate-spin" /> : <RefreshCw className="h-4 w-4" />}
            Probar conexión
          </button>
        </div>
        <div className="grid gap-3 p-5 md:grid-cols-2">
          <ul className="grid gap-3">
            <Check
              ok={cfg ? cfg.configured : null}
              title="Credenciales Server-to-Server en el servidor"
              text={cfg?.configured ? "ZOOM_ACCOUNT_ID, ZOOM_CLIENT_ID y ZOOM_CLIENT_SECRET están cargadas." : "Faltan variables de entorno."}
            />
            <Check
              ok={cfg ? Boolean(cfg.sdkConfigured) : null}
              title="Visor Web Embebido (Meeting SDK)"
              text={
                cfg?.sdkConfigured
                  ? "ZOOM_SDK_KEY y ZOOM_SDK_SECRET activas: los alumnos verán Zoom dentro de la web."
                  : "Pendiente: agrega ZOOM_SDK_KEY y ZOOM_SDK_SECRET en el servidor."
              }
            />
            <Check
              ok={test ? test.ok || test.step === "cuenta" : cfg?.configured ? null : false}
              title="Autenticación con Zoom"
              text={
                !test
                  ? "Pulsa «Probar conexión» para verificarla."
                  : test.step === "oauth" || test.step === "credenciales"
                    ? test.message
                    : "Zoom aceptó las credenciales y entregó un token."
              }
            />
            <Check
              ok={test ? test.ok : cfg?.configured ? null : false}
              title={`Cuenta anfitriona (${cfg?.host || "me"})`}
              text={
                test?.ok && test.account
                  ? `${test.account.name || ""} ${test.account.email ? `· ${test.account.email}` : ""}${test.account.timezone ? ` · zona ${test.account.timezone}` : ""}`.trim()
                  : test && !test.ok && test.step === "cuenta"
                    ? test.message
                    : "Se verifica junto con la prueba de conexión."
              }
            />
            <Check
              ok={cfg ? cfg.webhook : null}
              title="Webhook de asistencia"
              text={cfg?.webhook ? "Activo: la asistencia se importa al terminar cada reunión." : "Opcional. Sin webhook usa «Traer asistencia desde Zoom»."}
            />
          </ul>
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 text-sm">
            <b className="block text-slate-900">URL del webhook</b>
            <p className="mt-1 text-xs text-slate-500">Pégala en Zoom (Event Subscriptions). Debe usar HTTPS.</p>
            <div className="mt-2 flex items-center gap-2">
              <code className="min-w-0 flex-1 truncate rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs">{webhookUrl}</code>
              <button
                type="button"
                className={ghost}
                onClick={() => {
                  navigator.clipboard
                    ?.writeText(webhookUrl)
                    .then(() => {
                      setCopied(true);
                      window.clearTimeout(copyTimerRef.current);
                      copyTimerRef.current = window.setTimeout(() => setCopied(false), 1800);
                    })
                    .catch(() => {});
                }}
              >
                {copied ? "Copiado" : "Copiar"}
              </button>
            </div>
            {!cfg?.webhookUrl && <p className="mt-2 text-xs text-amber-700">Define APP_URL en el servidor para mostrar aquí tu dominio público.</p>}
            <p className="mt-3 text-xs leading-relaxed text-slate-500">
              Las credenciales solo viven en las variables de entorno del servidor; este panel nunca las muestra ni las guarda en el navegador.
            </p>
          </div>
        </div>
      </div>

      <div className="rounded-2xl border border-slate-200 bg-white p-5">
        <h3 className="mb-4 text-sm font-semibold text-slate-900">Cómo conectar Zoom paso a paso</h3>
        <ol className="grid gap-3 md:grid-cols-2">
          {steps.map(([t, d], i) => (
            <li key={t} className="flex gap-3 rounded-xl border border-slate-200 p-3.5">
              <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-cyan-50 text-sm font-bold text-[#0a8fa8]">{i + 1}</span>
              <span>
                <b className="block text-sm text-slate-900">{t}</b>
                <span className="text-xs leading-relaxed text-slate-500">{d}</span>
              </span>
            </li>
          ))}
        </ol>
      </div>

      {failing.length > 0 && (
        <div className="rounded-2xl border border-slate-200 bg-white p-5">
          <h3 className="mb-3 text-sm font-semibold text-slate-900">Clases pendientes de sincronizar ({failing.length})</h3>
          <ul className="divide-y divide-slate-100">
            {failing.map((s) => (
              <li key={s.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-sm">
                <span className="min-w-0">
                  <b>{s.title}</b>{" "}
                  <span className="text-xs text-slate-400">
                    {dayKey(s.startsAt)} · {hhmm(s.startsAt)}
                  </span>
                  {s.syncError && <span className="block text-xs text-red-600">{s.syncError}</span>}
                </span>
                <button type="button" className={ghost} onClick={() => onRetry(s.id)}>
                  <RefreshCw className="h-4 w-4" />
                  Reintentar
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
      <div className="rounded-2xl border border-slate-200 bg-white p-5">
        <div className="mb-3 flex items-center justify-between">
          <h3 className="text-sm font-semibold text-slate-900">Registro de sincronizaciones</h3>
          <label className="flex items-center gap-1.5 text-xs text-slate-500">
            <input type="checkbox" checked={errs} onChange={(e) => setErrs(e.target.checked)} />
            Solo errores
          </label>
        </div>
        {log.length === 0 ? (
          <p className="text-sm text-slate-500">Todavía no hay sincronizaciones.</p>
        ) : (
          <ul className="divide-y divide-slate-100 text-xs">
            {log.map((l) => (
              <li key={l.id} className="flex flex-wrap items-center gap-2 py-2">
                <span className={`rounded-full px-2 py-0.5 font-semibold ${l.ok ? "bg-emerald-50 text-emerald-700" : "bg-red-50 text-red-700"}`}>
                  {l.ok ? "OK" : "Error"}
                </span>
                <span className="text-slate-400">{new Date(l.createdAt).toLocaleString("es-PE", { timeZone: "America/Lima" })}</span>
                <span className="font-medium text-slate-700">{l.action}</span>
                <span className="text-slate-500">{l.title || "—"}</span>
                {!l.ok && <span className="basis-full text-red-600">{l.message}</span>}
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
};
