import React, { useMemo, useState } from "react";
import {
  BookOpenCheck,
  CalendarDays,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Compass,
  FileSpreadsheet,
  Flame,
  GraduationCap,
  Landmark,
  PenLine,
  PlayCircle,
  Sparkles,
  Timer,
  Video,
} from "lucide-react";
import { ClassItem, Exam } from "../types";
import { parseDate } from "../lib/dates";

// Panel principal: el menú ordenado por tipo de actividad + la semana en un vistazo.
// No muestra el contenido de cada sección: solo lleva a ella.

interface Props {
  userName?: string;
  careerName?: string;
  groupName?: string;
  motivationalPhrase?: string;
  weekArea?: string | null;
  classes: ClassItem[];
  exams?: Exam[];
  onNavigateTab: (tab: string) => void;
  onSelectClass: (c: ClassItem) => void;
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

type Evento = { id: string; tipo: "clase" | "examen" | "simulacro"; titulo: string; fecha: Date; clase?: ClassItem };

const inicioSemana = (d: Date) => {
  const x = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  const dow = (x.getDay() + 6) % 7; // lunes = 0
  x.setDate(x.getDate() - dow);
  return x;
};
const mismoDia = (a: Date, b: Date) => a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();

const estiloEvento = {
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
  onNavigateTab,
  onSelectClass,
}) => {
  const [abierto, setAbierto] = useState<string | null>(null);
  const [semana, setSemana] = useState(() => inicioSemana(new Date()));
  const hoy = new Date();

  const eventos = useMemo(() => {
    const list: Evento[] = [];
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
      list.push({ id: `s-${e.id}`, tipo: "simulacro", titulo: e.title, fecha: d });
    });
    return list;
  }, [classes, exams]);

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
    if (e.clase) onSelectClass(e.clase);
    else onNavigateTab("simulacro");
  };

  return (
    <div className="space-y-6 max-w-7xl mx-auto pb-16">
      {/* Saludo */}
      <div className="relative overflow-hidden rounded-3xl bg-gradient-to-r from-[#174063] via-[#0a8fa8] to-[#00BBA7] p-6 md:p-7 text-white shadow-xl">
        <div className="relative z-10 space-y-2 md:pr-48">
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight">¡Hola, {userName}! 👋</h1>
          {(careerName || groupName) && (
            <div className="flex flex-wrap gap-2 text-xs">
              {careerName && <span className="px-2.5 py-1 rounded-full bg-white/10 border border-white/20 font-bold">🎓 {careerName}</span>}
              {groupName && <span className="px-2.5 py-1 rounded-full bg-white/10 border border-white/20 font-bold">👥 {groupName}</span>}
            </div>
          )}
          <p className="text-white/80 text-sm italic">“{motivationalPhrase || "Cada sesión te acerca un paso más a tu plaza."}”</p>
          {weekArea && (
            <button
              type="button"
              onClick={() => onNavigateTab("mis-clases")}
              className="mt-1 inline-flex items-center gap-2 rounded-full bg-cyan-300 px-3.5 py-1.5 text-xs font-black text-[#0b2540] shadow-[0_0_16px_rgba(34,211,238,.85)] hover:scale-[1.03] transition"
            >
              <Sparkles className="h-4 w-4" /> Esta semana: {weekArea}
            </button>
          )}
        </div>
        <img src="/cayces-hub-lobo.png" alt="Lobo CAYCES" className="hidden md:block absolute right-6 bottom-1 w-36 hub-float pointer-events-none drop-shadow-[0_16px_18px_rgba(0,0,0,.25)]" />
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
                className="flex w-full items-center gap-4 p-5 text-left hover:bg-slate-50"
              >
                <span className={`rounded-2xl bg-gradient-to-br ${g.tone} p-3 text-white shadow-md`}>
                  <Icon className="h-7 w-7" />
                </span>
                <span className="flex-1 min-w-0">
                  <span className="block text-lg font-black text-[#174063]">{g.titulo}</span>
                  <span className="block text-xs text-slate-500">{g.subtitulo}</span>
                </span>
                <ChevronDown className={`h-5 w-5 text-slate-400 transition-transform ${open ? "rotate-180" : ""}`} />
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
                        className="flex items-center gap-3 rounded-2xl border border-slate-100 p-3 text-left hover:border-[#00B9D3] hover:bg-cyan-50/40 transition"
                      >
                        <span className={`shrink-0 rounded-xl bg-gradient-to-br ${s.tone} p-2 text-white`}>
                          <SIcon className="h-5 w-5" />
                        </span>
                        <span className="min-w-0">
                          <span className="block text-sm font-extrabold text-slate-800">{s.label}</span>
                          <span className="block text-[11px] text-slate-500">{s.hint}</span>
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
            <button type="button" onClick={() => moverSemana(-1)} className="rounded-lg border border-slate-200 p-1.5 text-slate-500 hover:bg-slate-50" aria-label="Semana anterior">
              <ChevronLeft className="h-4 w-4" />
            </button>
            <button type="button" onClick={() => setSemana(inicioSemana(new Date()))} className="rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-bold text-slate-600 hover:bg-slate-50">
              Hoy
            </button>
            <button type="button" onClick={() => moverSemana(1)} className="rounded-lg border border-slate-200 p-1.5 text-slate-500 hover:bg-slate-50" aria-label="Semana siguiente">
              <ChevronRight className="h-4 w-4" />
            </button>
            <button type="button" onClick={() => onNavigateTab("calendario")} className="ml-1 rounded-lg bg-[#174063] px-3 py-1.5 text-xs font-bold text-white hover:opacity-90">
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
                        className={`flex w-full items-center gap-1 rounded-lg border px-1.5 py-1 text-left text-[10px] font-bold leading-tight ${st.cls} hover:brightness-95`}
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
          {(["clase", "examen", "simulacro"] as const).map((t) => {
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
  );
};
