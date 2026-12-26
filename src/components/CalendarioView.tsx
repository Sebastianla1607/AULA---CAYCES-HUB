import React, { useMemo, useState } from "react";
import {
  Video,
  CalendarDays,
  Flame,
  FileSpreadsheet,
  ChevronLeft,
  ChevronRight,
  Clock,
  PlayCircle,
  CheckCircle2,
  Calendar as CalendarIcon,
  Layers,
  Radio,
} from "lucide-react";
import { ClassItem, Exam, StudentExamResult } from "../types";
import type { LiveSession } from "../lib/liveApi";

type ViewMode = "month" | "list";

interface CalendarioViewProps {
  classes: ClassItem[];
  exams?: Exam[];
  liveSessions?: LiveSession[];
  studentExamResults?: StudentExamResult[];
  onNavigateTab?: (tab: string) => void;
  onSelectClass?: (classItem: ClassItem) => void;
}

const MONTHS = [
  "Enero", "Febrero", "Marzo", "Abril", "Mayo", "Junio",
  "Julio", "Agosto", "Septiembre", "Octubre", "Noviembre", "Diciembre",
];

import { parseDate } from "../lib/dates";
export { parseDate };

function isSameDay(a: Date | null, b: Date | null): boolean {
  if (!a || !b) return false;
  return a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
}

