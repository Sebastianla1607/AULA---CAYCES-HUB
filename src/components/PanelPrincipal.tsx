import React, { useMemo, useState } from "react";
import {
  BookOpenCheck,
  CalendarDays,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Clock,
  Compass,
  FileSpreadsheet,
  Flame,
  GraduationCap,
  Landmark,
  ListChecks,
  PenLine,
  PlayCircle,
  Radio,
  Rocket,
  Timer,
  Video,
} from "lucide-react";
import { ClassItem, Exam, StudentProgressData } from "../types";
import type { LiveSession } from "../lib/liveApi";
import { parseDate } from "../lib/dates";
import { normalizeClassThematicArea } from "../lib/classCatalog";

interface Props {
  userName?: string;
  careerName?: string;
  groupName?: string;
  motivationalPhrase?: string;
  weekArea?: string | null;
  classes: ClassItem[];
  exams?: Exam[];
  liveSessions?: LiveSession[];
  studentProgress?: StudentProgressData | null;
  onNavigateTab: (tab: string) => void;
  onSelectClass: (c: ClassItem) => void;
  onStartExam?: (e: Exam) => void;
}

type Seccion = { tab: string; label: string; hint: string; icon: any; tone: string };

const GRUPOS: { id: string; titulo: string; subtitulo: string; icon: any; tone: string; secciones: Seccion[] }[] = [
  {
    id: "ver",
    titulo: "Para ver y estudiar",
    subtitulo: "Clases, videos y normativa",
    icon: PlayCircle,
    tone: "from-[#174063] to-[#00B9D3]",
    secciones: [
      { tab: "en-vivo", label: "Clases en vivo (Zoom)", hint: "Entra al Zoom dentro del aula", icon: Radio, tone: "from-red-600 to-rose-500" },
      { tab: "mis-clases", label: "Mis clases", hint: "Clases de tus docentes", icon: GraduationCap, tone: "from-[#174063] to-[#00B9D3]" },
      { tab: "classes", label: "Videoteca", hint: "Videos educativos por área", icon: Video, tone: "from-[#0a8fa8] to-[#00B9D3]" },
      { tab: "biblioteca", label: "Normas MINSA", hint: "Rutas por Dirección del MINSA", icon: Landmark, tone: "from-[#174063] to-[#0a8fa8]" },
      { tab: "areas", label: "Áreas temáticas", hint: "Investigación y más", icon: Compass, tone: "from-[#00BBA7] to-[#12b886]" },
    ],
  },
  {
    id: "resolver",
    titulo: "Para resolver y practicar",
    subtitulo: "Recursos interactivos, banqueos y simulacros",
    icon: PenLine,
    tone: "from-[#f97316] to-[#ef4f5f]",
    secciones: [
      { tab: "normateca", label: "Normateca MINSA", hint: "Normas interactivas para resolver", icon: BookOpenCheck, tone: "from-[#174063] to-[#00B9D3]" },
      { tab: "banqueo", label: "Jueves de banqueo", hint: "Práctica intensiva", icon: Flame, tone: "from-[#f59e0b] to-[#f97316]" },
      { tab: "simulacro", label: "Simulacro", hint: "100 preguntas", icon: Timer, tone: "from-[#ef4f5f] to-[#f97393]" },
      { tab: "mis-clases", label: "Exámenes post clase", hint: "Dentro de cada clase", icon: FileSpreadsheet, tone: "from-[#7c3aed] to-[#a855f7]" },
    ],
  },
];

const DIAS = ["Lun", "Mar", "Mié", "Jue", "Vie", "Sáb", "Dom"];

type Evento = { id: string; tipo: "clase" | "examen" | "simulacro" | "zoom"; titulo: string; fecha: Date; clase?: ClassItem; exam?: Exam; isLive?: boolean };

type PendingActivity = {
  id: string;
  category: "calificada" | "practica";
  kindLabel: string;
  title: string;
  subtitle: string;
  dateLabel?: string;
  isLive?: boolean;
  clase?: ClassItem;
  exam?: Exam;
  targetTab?: string;
};

