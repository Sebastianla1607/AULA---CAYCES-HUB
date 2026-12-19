import React from "react";
import {
  Sparkles,
  ArrowRight,
  Video,
  BookOpen,
  Eye,
  Play,
  Layers,
  Layers3,
  Stethoscope,
  Library,
  Gamepad2,
  Activity,
  HeartPulse,
  ShieldCheck,
  FileSpreadsheet,
  Flame,
  Lightbulb,
  Calendar,
  CheckCircle2,
  Clock,
  PlayCircle,
  ArrowUpRight,
} from "lucide-react";
import {
  ThematicSegment,
  PerformanceMetrics,
  ClassItem,
  Exam,
  MaterialDocument,
  TransversalTopic,
  FlashcardDeck,
  ClinicalCase,
  LibraryItem,
  H5PContent,
  AreaCard,
  StudyModuleCard,
  DashboardBanner,
  DashboardMessages,
  ContinueActivity,
  NextActivity,
  RecommendedActivity,
  QuickAccess,
} from "../types";

interface DashboardViewProps {
  metrics: PerformanceMetrics;
  selectedThematicSegment?: ThematicSegment;
  onNavigateTab?: (tab: string) => void;
  classes: ClassItem[];
  documents?: MaterialDocument[];
  exams?: Exam[];
  transversalTopics?: TransversalTopic[];
  flashcardDecks?: FlashcardDeck[];
  clinicalCases?: ClinicalCase[];
  libraryItems?: LibraryItem[];
  h5pContents?: H5PContent[];
  areaCards?: AreaCard[];
  studyModules?: StudyModuleCard[];
  banner?: DashboardBanner;
  messages?: DashboardMessages;
  continueActivities?: ContinueActivity[];
  nextActivity?: NextActivity;
  recommendedActivities?: RecommendedActivity[];
  quickAccess?: QuickAccess[];
  userName?: string;
  careerName?: string;
  groupName?: string;
  onStartExam: (exam: Exam) => void;
  onSelectClass?: (classItem: ClassItem) => void;
  onOpenDoc: (docId: string) => void;
  onSelectArea?: (area: AreaCard) => void;
  studentClassProgress?: Record<string, { dayId: string; positionSeconds: number; isCompleted: boolean; updatedAt: string }>;
  lastActivity?: { type: string; title: string; targetTab: string; at: string } | null;
  studentExamHistory?: Array<{ title: string; percentage: number; score: number; passed: boolean; completedAt: string }>;
}

// Map icon names (from CMS data) to lucide components
const iconMap: Record<string, any> = {
  Activity,
  ArrowRight,
  ArrowUpRight,
  BookOpen,
  Calendar,
  CheckCircle2,
  Clock,
  Eye,
  FileSpreadsheet,
  Flame,
  Gamepad2,
  HeartPulse,
  Layers,
  Layers3,
  Library,
  Lightbulb,
  Play,
  PlayCircle,
  ShieldCheck,
  Sparkles,
  Stethoscope,
  Video,
};