export const CalendarioView: React.FC<CalendarioViewProps> = ({
  classes,
  exams = [],
  liveSessions = [],
  studentExamResults = [],
  onNavigateTab,
  onSelectClass,
}) => {
  const today = new Date();
  const [viewMode, setViewMode] = useState<ViewMode>("month");
  const [cursor, setCursor] = useState<Date>(new Date(today.getFullYear(), today.getMonth(), 1));

  const events = useMemo(() => {
    const list: Array<{
      id: string;
      classId?: string;
      type: "class" | "classExam" | "exam" | "result" | "banqueo" | "zoom";
      title: string;
      date: Date | null;
      time?: string;
      area?: string;
      done?: boolean;
      isLive?: boolean;
    }> = [];

    // Clases en vivo por Zoom
    liveSessions
      .filter((s) => s.status !== "cancelada")
      .forEach((s) => {
        const d = new Date(s.startsAt);
        if (Number.isNaN(d.getTime())) return;
        const t1 = d.toLocaleTimeString("es-PE", { hour: "2-digit", minute: "2-digit", timeZone: "America/Lima" });
        const t2 = new Date(s.endsAt).toLocaleTimeString("es-PE", { hour: "2-digit", minute: "2-digit", timeZone: "America/Lima" });
        list.push({
          id: `zoom-${s.id}`,
          type: "zoom",
          title: s.status === "en_vivo" ? `EN VIVO: ${s.title}` : `Zoom: ${s.title}`,
          date: d,
          time: `${t1} – ${t2}`,
          area: s.moduleName || s.teacherName || "Zoom en vivo",
          done: s.status === "finalizada",
          isLive: s.status === "en_vivo",
        });
      });

    // Clases (Mis clases y Videoteca) con fecha: se sincronizan solas al publicarse.
    classes.forEach((c) => {
      const d = parseDate(c.date);
      if (!d) return;
      const isMine = (c as any).section === "mis_clases";
      list.push({
        id: c.id,
        type: "class",
        title: isMine ? c.title : `Videoteca: ${c.title}`,
        date: d,
        time: c.time,
        area: c.thematicArea,
        done: c.status === "recorded",
      });
      // Examen(es) post clase: el mismo día de la clase
      const classExams: any[] = (c as any).classExams || (c.classExam ? [c.classExam] : []);
      classExams.forEach((ex) => {
        list.push({
          id: `cx-${ex.id}`,
          classId: c.id,
          type: "classExam",
          title: `Examen post clase: ${c.title}`,
          date: d,
          time: `${ex.questions?.length || 0} preguntas`,
          area: c.thematicArea,
          done: studentExamResults.some((r: any) => r.examId === ex.id),
        });
      });
    });

    // Simulacros: se ubican en su fecha de APERTURA (o en su fecha de publicación).
    exams.forEach((e) => {
      const opens = (e as any).opensAt ? new Date((e as any).opensAt) : null;
      const d = opens || parseDate(e.dateCreated);
      if (!d) return;
      list.push({
        id: e.id,
        type: "exam",
        title: (e as any).notYetOpen ? `Abre: ${e.title}` : e.title,
        date: d,
        time: opens ? opens.toLocaleTimeString("es-PE", { hour: "2-digit", minute: "2-digit" }) : "Simulacro",
        area: e.thematicArea,
        done: e.status === "completed",
      });
      if ((e as any).closesAt) {
        const c = new Date((e as any).closesAt);
        list.push({ id: `close-${e.id}`, type: "exam", title: `Cierra: ${e.title}`, date: c,
          time: c.toLocaleTimeString("es-PE", { hour: "2-digit", minute: "2-digit" }), area: e.thematicArea, done: Boolean((e as any).isClosed) });
      }
    });

    studentExamResults.forEach((r) => {
      const d = r.completedAt ? new Date(r.completedAt) : null;
      if (!d) return;
      list.push({
        id: `result-${r.examId}-${r.completedAt}`,
        type: "result",
        title: `Resultado: ${r.title}`,
        date: d,
        time: "Completado",
        area: r.thematicArea,
        done: true,
      });
    });

    return list.filter((e) => e.date !== null).sort((a, b) => (a.date! > b.date! ? 1 : -1));
  }, [classes, exams, liveSessions, studentExamResults]);

  const openEvent = (ev: { id: string; classId?: string; type: string }) => {
    if (ev.type === "zoom") {
      if (onNavigateTab) onNavigateTab("en-vivo");
      return;
    }
    if ((ev.type === "class" || ev.type === "classExam") && onSelectClass) {
      const cls = classes.find((c) => c.id === (ev.classId || ev.id));
      if (cls) { onSelectClass(cls); return; }
    }
    if (onNavigateTab) onNavigateTab(ev.type === "banqueo" ? "banqueo" : ev.type === "exam" || ev.type === "result" ? "simulacro" : "classes");
  };

  const year = cursor.getFullYear();
  const month = cursor.getMonth();
  const firstDay = new Date(year, month, 1).getDay(); // 0 = domingo
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const startOffset = (firstDay + 6) % 7; // lunes = 0

  const prevMonth = () => setCursor(new Date(year, month - 1, 1));
  const nextMonth = () => setCursor(new Date(year, month + 1, 1));

  const eventIcon = (type: string) => {
    if (type === "zoom") return <Radio className="w-3.5 h-3.5" />;
    if (type === "class") return <Video className="w-3.5 h-3.5" />;
    if (type === "exam" || type === "classExam") return <FileSpreadsheet className="w-3.5 h-3.5" />;
    if (type === "result") return <CheckCircle2 className="w-3.5 h-3.5" />;
    return <Flame className="w-3.5 h-3.5" />;
  };

  const typeColor: Record<string, string> = {
    zoom: "bg-red-50 text-red-700 border-red-200",
    class: "bg-emerald-50 text-emerald-700 border-emerald-200",
    exam: "bg-purple-50 text-purple-700 border-purple-200",
    classExam: "bg-sky-50 text-sky-700 border-sky-200",
    result: "bg-slate-50 text-slate-600 border-slate-200",
    banqueo: "bg-orange-50 text-orange-700 border-orange-200",
  };

  const eventsInMonth = events.filter((e) => e.date && e.date.getMonth() === month && e.date.getFullYear() === year);
  const eventsInList = events.filter((e) => e.date && e.date.getMonth() === month && e.date.getFullYear() === year);

  return (
    <div className="space-y-6 max-w-7xl mx-auto pb-28">
      {/* Header */}
      <div className="relative overflow-hidden rounded-3xl bg-gradient-to-r from-[#174063] via-[#0a8fa8] to-[#00BBA7] p-6 md:p-8 text-white border border-slate-800 shadow-xl">
        <div className="absolute top-0 right-0 -mt-12 -mr-12 w-80 h-80 bg-emerald-500/10 rounded-full blur-3xl pointer-events-none"></div>
        <div className="relative z-10 flex flex-col md:flex-row md:items-center md:justify-between gap-4">
          <div>
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-emerald-500/20 border border-emerald-500/30 text-emerald-300 text-xs font-semibold">
              <CalendarDays className="w-3.5 h-3.5" />
              Mi Calendario
            </div>
            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight mt-2">
              Organiza tu preparación
            </h1>
            <p className="text-slate-300 text-sm mt-1">Clases, exámenes post clase y simulacros: se actualiza solo cada vez que se publica algo.</p>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={() => setViewMode("month")}
              className={`px-3.5 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${viewMode === "month" ? "bg-white text-slate-900" : "bg-white/10 text-white hover:bg-white/20"}`}
            >
              Mes
            </button>
            <button
              onClick={() => setViewMode("list")}
              className={`px-3.5 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${viewMode === "list" ? "bg-white text-slate-900" : "bg-white/10 text-white hover:bg-white/20"}`}
            >
              Lista
            </button>
          </div>
        </div>
      </div>

      <div className="rounded-3xl bg-white border border-slate-200/90 shadow-sm overflow-hidden">
        {/* Barra de navegación del mes */}
        <div className="flex items-center justify-between px-4 sm:px-6 py-4 border-b border-slate-100">
          <button
            onClick={prevMonth}
            className="p-2 rounded-xl border border-slate-200 hover:bg-slate-50 text-slate-600 transition-colors cursor-pointer"
            aria-label="Mes anterior"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <h2 className="text-lg font-extrabold text-slate-900 capitalize">
            {MONTHS[month]} {year}
          </h2>
          <button
            onClick={nextMonth}
            className="p-2 rounded-xl border border-slate-200 hover:bg-slate-50 text-slate-600 transition-colors cursor-pointer"
            aria-label="Mes siguiente"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>

        {viewMode === "month" && (
          <div className="p-4 sm:p-6">
            {/* Días de la semana */}
            <div className="grid grid-cols-7 gap-1.5 mb-2">
              {["Lun", "Mar", "Mié", "Jue", "Vie", "Sáb", "Dom"].map((d) => (
                <div key={d} className="text-center text-[11px] font-bold text-slate-400 uppercase tracking-wider py-1">
                  {d}
                </div>
              ))}
            </div>
            {/* Celdas */}
            <div className="grid grid-cols-7 gap-1.5">
              {Array.from({ length: startOffset }).map((_, i) => (
                <div key={`empty-${i}`} className="min-h-[72px] rounded-2xl bg-slate-50/50" />
              ))}
              {Array.from({ length: daysInMonth }).map((_, i) => {
                const day = i + 1;
                const date = new Date(year, month, day);
                const dayEvents = eventsInMonth.filter((e) => isSameDay(e.date, date));
                const isToday = isSameDay(date, today);
                return (
                  <div
                    key={day}
                    className={`min-h-[72px] rounded-2xl border p-1.5 flex flex-col gap-1 ${
                      isToday ? "border-emerald-400 bg-emerald-50/60" : "border-slate-100 bg-white hover:bg-slate-50"
                    }`}
                  >
                    <span className={`text-xs font-bold ${isToday ? "text-emerald-700" : "text-slate-500"}`}>{day}</span>
                    <div className="space-y-1 overflow-hidden">
                      {dayEvents.slice(0, 3).map((ev) => (
                        <div
                          key={ev.id}
                          onClick={() => {
                            openEvent(ev);
                          }}
                          className={`rounded-lg border px-1.5 py-0.5 text-[9px] font-bold truncate cursor-pointer hover:opacity-80 ${
                            ev.type === "zoom" && !ev.isLive ? "bg-cyan-50 text-[#0a8fa8] border-cyan-200" : typeColor[ev.type]
                          }`}
                          title={ev.title}
                        >
                          {ev.title}
                        </div>
                      ))}
                      {dayEvents.length > 3 && (
                        <div className="text-[9px] font-bold text-slate-400">+{dayEvents.length - 3} más</div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {viewMode === "list" && (
          <div className="p-4 sm:p-6 space-y-2.5">
            {eventsInList.length === 0 && (
              <div className="text-center py-12 space-y-2">
                <CalendarIcon className="w-10 h-10 text-slate-300 mx-auto" />
                <p className="text-sm font-semibold text-slate-400">No hay eventos este mes.</p>
              </div>
            )}
            {eventsInList.map((ev) => (
              <div
                key={ev.id}
                onClick={() => {
                  openEvent(ev);
                }}
                className="flex items-center gap-4 rounded-2xl border border-slate-100 bg-slate-50/60 hover:border-emerald-400 hover:shadow-sm transition-all p-3.5 cursor-pointer"
              >
                <div className={`w-11 h-11 rounded-2xl border flex items-center justify-center shrink-0 ${
                  ev.type === "zoom" && !ev.isLive ? "bg-cyan-50 text-[#0a8fa8] border-cyan-200" : typeColor[ev.type]
                }`}>
                  {eventIcon(ev.type)}
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-extrabold text-slate-900 truncate">{ev.title}</p>
                  <p className="text-[11px] text-slate-500 flex items-center gap-1 mt-0.5">
                    {ev.date ? `${MONTHS[ev.date.getMonth()]} ${ev.date.getDate()}, ${ev.date.getFullYear()}` : "Sin fecha"}
                    {ev.time && <><Clock className="w-3 h-3" /> {ev.time}</>}
                  </p>
                </div>
                {ev.area && (
                  <span className="hidden sm:inline-flex text-[10px] font-bold px-2.5 py-1 rounded-full bg-white border border-slate-200 text-slate-600 shrink-0">
                    {ev.area}
                  </span>
                )}
                {ev.done && <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />}
                <PlayCircle className="w-5 h-5 text-slate-300 group-hover:text-emerald-600 shrink-0" />
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Leyenda */}
      <div className="flex flex-wrap items-center gap-3 text-[11px] font-bold text-slate-500">
        <span className="inline-flex items-center gap-1.5"><Radio className="w-3.5 h-3.5 text-red-600" /> Zoom en vivo</span>
        <span className="inline-flex items-center gap-1.5"><Video className="w-3.5 h-3.5 text-emerald-600" /> Clases</span>
        <span className="inline-flex items-center gap-1.5"><FileSpreadsheet className="w-3.5 h-3.5 text-sky-600" /> Exámenes post clase</span>
        <span className="inline-flex items-center gap-1.5"><FileSpreadsheet className="w-3.5 h-3.5 text-purple-600" /> Simulacros</span>
        <span className="inline-flex items-center gap-1.5"><CheckCircle2 className="w-3.5 h-3.5 text-slate-500" /> Tus resultados</span>
      </div>
    </div>
  );
};