const inicioSemana = (d: Date) => {
  const x = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  const dow = (x.getDay() + 6) % 7;
  x.setDate(x.getDate() - dow);
  return x;
};
const mismoDia = (a: Date, b: Date) => a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();

const estiloEvento = {
  zoom: { cls: "bg-red-50 text-red-700 border-red-200", icon: Radio, label: "Zoom en vivo" },
  clase: { cls: "bg-cyan-50 text-cyan-800 border-cyan-200", icon: Video, label: "Clase" },
  examen: { cls: "bg-violet-50 text-violet-800 border-violet-200", icon: FileSpreadsheet, label: "Examen" },
  simulacro: { cls: "bg-rose-50 text-rose-700 border-rose-200", icon: Timer, label: "Simulacro" },
} as const;

export const PanelPrincipal: React.FC<Props> = ({
  userName,
  careerName,
  groupName,
  motivationalPhrase,
  weekArea,
  classes,
  exams = [],
  liveSessions = [],
  studentProgress,
  onNavigateTab,
  onSelectClass,
  onStartExam,
}) => {
  const [abierto, setAbierto] = useState<string | null>(null);
  const [semana, setSemana] = useState(() => inicioSemana(new Date()));
  const [activityFilter, setActivityFilter] = useState<"todas" | "calificada" | "practica">("todas");
  const hoy = new Date();

  const eventos = useMemo(() => {
    const list: Evento[] = [];
    liveSessions
      .filter((s) => s.status !== "cancelada")
      .forEach((s) => {
        const d = new Date(s.startsAt);
        if (Number.isNaN(d.getTime())) return;
        list.push({ id: `z-${s.id}`, tipo: "zoom", titulo: s.title, fecha: d, isLive: s.status === "en_vivo" });
      });
    classes.forEach((c) => {
      const d = parseDate(c.date);
      if (!d) return;
      list.push({ id: `c-${c.id}`, tipo: "clase", titulo: c.title, fecha: d, clase: c });
      const exs: any[] = (c as any).classExams || ((c as any).classExam ? [(c as any).classExam] : []);
      exs.forEach((ex) => list.push({ id: `x-${ex.id}`, tipo: "examen", titulo: `Examen: ${c.title}`, fecha: d, clase: c }));
    });
    exams.forEach((e) => {
      const opens = (e as any).opensAt ? new Date((e as any).opensAt) : null;
      const d = opens || parseDate(e.dateCreated);
      if (!d) return;
      list.push({ id: `s-${e.id}`, tipo: "simulacro", titulo: e.title, fecha: d, exam: e });
    });
    return list;
  }, [liveSessions, classes, exams]);

  // Actividades semanales pendientes (Calificadas vs De práctica)
  const pendingActivities = useMemo<PendingActivity[]>(() => {
    const doneExamIds = new Set((studentProgress?.examResults || []).map((r) => String(r.examId)));
    const classProg = studentProgress?.classProgress || {};
    const list: PendingActivity[] = [];

    liveSessions
      .filter((s) => s.status === "en_vivo" || s.status === "programada")
      .slice(0, 3)
      .forEach((s) => {
        const hh = new Date(s.startsAt).toLocaleTimeString("es-PE", { hour: "2-digit", minute: "2-digit", timeZone: "America/Lima" });
        list.push({
          id: `zoom-${s.id}`,
          category: "practica",
          kindLabel: s.status === "en_vivo" ? "EN VIVO AHORA" : "Zoom programado",
          title: s.title,
          subtitle: s.teacherName || "Clase en vivo por Zoom",
          dateLabel: s.status === "en_vivo" ? "En curso" : `${hh} h`,
          isLive: s.status === "en_vivo",
          targetTab: "en-vivo",
        });
      });

    // 1. Simulacros abiertos pendientes
    exams.forEach((e: any) => {
      if (e.trialLocked || e.notYetOpen || e.isClosed) return;
      if (doneExamIds.has(String(e.id))) return;
      list.push({
        id: `sim-${e.id}`,
        category: "calificada",
        kindLabel: "Simulacro",
        title: e.title,
        subtitle: e.thematicArea || "Simulacro SERUMS",
        dateLabel: e.closesAt ? `Cierra ${new Date(e.closesAt).toLocaleDateString("es-PE", { day: "numeric", month: "short" })}` : "Disponible",
        exam: e,
        targetTab: "simulacro",
      });
    });

    // 2. Exámenes post-clase pendientes
    classes.forEach((c: any) => {
      if (c.trialLocked) return;
      const exs: any[] = c.classExams || (c.classExam ? [c.classExam] : []);
      exs.forEach((ex) => {
        if (!ex?.id || doneExamIds.has(String(ex.id))) return;
        list.push({
          id: `cex-${ex.id}`,
          category: "calificada",
          kindLabel: "Examen post clase",
          title: ex.title || `Examen: ${c.title}`,
          subtitle: c.thematicArea || "Evaluación de clase",
          dateLabel: c.date || "Pendiente",
          clase: c,
        });
      });
    });

    // 3. Clases pendientes de práctica (prioriza el área de la semana)
    const pendingClasses = classes
      .filter((c: any) => {
        if (c.trialLocked) return false;
        const days = c.days || [];
        if (days.length > 0) {
          return days.some((d: any) => !classProg[`${c.id}::${d.id}`]?.isCompleted);
        }
        return !Object.keys(classProg).some((k) => k.startsWith(`${c.id}::`) && classProg[k]?.isCompleted);
      })
      .sort((a, b) => {
        const aw = weekArea && normalizeClassThematicArea(a.thematicArea) === normalizeClassThematicArea(weekArea) ? 1 : 0;
        const bw = weekArea && normalizeClassThematicArea(b.thematicArea) === normalizeClassThematicArea(weekArea) ? 1 : 0;
        if (aw !== bw) return bw - aw;
        const da = parseDate(a.date)?.getTime() || 0;
        const db = parseDate(b.date)?.getTime() || 0;
        return db - da;
      })
      .slice(0, 6);

    pendingClasses.forEach((c) => {
      list.push({
        id: `cls-${c.id}`,
        category: "practica",
        kindLabel: c.section === "mis_clases" ? "Clase" : "Videoteca",
        title: c.title,
        subtitle: c.thematicArea,
        dateLabel: c.date || "Disponible",
        clase: c,
      });
    });

    return list;
  }, [liveSessions, classes, exams, studentProgress, weekArea]);

  const filteredActivities = useMemo(() => {
    if (activityFilter === "todas") return pendingActivities;
    return pendingActivities.filter((a) => a.category === activityFilter);
  }, [pendingActivities, activityFilter]);

  const dias = Array.from({ length: 7 }, (_, i) => {
    const d = new Date(semana);
    d.setDate(semana.getDate() + i);
    return { fecha: d, eventos: eventos.filter((e) => mismoDia(e.fecha, d)) };
  });
  const totalSemana = dias.reduce((a, d) => a + d.eventos.length, 0);
  const fin = new Date(semana);
  fin.setDate(semana.getDate() + 6);
  const rango = `${semana.getDate()} ${semana.toLocaleDateString("es-PE", { month: "short" })} – ${fin.getDate()} ${fin.toLocaleDateString("es-PE", { month: "short" })}`;

  const moverSemana = (n: number) => {
    const d = new Date(semana);
    d.setDate(d.getDate() + n * 7);
    setSemana(d);
  };

  const abrirEvento = (e: Evento) => {
    if (e.tipo === "zoom") onNavigateTab("en-vivo");
    else if (e.clase) onSelectClass(e.clase);
    else if (e.exam && onStartExam) onStartExam(e.exam);
    else onNavigateTab("simulacro");
  };

  const openActivity = (a: PendingActivity) => {
    if (a.clase) onSelectClass(a.clase);
    else if (a.exam && onStartExam) onStartExam(a.exam);
    else if (a.targetTab) onNavigateTab(a.targetTab);
  };

  return (
    <div className="max-w-[1440px] mx-auto pb-28">
      <div className="grid grid-cols-1 xl:grid-cols-[minmax(0,1fr)_355px] gap-6 items-start">
        {/* ==================== COLUMNA IZQUIERDA ==================== */}
        <div className="space-y-5 min-w-0">
          {/* Saludo (mantiene identidad azul/turquesa CAYCES) */}
          <div className="relative overflow-hidden rounded-3xl bg-gradient-to-r from-[#174063] via-[#0a8fa8] to-[#00BBA7] p-6 md:p-7 text-white shadow-xl">
            <div className="relative z-10 space-y-2.5 md:pr-44">
              <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight">¡Hola, {userName}! 👋</h1>
              {(careerName || groupName) && (
                <div className="flex flex-wrap gap-2 text-xs">
                  {careerName && <span className="px-2.5 py-1 rounded-full bg-white/12 border border-white/20 font-bold">🎓 {careerName}</span>}
                  {groupName && <span className="px-2.5 py-1 rounded-full bg-white/12 border border-white/20 font-bold">👥 {groupName}</span>}
                </div>
              )}
              <p className="text-white/85 text-sm italic">“{motivationalPhrase || "Cada sesión te acerca un paso más a tu plaza."}”</p>
              {weekArea && (
                <button
                  type="button"
                  onClick={() => onNavigateTab("mis-clases")}
                  className="mt-1 inline-flex items-center gap-2 rounded-full bg-cyan-300 px-3.5 py-1.5 text-xs font-black text-[#0b2540] shadow-[0_0_18px_rgba(34,211,238,.85)] hover:scale-[1.03] transition cursor-pointer"
                >
                  <Rocket className="h-3.5 w-3.5" /> Esta semana: {weekArea}
                </button>
              )}
            </div>
            <img
              src="/cayces-hub-lobo.png"
              alt="Lobo CAYCES"
              className="hidden md:block absolute right-6 bottom-1 w-36 hub-float pointer-events-none drop-shadow-[0_16px_18px_rgba(0,0,0,.25)]"
            />
          </div>

          {/* Menú ordenado por tipo de actividad */}
          <div className="grid items-start gap-4 md:grid-cols-2">
            {GRUPOS.map((g) => {
              const Icon = g.icon;
              const open = abierto === g.id;
              return (
                <div key={g.id} className={`rounded-3xl bg-white border shadow-sm overflow-hidden transition ${open ? "border-[#00B9D3] shadow-lg" : "border-slate-200"}`}>
                  <button
                    type="button"
                    onClick={() => setAbierto(open ? null : g.id)}
                    className="flex w-full items-center gap-4 p-4 sm:p-5 text-left hover:bg-slate-50 cursor-pointer"
                  >
                    <span className={`rounded-2xl bg-gradient-to-br ${g.tone} p-3 text-white shadow-md shrink-0`}>
                      <Icon className="h-6 w-6 sm:h-7 sm:w-7" />
                    </span>
                    <span className="flex-1 min-w-0">
                      <span className="block text-base sm:text-lg font-black text-[#174063] truncate">{g.titulo}</span>
                      <span className="block text-xs text-slate-500 truncate">{g.subtitulo}</span>
                    </span>
                    <ChevronDown className={`h-5 w-5 text-slate-400 transition-transform shrink-0 ${open ? "rotate-180" : ""}`} />
                  </button>
                  {open && (
                    <div className="grid gap-2 border-t border-slate-100 p-3 sm:grid-cols-2">
                      {g.secciones.map((s) => {
                        const SIcon = s.icon;
                        return (
                          <button
                            key={s.label}
                            type="button"
                            onClick={() => onNavigateTab(s.tab)}
                            className="flex items-center gap-3 rounded-2xl border border-slate-100 p-3 text-left hover:border-[#00B9D3] hover:bg-cyan-50/40 transition cursor-pointer"
                          >
                            <span className={`shrink-0 rounded-xl bg-gradient-to-br ${s.tone} p-2 text-white`}>
                              <SIcon className="h-4 w-4" />
                            </span>
                            <span className="min-w-0">
                              <span className="block text-xs sm:text-sm font-extrabold text-slate-800 truncate">{s.label}</span>
                              <span className="block text-[11px] text-slate-500 truncate">{s.hint}</span>
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          {/* Calendario de la semana */}
          <div className="rounded-3xl bg-white border border-slate-200 shadow-sm p-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <CalendarDays className="h-5 w-5 text-[#00B9D3]" />
                <h2 className="text-base font-black text-[#174063]">Tu semana</h2>
                <span className="text-xs font-semibold text-slate-400">
                  {rango} · {totalSemana} {totalSemana === 1 ? "actividad" : "actividades"}
                </span>
              </div>
              <div className="flex items-center gap-1.5">
                <button type="button" onClick={() => moverSemana(-1)} className="rounded-lg border border-slate-200 p-1.5 text-slate-500 hover:bg-slate-50 cursor-pointer" aria-label="Semana anterior">
                  <ChevronLeft className="h-4 w-4" />
                </button>
                <button type="button" onClick={() => setSemana(inicioSemana(new Date()))} className="rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-bold text-slate-600 hover:bg-slate-50 cursor-pointer">
                  Hoy
                </button>
                <button type="button" onClick={() => moverSemana(1)} className="rounded-lg border border-slate-200 p-1.5 text-slate-500 hover:bg-slate-50 cursor-pointer" aria-label="Semana siguiente">
                  <ChevronRight className="h-4 w-4" />
                </button>
                <button type="button" onClick={() => onNavigateTab("calendario")} className="ml-1 rounded-lg bg-[#174063] px-3 py-1.5 text-xs font-bold text-white hover:opacity-90 cursor-pointer">
                  Ver calendario completo
                </button>
              </div>
            </div>

            <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-7">
              {dias.map(({ fecha, eventos: evs }, i) => {
                const esHoy = mismoDia(fecha, hoy);
                return (
                  <div key={i} className={`min-h-[96px] rounded-2xl border p-2 ${esHoy ? "border-[#00B9D3] bg-cyan-50/40" : "border-slate-100 bg-slate-50/50"}`}>
                    <div className="mb-1.5 flex items-baseline justify-between">
                      <span className={`text-[11px] font-bold uppercase ${esHoy ? "text-[#0a8fa8]" : "text-slate-400"}`}>{DIAS[i]}</span>
                      <span className={`text-sm font-black ${esHoy ? "text-[#0a8fa8]" : "text-slate-600"}`}>{fecha.getDate()}</span>
                    </div>
                    <div className="space-y-1">
                      {evs.slice(0, 3).map((e) => {
                        const st = estiloEvento[e.tipo];
                        const EIcon = st.icon;
                        return (
                          <button
                            key={e.id}
                            type="button"
                            onClick={() => abrirEvento(e)}
                            title={e.titulo}
                            className={`flex w-full items-center gap-1 rounded-lg border px-1.5 py-1 text-left text-[10px] font-bold leading-tight ${st.cls} hover:brightness-95 cursor-pointer`}
                          >
                            <EIcon className="h-3 w-3 shrink-0" />
                            <span className="truncate">{e.titulo}</span>
                          </button>
                        );
                      })}
                      {evs.length > 3 && (
                        <button type="button" onClick={() => onNavigateTab("calendario")} className="text-[10px] font-bold text-slate-400 hover:text-slate-600">
                          +{evs.length - 3} más
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
            <div className="mt-3 flex flex-wrap gap-3 text-[11px] font-semibold text-slate-500">
              {(["zoom", "clase", "examen", "simulacro"] as const).map((t) => {
                const st = estiloEvento[t];
                return (
                  <span key={t} className="inline-flex items-center gap-1">
                    <span className={`inline-block h-2.5 w-2.5 rounded-full border ${st.cls}`} /> {st.label}
                  </span>
                );
              })}
            </div>
          </div>
        </div>

        {/* ==================== COLUMNA DERECHA: ACTIVIDADES SEMANALES ==================== */}
        <aside className="rounded-3xl bg-white border border-slate-200 shadow-sm overflow-hidden flex flex-col xl:sticky xl:top-24">
          {/* Header azul marino */}
          <div className="bg-gradient-to-r from-[#174063] to-[#0a8fa8] px-5 py-3.5 text-white flex items-center gap-2.5">
            <ListChecks className="w-5 h-5 text-cyan-200 shrink-0" />
            <h2 className="text-base font-extrabold tracking-tight">Actividades semanales</h2>
          </div>

          {/* Filtros */}
          <div className="px-4 py-3 border-b border-slate-100 flex items-center gap-2 flex-wrap bg-slate-50/50">
            <span className="text-xs font-bold text-slate-500 mr-0.5">Filtrar:</span>
            {(
              [
                { id: "todas", label: "Todas" },
                { id: "calificada", label: "Calificadas" },
                { id: "practica", label: "De práctica" },
              ] as const
            ).map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => setActivityFilter(f.id)}
                className={`px-3 py-1 rounded-full text-xs font-bold transition-colors cursor-pointer ${
                  activityFilter === f.id
                    ? "bg-[#0a8fa8] text-white shadow-xs"
                    : "bg-white border border-slate-200 text-slate-600 hover:bg-slate-100"
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>

          {/* Contenido */}
          <div className="p-4 flex-1 min-h-[290px] max-h-[460px] overflow-y-auto">
            {filteredActivities.length === 0 ? (
              <div className="h-full min-h-[250px] flex flex-col items-center justify-center text-center px-4 py-6">
                <div className="w-20 h-20 rounded-3xl bg-cyan-50 border border-cyan-100 flex items-center justify-center mb-4">
                  <CheckCircle2 className="w-10 h-10 text-[#0a8fa8]" />
                </div>
                <p className="text-sm font-extrabold text-[#174063]">
                  No tienes actividades pendientes de entrega
                </p>
                <p className="text-xs text-slate-500 mt-1">
                  ¡Buen trabajo! Todo al día.
                </p>
              </div>
            ) : (
              <div className="space-y-2.5">
                {filteredActivities.map((act) => {
                  const isCal = act.category === "calificada";
                  return (
                    <button
                      key={act.id}
                      type="button"
                      onClick={() => openActivity(act)}
                      className="w-full text-left rounded-2xl border border-slate-200/80 bg-white hover:border-[#00B9D3] hover:bg-cyan-50/30 p-3 transition-all group cursor-pointer"
                    >
                      <div className="flex items-center justify-between gap-2 mb-1">
                        <span
                          className={`inline-flex items-center gap-1 text-[10px] font-extrabold px-2 py-0.5 rounded-full border ${
                            act.isLive
                              ? "bg-red-600 text-white border-red-600 animate-pulse"
                              : isCal
                                ? "bg-violet-50 text-violet-700 border-violet-200"
                                : "bg-cyan-50 text-[#0a8fa8] border-cyan-200"
                          }`}
                        >
                          {act.kindLabel}
                        </span>
                        {act.dateLabel && (
                          <span className="text-[10px] font-semibold text-slate-400 flex items-center gap-1 shrink-0">
                            <Clock className="w-3 h-3" /> {act.dateLabel}
                          </span>
                        )}
                      </div>
                      <p className="text-xs font-extrabold text-[#174063] group-hover:text-[#0a8fa8] line-clamp-2 leading-snug">
                        {act.title}
                      </p>
                      <p className="text-[11px] text-slate-500 mt-0.5 truncate">{act.subtitle}</p>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Pie de Actividades */}
          <div className="px-4 py-3 border-t border-slate-100 bg-slate-50/60 flex items-center justify-between text-xs">
            <span className="text-slate-500 font-semibold flex items-center gap-1.5">
              <CheckCircle2 className="w-3.5 h-3.5 text-slate-400" />
              {filteredActivities.length} {filteredActivities.length === 1 ? "actividad pendiente" : "actividades pendientes"}
            </span>
            <button
              type="button"
              onClick={() => onNavigateTab("perfil")}
              className="font-extrabold text-[#0a8fa8] hover:text-[#174063] cursor-pointer"
            >
              Ver historial
            </button>
          </div>
        </aside>
      </div>
    </div>
  );
};