// Portadas oficiales CAYCES HUB de las 5 áreas temáticas.
const AREA_COVER_BY_ID: Record<string, string> = {
  "area-salud-publica": "/areas/area-salud-publica.jpg",
  "area-gestion": "/areas/area-gestion-servicios.jpg",
  "area-cuidado": "/areas/area-cuidado-integral.jpg",
  "area-etica": "/areas/area-etica-interculturalidad.jpg",
  "area-investigacion": "/areas/area-investigacion.jpg",
};
const areaCover = (area: { id?: string; name?: string }) => {
  if (area.id && AREA_COVER_BY_ID[area.id]) return AREA_COVER_BY_ID[area.id];
  const n = String(area.name || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  if (n.includes("salud publica")) return AREA_COVER_BY_ID["area-salud-publica"];
  if (n.includes("gestion")) return AREA_COVER_BY_ID["area-gestion"];
  if (n.includes("cuidado")) return AREA_COVER_BY_ID["area-cuidado"];
  if (n.includes("etica")) return AREA_COVER_BY_ID["area-etica"];
  if (n.includes("investigacion")) return AREA_COVER_BY_ID["area-investigacion"];
  return null;
};

// Destinos de la antigua sección "Aprende Jugando" (retirada del aula).
const isRetiredTarget = (t: unknown) => /aprende|flashcard|tarjeta|casos|juego/i.test(String(t || ""));

function getIcon(name: string, fallback: any = Layers) {
  return iconMap[name] || fallback;
}

// Color helpers (CMS values map to Tailwind classes)
const progressColor: Record<string, string> = {
  emerald: "bg-emerald-500",
  blue: "bg-blue-500",
  cyan: "bg-cyan-500",
  amber: "bg-amber-500",
  indigo: "bg-indigo-500",
  rose: "bg-rose-500",
  purple: "bg-purple-500",
  orange: "bg-orange-500",
};

const textColor: Record<string, string> = {
  emerald: "text-emerald-600",
  blue: "text-blue-600",
  cyan: "text-cyan-600",
  amber: "text-amber-600",
  indigo: "text-indigo-600",
  rose: "text-rose-600",
  purple: "text-purple-600",
  orange: "text-orange-600",
};

const hoverBorder: Record<string, string> = {
  emerald: "hover:border-emerald-500",
  blue: "hover:border-blue-500",
  cyan: "hover:border-cyan-500",
  amber: "hover:border-amber-500",
  indigo: "hover:border-indigo-500",
  rose: "hover:border-rose-500",
  purple: "hover:border-purple-500",
  orange: "hover:border-orange-500",
};

const stateBadge: Record<string, { label: string; cls: string; dot: string }> = {
  "en-progreso": { label: "En progreso", cls: "bg-emerald-50 text-emerald-700 border-emerald-200", dot: "bg-emerald-500" },
  pendiente: { label: "Pendiente", cls: "bg-amber-50 text-amber-700 border-amber-200", dot: "bg-amber-500" },
  completado: { label: "Completado", cls: "bg-blue-50 text-blue-700 border-blue-200", dot: "bg-blue-500" },
};

export const DashboardView: React.FC<DashboardViewProps> = ({
  metrics,
  selectedThematicSegment = "Todos",
  onNavigateTab,
  classes,
  documents = [],
  exams = [],
  transversalTopics = [],
  flashcardDecks = [],
  clinicalCases = [],
  libraryItems = [],
  h5pContents = [],
  areaCards = [],
  studyModules = [],
  banner,
  messages,
  continueActivities = [],
  nextActivity,
  recommendedActivities = [],
  quickAccess = [],
  userName = "Estudiante",
  careerName = "CAYCES HUB",
  groupName,
  onStartExam,
  onSelectClass,
  onOpenDoc,
  onSelectArea,
  studentClassProgress = {},
  lastActivity,
  studentExamHistory = [],
}) => {
  const handleNav = (target: string) => {
    if (onNavigateTab) onNavigateTab(target);
  };

  const handleClassClick = (c: ClassItem) => {
    if (onSelectClass) onSelectClass(c);
    handleNav("classes");
  };

  const handleAreaClick = (area: AreaCard) => {
    if (onSelectArea) onSelectArea(area);
    else handleNav("classes");
  };

  // Derived progress indicators from real data
  const totalCards = flashcardDecks.reduce((acc, d) => acc + d.cards.length, 0);
  const reviewedCards = flashcardDecks.reduce((acc, d) => acc + d.reviewCount, 0);
  const completedCases = clinicalCases.filter((c) => c.isCompleted).length;
  const completedDaysTotal = classes.reduce((a, c) => a + (c.days || []).filter(d => studentClassProgress[`${c.id}::${d.id}`]?.isCompleted).length, 0);
  const totalDaysAll = classes.reduce((a, c) => a + (c.days?.length || 0), 0);
  const overallProgress = Math.min(100,
    Math.round(
      (completedDaysTotal / Math.max(totalDaysAll, 1)) * 40 +
      Math.min(metrics.totalSimulations * 2, 20) +
      Math.min(metrics.hoursStudied * 0.5, 20) +
      Math.min((studentExamHistory?.length || 0) * 4, 20)
    )
  );

  const progressIndicators = [
    { label: "Clases completadas", value: `${classes.filter(c => c.days?.some(d => studentClassProgress[`${c.id}::${d.id}`]?.isCompleted)).length}/${classes.length}`, icon: "Video", cls: "bg-emerald-50 text-emerald-700" },
    { label: "Días de clase vistos", value: `${completedDaysTotal}/${totalDaysAll}`, icon: "BookOpen", cls: "bg-blue-50 text-blue-700" },
    { label: "Exámenes rendidos", value: `${studentExamHistory?.length || 0}`, icon: "FileSpreadsheet", cls: "bg-indigo-50 text-indigo-700" },
    { label: "Simulacros realizados", value: `${metrics.totalSimulations || 0}`, icon: "Activity", cls: "bg-rose-50 text-rose-700" },
    { label: "Horas de estudio", value: `${metrics.hoursStudied || 0}`, icon: "Clock", cls: "bg-amber-50 text-amber-700" },
  ];

  // ===== "Continúa donde te quedaste" desde datos reales por alumno =====
  const inProgressClasses = classes
    .map((c) => {
      const dayTotal = c.days?.length || 0;
      const completedDays = (c.days || []).filter((d) => studentClassProgress[`${c.id}::${d.id}`]?.isCompleted).length;
      return { classItem: c, dayTotal, completedDays, pct: dayTotal ? Math.round((completedDays / dayTotal) * 100) : 0 };
    })
    .filter((x) => x.dayTotal > 0 && x.completedDays < x.dayTotal)
    .sort((a, b) => b.pct - a.pct);
  const continueReal = inProgressClasses[0] || null;
  const continueItems: ContinueActivity[] = continueReal
    ? [
        {
          id: continueReal.classItem.id,
          type: "class",
          title: continueReal.classItem.title,
          subtitle: continueReal.classItem.thematicArea,
          progressPercent: continueReal.pct,
          icon: "Video",
          targetTab: "classes",
          actionLabel: continueReal.pct > 0 ? "Continuar clase" : "Empezar clase",
        },
      ]
    : continueActivities.filter((x: any) => !isRetiredTarget(x.targetTab)).slice(0, 1);

  return (
    <div className="space-y-10 max-w-7xl mx-auto pb-16">
      {/* ============ 1. HEADER DE BIENVENIDA ============ */}
      <div className="relative overflow-hidden rounded-3xl bg-gradient-to-r from-[#174063] via-[#0a8fa8] to-[#00BBA7] p-6 md:p-8 text-white border border-slate-800 shadow-xl">
        <div className="absolute top-0 right-0 -mt-16 -mr-16 w-96 h-96 bg-emerald-500/10 rounded-full blur-3xl pointer-events-none"></div>
        <div className="absolute bottom-0 left-0 -mb-16 -ml-16 w-72 h-72 bg-teal-400/10 rounded-full blur-3xl pointer-events-none"></div>
        <div className="relative z-10 space-y-4">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-emerald-500/20 border border-emerald-500/30 text-emerald-300 text-xs font-semibold">
            <span className="w-2 h-2 rounded-full bg-emerald-400 animate-ping"></span>
            CAYCES HUB · Preparación SERUMS
          </div>
          <h1 className="text-2xl sm:text-4xl font-extrabold tracking-tight">
            ¡Hola, {userName}! 👋
          </h1>
          {(careerName || groupName) && (
            <div className="flex flex-wrap gap-2 text-xs">
              {careerName && (
                <span className="px-2.5 py-1 rounded-full bg-white/10 border border-white/20 font-bold backdrop-blur-sm">
                  🎓 {careerName}
                </span>
              )}
              {groupName && (
                <span className="px-2.5 py-1 rounded-full bg-emerald-500/20 border border-emerald-400/30 text-emerald-200 font-bold">
                  👥 {groupName}
                </span>
              )}
            </div>
          )}
          <p className="text-slate-300 text-sm sm:text-base font-semibold">
            {messages?.welcomePhrase || "Continúa con tu preparación profesional"}
          </p>
          <p className="text-slate-400 text-xs sm:text-sm italic">
            “{messages?.motivationalPhrase || "Cada sesión te acerca un paso más a tu plaza."}”
          </p>
          <div className="flex flex-wrap items-center gap-2.5 pt-2">
            <button
              onClick={() => handleNav("classes")}
              className="px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold flex items-center gap-1.5 shadow-md shadow-emerald-700/20 transition-all cursor-pointer"
            >
              <PlayCircle className="w-4 h-4" />
              <span>Ir a la Videoteca</span>
            </button>
            <button
              onClick={() => handleNav("simulacro")}
              className="px-4 py-2.5 rounded-xl bg-white/10 hover:bg-white/20 text-white text-xs font-bold flex items-center gap-1.5 backdrop-blur-sm border border-white/20 transition-all cursor-pointer"
            >
              <Sparkles className="w-4 h-4" />
              <span>Simulacro rápido</span>
            </button>
            <button
              onClick={() => handleNav("biblioteca")}
              className="px-4 py-2.5 rounded-xl bg-white/10 hover:bg-white/20 text-white text-xs font-bold flex items-center gap-1.5 backdrop-blur-sm border border-white/20 transition-all cursor-pointer"
            >
              <BookOpen className="w-4 h-4" />
              <span>Normas MINSA</span>
            </button>
          </div>
        </div>
        <img src="/cayces-hub-lobo.png" alt="Lobo CAYCES" className="hidden md:block absolute right-6 bottom-2 w-40 lg:w-48 hub-float pointer-events-none drop-shadow-[0_16px_18px_rgba(0,0,0,.25)]" />
      </div>

      {/* ============ 2. RESUMEN DEL PROGRESO ============ */}
      <div className="rounded-3xl bg-white border border-slate-200/90 shadow-sm p-6 md:p-8">
        <div className="flex flex-col lg:flex-row lg:items-center gap-6">
          <div className="lg:w-64 shrink-0 text-center lg:text-left space-y-3">
            <h2 className="text-lg font-extrabold text-slate-900">Tu progreso</h2>
            <div className="flex items-end gap-1 justify-center lg:justify-start">
              <span className="text-5xl font-black text-emerald-600">{overallProgress}%</span>
              <span className="text-xs font-bold text-slate-400 pb-2">completado</span>
            </div>
            <div className="h-3 rounded-full bg-slate-100 overflow-hidden">
              <div
                className="h-full rounded-full bg-gradient-to-r from-emerald-500 to-teal-400 transition-all duration-1000"
                style={{ width: `${overallProgress}%` }}
              />
            </div>
            <p className="text-xs text-slate-400">
              Meta de examen: <span className="font-bold text-slate-600">{metrics.targetExamDate}</span>
            </p>
          </div>

          <div className="flex-1 grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
            {progressIndicators.map((ind) => {
              const Icon = getIcon(ind.icon);
              return (
                <div key={ind.label} className="p-4 rounded-2xl bg-slate-50 border border-slate-100 hover:shadow-md transition-shadow">
                  <div className={`w-9 h-9 rounded-xl flex items-center justify-center mb-2 ${ind.cls}`}>
                    <Icon className="w-4.5 h-4.5" />
                  </div>
                  <p className="text-xl font-extrabold text-slate-900">{ind.value}</p>
                  <p className="text-[11px] text-slate-500 font-semibold leading-tight">{ind.label}</p>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* ============ 2.5 ÚLTIMOS RESULTADOS ============ */}
      {studentExamHistory.length > 0 && (
        <section className="space-y-4">
          <h2 className="text-xl font-extrabold text-slate-900 tracking-tight">Últimos resultados</h2>
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
            {studentExamHistory.slice(0, 6).map((r, i) => (
              <div key={i} className={`rounded-2xl border p-4 flex items-center justify-between gap-3 ${r.passed ? "border-emerald-200 bg-emerald-50/50" : "border-rose-200 bg-rose-50/50"}`}>
                <div className="min-w-0">
                  <p className="text-sm font-bold text-slate-900 truncate">{r.title}</p>
                  <p className="text-[11px] text-slate-400">{r.completedAt ? new Date(r.completedAt).toLocaleDateString("es-PE", {day:"2-digit",month:"short"}) : ""}</p>
                </div>
                <span className={`shrink-0 text-lg font-black ${r.passed ? "text-emerald-600" : "text-rose-500"}`}>{r.percentage}%</span>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* ============ 3. LOS 5 BLOQUES TEMÁTICOS ============ */}
      <section className="space-y-5">
        <div className="flex items-end justify-between">
          <div>
            <h2 className="text-2xl font-extrabold text-slate-900 tracking-tight">Tu preparación por áreas</h2>
            <p className="text-sm text-slate-500 mt-0.5">¿Qué estoy estudiando? Los 5 bloques de tu preparación profesional.</p>
          </div>
          <span className="hidden sm:inline-flex items-center gap-1.5 text-[11px] font-bold px-3 py-1.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">
            <CheckCircle2 className="w-3.5 h-3.5" /> Bloque Transversal (85%)
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
          {areaCards
            .filter((a) => a.status === "active")
            .sort((a, b) => a.order - b.order)
            .map((area) => {
              const Icon = getIcon(area.icon);
              const badge = stateBadge[area.state] || stateBadge["en-progreso"];
              return (
                <div
                  key={area.id}
                  onClick={() => handleAreaClick(area)}
                  className="group rounded-3xl bg-white border border-slate-200/90 shadow-sm hover:shadow-2xl overflow-hidden transition-all duration-300 hover:-translate-y-1 cursor-pointer flex flex-col"
                >
                  {/* Imagen / GIF */}
                  <div className="relative aspect-[16/9] overflow-hidden bg-slate-900">
                    {areaCover(area) ? (
                      <>
                        <img src={areaCover(area) as string} alt={area.name} className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500" />
                        <div className="absolute inset-0 bg-gradient-to-t from-[#174063]/25 via-transparent to-transparent"></div>
                      </>
                    ) : (
                      <>
                        {area.gifUrl ? (
                          <img src={area.gifUrl} alt={area.name} className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500" />
                        ) : (
                          <img src={area.imageUrl} alt={area.name} className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500" />
                        )}
                        <div className="absolute inset-0 bg-gradient-to-t from-slate-950/90 via-slate-950/20 to-transparent"></div>
                        {/* Número del área */}
                        <div className="absolute top-3 left-3 text-3xl font-black text-white/90 drop-shadow-lg">{area.code}</div>
                      </>
                    )}
                    {/* Estado */}
                    <div className={`absolute top-3 right-3 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[10px] font-bold border backdrop-blur-sm ${badge.cls}`}>
                      <span className={`w-1.5 h-1.5 rounded-full ${badge.dot}`}></span>
                      {badge.label}
                    </div>
                    {/* Hover overlay play */}
                    <div className="absolute inset-0 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity duration-300">
                      <div className="w-14 h-14 rounded-full bg-white/90 text-slate-900 flex items-center justify-center shadow-xl">
                        <ArrowRight className="w-6 h-6" />
                      </div>
                    </div>
                    <div className="absolute bottom-3 right-3 text-[11px] font-semibold text-slate-300 bg-black/50 px-2 py-0.5 rounded-lg backdrop-blur-sm">
                      {area.lastActivity || "Sin actividad reciente"}
                    </div>
                  </div>

                  {/* Contenido */}
                  <div className="p-5 space-y-4 flex flex-col flex-1">
                    <div className="flex items-start gap-3">
                      <div className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 bg-slate-900 text-white`}>
                        <Icon className="w-5 h-5" />
                      </div>
                      <div>
                        <h3 className="text-lg font-extrabold text-slate-900 leading-tight">{area.name}</h3>
                        <p className="text-xs text-slate-500 mt-0.5 leading-relaxed line-clamp-2">{area.description}</p>
                      </div>
                    </div>

                    {/* Progreso */}
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between text-xs font-bold">
                        <span className="text-slate-500">Progreso</span>
                        <span className={textColor[area.color] || "text-emerald-600"}>{area.progress}%</span>
                      </div>
                      <div className="h-2.5 rounded-full bg-slate-100 overflow-hidden">
                        <div
                          className={`h-full rounded-full ${progressColor[area.color] || "bg-emerald-500"} transition-all duration-1000`}
                          style={{ width: `${area.progress}%` }}
                        />
                      </div>
                    </div>

                    <div className="flex items-center justify-between text-[11px] font-semibold text-slate-500">
                      <span className="flex items-center gap-1">
                        <Video className="w-3.5 h-3.5" /> {area.completedContents}/{area.totalContents} contenidos
                      </span>
                      <span className="flex items-center gap-1 text-amber-600">
                        <Clock className="w-3.5 h-3.5" /> {area.pendingContents} pendientes
                      </span>
                    </div>

                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        handleAreaClick(area);
                      }}
                      className={`w-full py-2.5 rounded-xl bg-[#174063] hover:bg-[#00a3b8] text-white text-xs font-bold flex items-center justify-center gap-1.5 transition-colors cursor-pointer mt-auto group-hover:bg-emerald-600`}
                    >
                      <span>Ingresar</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
        </div>
      </section>

      {/* ============ 4. ENTRENA DE DIFERENTES FORMAS ============ */}
      <section className="space-y-5">
        <div className="flex items-end justify-between">
          <div>
            <h2 className="text-2xl font-extrabold text-slate-900 tracking-tight">Entrena de diferentes formas</h2>
            <p className="text-sm text-slate-500 mt-0.5">¿Cómo estoy entrenando? Elige tu método de estudio favorito.</p>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-4">
          {studyModules
            .filter((m) => m.status === "active")
            .sort((a, b) => a.order - b.order)
            .map((mod) => {
              const Icon = getIcon(mod.icon);
              return (
                <div
                  key={mod.id}
                  onClick={() => handleNav(mod.targetTab)}
                  className="rounded-3xl bg-white border border-slate-200/90 shadow-sm hover:shadow-xl hover:-translate-y-1 transition-all duration-300 p-5 flex flex-col items-center text-center gap-3 cursor-pointer group"
                >
                  <div className={`w-14 h-14 rounded-2xl flex items-center justify-center ${mod.accentBg} group-hover:scale-110 transition-transform duration-300`}>
                    <Icon className="w-7 h-7" />
                  </div>
                  <div className="space-y-1">
                    <h3 className="text-sm font-extrabold text-slate-900">{mod.name}</h3>
                    <p className="text-[11px] text-slate-500 leading-tight line-clamp-2">{mod.description}</p>
                  </div>
                  <div className="text-[10px] font-bold text-slate-500 bg-slate-50 border border-slate-100 rounded-full px-2.5 py-1">
                    {mod.count} {mod.countLabel}
                  </div>
                </div>
              );
            })}
        </div>
      </section>

      {/* ============ 5. CONTINÚA DONDE TE QUEDASTE + 6. PRÓXIMA ACTIVIDAD ============ */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Continúa donde te quedaste */}
        <div className="lg:col-span-2 rounded-3xl bg-white border border-slate-200/90 shadow-sm p-6 space-y-4">
          <h2 className="text-lg font-extrabold text-slate-900">Continúa donde te quedaste</h2>
          <div className="space-y-3">
            {continueItems.map((act) => {
              const Icon = getIcon(act.icon);
              const realClass = act.type === "class" ? classes.find((c) => c.id === act.id) : null;
              return (
                <div
                  key={act.id}
                  onClick={() => {
                    if (realClass && onSelectClass) onSelectClass(realClass);
                    else handleNav(act.targetTab);
                  }}
                  className="group rounded-2xl bg-slate-50 border border-slate-100 hover:border-emerald-500 hover:shadow-md transition-all p-4 flex items-center gap-4 cursor-pointer"
                >
                  <div className="w-12 h-12 rounded-2xl bg-emerald-100 text-emerald-700 flex items-center justify-center shrink-0">
                    <Icon className="w-6 h-6" />
                  </div>
                  <div className="flex-1 min-w-0 space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-sm font-extrabold text-slate-900 truncate">{act.title}</p>
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-white border border-slate-200 text-slate-500 shrink-0">
                        {act.subtitle}
                      </span>
                    </div>
                    <div className="h-2 rounded-full bg-white border border-slate-100 overflow-hidden">
                      <div className="h-full rounded-full bg-emerald-500 transition-all duration-700" style={{ width: `${act.progressPercent}%` }} />
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-bold text-emerald-600">{act.progressPercent}% completado</span>
                      <span className="text-[11px] font-bold text-slate-600 group-hover:text-emerald-700 flex items-center gap-1">
                        {act.actionLabel} <ArrowRight className="w-3 h-3" />
                      </span>
                    </div>
                  </div>
                </div>
              );
            })}
            {continueItems.length === 0 && (
              <div className="text-center py-8 text-sm font-semibold text-slate-400">
                Aún no tienes actividades en curso. ¡Empieza con una clase!
              </div>
            )}
          </div>
        </div>

        {/* Próxima actividad */}
        <div className="rounded-3xl bg-gradient-to-br from-[#174063] to-[#0a8fa8] border border-[#174063] text-white p-6 shadow-lg space-y-5">
          <h2 className="text-lg font-extrabold">Próxima actividad</h2>
          {nextActivity ? (
            <div className="space-y-4">
              <div className="w-14 h-14 rounded-2xl bg-orange-500/20 border border-orange-500/30 text-orange-400 flex items-center justify-center">
                {(() => {
                  const Icon = getIcon(nextActivity.icon, Flame);
                  return <Icon className="w-7 h-7" />;
                })()}
              </div>
              <div className="space-y-1.5">
                <h3 className="text-xl font-extrabold">{nextActivity.title}</h3>
                <p className="text-sm font-bold text-orange-400 flex items-center gap-1.5">
                  <Calendar className="w-4 h-4" /> {nextActivity.schedule}
                </p>
                <p className="text-xs text-slate-300">{nextActivity.description}</p>
              </div>
              <button
                onClick={() => handleNav(nextActivity.targetTab)}
                className="w-full py-3 rounded-xl bg-orange-500 hover:bg-orange-400 text-slate-950 text-xs font-extrabold flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
              >
                <Flame className="w-4 h-4" /> Ver sesión
              </button>
            </div>
          ) : (
            <p className="text-sm text-slate-400">No hay actividades programadas.</p>
          )}
          {messages?.specialMessage && (
            <div className="rounded-2xl bg-emerald-500/10 border border-emerald-500/30 p-3">
              <p className="text-[11px] text-emerald-300 font-semibold leading-relaxed">{messages.specialMessage}</p>
            </div>
          )}
        </div>
      </div>

      {/* ============ 7. RECOMENDADO PARA TI ============ */}
      <section className="space-y-5">
        <div className="flex items-end justify-between">
          <div>
            <h2 className="text-2xl font-extrabold text-slate-900 tracking-tight">Recomendado para ti</h2>
            <p className="text-sm text-slate-500 mt-0.5">Basado en tu progreso, actividades pendientes y rendimiento.</p>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {recommendedActivities.filter((x: any) => !isRetiredTarget(x.targetTab)).map((rec) => {
            const Icon = getIcon(rec.icon, Lightbulb);
            return (
              <div
                key={rec.id}
                onClick={() => handleNav(rec.targetTab)}
                className="rounded-3xl bg-gradient-to-r from-slate-50 to-white border border-slate-200/90 hover:border-purple-400 hover:shadow-xl transition-all duration-300 p-5 flex items-center gap-4 cursor-pointer group"
              >
                <div className="w-12 h-12 rounded-2xl bg-purple-100 text-purple-700 flex items-center justify-center shrink-0 group-hover:scale-110 transition-transform">
                  <Icon className="w-6 h-6" />
                </div>
                <div className="flex-1 space-y-1">
                  <h3 className="text-sm font-extrabold text-slate-900">{rec.title}</h3>
                  <p className="text-xs text-slate-500 leading-relaxed">{rec.description}</p>
                  <span className="inline-block text-[10px] font-bold px-2 py-0.5 rounded-full bg-purple-50 text-purple-700 border border-purple-200 mt-1">
                    {rec.reason}
                  </span>
                </div>
                <ArrowRight className="w-5 h-5 text-slate-300 group-hover:text-purple-600 group-hover:translate-x-1 transition-all shrink-0" />
              </div>
            );
          })}
        </div>
      </section>

      {/* ============ 8. ACCESOS RÁPIDOS ============ */}
      <section className="space-y-4">
        <h2 className="text-sm font-extrabold uppercase tracking-wider text-slate-400">Accesos rápidos</h2>
        <div className="flex flex-wrap items-center gap-3">
          {quickAccess.filter((x: any) => !isRetiredTarget(x.targetTab)).map((qa) => {
            const Icon = getIcon(qa.icon);
            return (
              <button
                key={qa.id}
                onClick={() => handleNav(qa.targetTab)}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white border border-slate-200 hover:border-slate-300 hover:shadow-md text-xs font-bold text-slate-700 transition-all cursor-pointer"
              >
                <Icon className="w-4 h-4 text-emerald-600" />
                {qa.label}
              </button>
            );
          })}
        </div>
      </section>
    </div>
  );
};
