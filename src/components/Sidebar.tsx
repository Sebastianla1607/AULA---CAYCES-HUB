import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  LayoutDashboard,
  Video,
  Flame as BanqueoIcon,
  CalendarDays,
  Timer,
  ShieldCheck,
  Landmark,
  Compass,
  GraduationCap,
  BookOpenCheck,
  LogOut,
  Plus,
  FileText,
  TrendingUp,
  UserCircle,
  ChevronLeft,
  ChevronRight,
  X,
  Check,
  Zap,
  Radio,
  Search,
  FileSpreadsheet,
} from "lucide-react";
import type { ClassItem, Exam } from "../types";
import { RUTAS_MINSA } from "../lib/related";

export type NavTab =
  | "dashboard"
  | "perfil"
  | "live-classes"
  | "classes"
  | "mis-clases"
  | "en-vivo"
  | "biblioteca"
  | "areas"
  | "normateca"
  | "banqueo"
  | "calendario"
  | "simulacro"
  | "player"
  | "exam-player"
  | "admin";

export type QuickTargetKind = "tab" | "class" | "normateca" | "ruta" | "exam";

export interface PinnedShortcut {
  uid: string;
  kind: QuickTargetKind;
  targetId: string;
  label: string;
  subtitle: string;
}

interface SidebarProps {
  currentTab: string;
  setCurrentTab?: (tab: string) => void;
  onSelectTab?: (tab: string) => void;
  isCollapsed?: boolean;
  setIsCollapsed?: (collapsed: boolean | ((prev: boolean) => boolean)) => void;
  collapsed?: boolean;
  onToggleCollapse?: () => void;
  mobileOpen?: boolean;
  onCloseMobile?: () => void;
  isAdmin?: boolean;
  isDemo?: boolean;
  liveNowCount?: number;
  classes?: ClassItem[];
  exams?: Exam[];
  normatecaItems?: Array<{ id: number; titulo: string; area: string }>;
  onOpenMaterial?: (type: "class" | "normateca" | "ruta" | "exam", id: string) => void;
  onLogout?: () => void;
}

type NavItem = {
  id: string;
  alias?: string;
  label: string;
  shortLabel: string;
  hint: string;
  icon: React.ElementType;
  tone: string;
  badge?: string | null;
};

const NAV_ITEMS: NavItem[] = [
  { id: "dashboard", label: "Panel principal", shortLabel: "Panel", hint: "Tu resumen", icon: LayoutDashboard, tone: "from-[#00B9D3] to-[#00BBA7]" },
  { id: "mis-clases", label: "Mis clases", shortLabel: "Mis clases", hint: "Clases de tus docentes", icon: GraduationCap, tone: "from-[#174063] to-[#00B9D3]", badge: "NUEVO" },
  { id: "en-vivo", label: "Clases en vivo", shortLabel: "En vivo", hint: "Zoom dentro del aula", icon: Radio, tone: "from-[#174063] to-[#0a8fa8]" },
  { id: "classes", alias: "live-classes", label: "Videoteca", shortLabel: "Videoteca", hint: "Videos educativos por área", icon: Video, tone: "from-[#0a8fa8] to-[#00B9D3]" },
  { id: "calendario", label: "Mi calendario", shortLabel: "Calendario", hint: "Agenda del periodo", icon: CalendarDays, tone: "from-[#1f7ea8] to-[#00B9D3]" },
  { id: "banqueo", label: "Jueves de banqueo", shortLabel: "Banqueo", hint: "Práctica intensiva", icon: BanqueoIcon, tone: "from-[#f59e0b] to-[#f97316]" },
  { id: "simulacro", label: "Simulacro", shortLabel: "Simulacro", hint: "100 preguntas", icon: Timer, tone: "from-[#ef4f5f] to-[#f97393]" },
  { id: "biblioteca", label: "Normas MINSA", shortLabel: "MINSA", hint: "Direcciones del MINSA", icon: Landmark, tone: "from-[#174063] to-[#0a8fa8]", badge: "RUTAS" },
  { id: "normateca", label: "Normateca MINSA", shortLabel: "Normateca", hint: "Normas interactivas", icon: BookOpenCheck, tone: "from-[#174063] to-[#00B9D3]", badge: "NUEVO" },
  { id: "areas", label: "Áreas temáticas", shortLabel: "Áreas", hint: "Investigación y más", icon: Compass, tone: "from-[#00BBA7] to-[#12b886]", badge: "NUEVO" },
];

const TAB_SHORTCUTS: PinnedShortcut[] = [
  { uid: "tab:mis-clases", kind: "tab", targetId: "mis-clases", label: "Mis Clases", subtitle: "Sección · Docentes" },
  { uid: "tab:en-vivo", kind: "tab", targetId: "en-vivo", label: "En vivo (Zoom)", subtitle: "Sección · Sala web" },
  { uid: "tab:classes", kind: "tab", targetId: "classes", label: "Videoteca", subtitle: "Sección · Videos" },
  { uid: "tab:banqueo", kind: "tab", targetId: "banqueo", label: "Banqueo", subtitle: "Sección · Práctica" },
  { uid: "tab:simulacro", kind: "tab", targetId: "simulacro", label: "Simulacro", subtitle: "Sección · 100 preg." },
  { uid: "tab:calendario", kind: "tab", targetId: "calendario", label: "Calendario", subtitle: "Sección · Agenda" },
  { uid: "tab:perfil", kind: "tab", targetId: "perfil", label: "Mi Progreso", subtitle: "Sección · Perfil" },
];

const DEFAULT_PINNED: PinnedShortcut[] = [
  { uid: "ruta:/dmuni/", kind: "ruta", targetId: "/dmuni/", label: "Ruta DMUNI", subtitle: "Norma MINSA · Inmunizaciones" },
  { uid: "ruta:/biblioteca/", kind: "ruta", targetId: "/biblioteca/", label: "Biblioteca DIGEMID", subtitle: "Norma MINSA · Medicamentos" },
  { uid: "ruta:/telesalud/", kind: "ruta", targetId: "/telesalud/", label: "Telesalud MINSA", subtitle: "Norma MINSA · Específica" },
  { uid: "tab:mis-clases", kind: "tab", targetId: "mis-clases", label: "Mis Clases", subtitle: "Sección · Docentes" },
  { uid: "tab:simulacro", kind: "tab", targetId: "simulacro", label: "Simulacro", subtitle: "Sección · 100 preg." },
];

const QUICK_STORAGE_V2 = "cayces_dock_quick_v2";
const MAX_DOCK_MAG_DIST = 128;

function shortcutIcon(kind: QuickTargetKind, targetId: string): React.ElementType {
  if (kind === "class") return GraduationCap;
  if (kind === "normateca") return BookOpenCheck;
  if (kind === "ruta") return Landmark;
  if (kind === "exam") return FileSpreadsheet;
  const map: Record<string, React.ElementType> = {
    "mis-clases": GraduationCap,
    "en-vivo": Radio,
    classes: Video,
    banqueo: BanqueoIcon,
    simulacro: Timer,
    normateca: BookOpenCheck,
    biblioteca: FileText,
    calendario: CalendarDays,
    perfil: TrendingUp,
  };
  return map[targetId] || UserCircle;
}

type QuickFilter = "all" | "class" | "normateca" | "ruta" | "exam" | "tab";

export const Sidebar: React.FC<SidebarProps> = ({
  currentTab,
  setCurrentTab,
  onSelectTab,
  onCloseMobile,
  isAdmin = false,
  isDemo = false,
  liveNowCount = 0,
  classes = [],
  exams = [],
  normatecaItems = [],
  onOpenMaterial,
  onLogout,
}) => {
  const [quickRailOpen, setQuickRailOpen] = useState(false);
  const [quickPickerOpen, setQuickPickerOpen] = useState(false);
  const [quickSearch, setQuickSearch] = useState("");
  const [quickFilter, setQuickFilter] = useState<QuickFilter>("all");

  // Magnificación estilo macOS Dock (solo puntero fino/escritorio, sin distorsionar texto ni bordes)
  const [mouseX, setMouseX] = useState<number | null>(null);
  const [canHover, setCanHover] = useState(false);
  const itemRefs = useRef<Record<string, HTMLButtonElement | null>>({});

  useEffect(() => {
    const mq = window.matchMedia("(hover: hover) and (pointer: fine)");
    const sync = () => setCanHover(mq.matches);
    sync();
    mq.addEventListener?.("change", sync);
    return () => mq.removeEventListener?.("change", sync);
  }, []);

  const [pinned, setPinned] = useState<PinnedShortcut[]>(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(QUICK_STORAGE_V2) || "null");
      if (Array.isArray(saved) && saved.length > 0) {
        return saved
          .filter((x) => x && typeof x.uid === "string" && typeof x.targetId === "string" && typeof x.kind === "string")
          .slice(0, 5);
      }
    } catch { /* ignore */ }
    return DEFAULT_PINNED;
  });

  useEffect(() => {
    try {
      localStorage.setItem(QUICK_STORAGE_V2, JSON.stringify(pinned));
    } catch { /* ignore */ }
  }, [pinned]);

  const handleSelect = (id: string) => {
    if (setCurrentTab) setCurrentTab(id);
    if (onSelectTab) onSelectTab(id);
    if (onCloseMobile) onCloseMobile();
  };

  const handleShortcutOpen = (sc: PinnedShortcut) => {
    if (sc.kind === "tab") {
      handleSelect(sc.targetId);
    } else if (onOpenMaterial) {
      onOpenMaterial(sc.kind, sc.targetId);
      if (onCloseMobile) onCloseMobile();
    }
    setQuickRailOpen(false);
    setQuickPickerOpen(false);
  };

  const togglePinned = (sc: PinnedShortcut) => {
    setPinned((prev) => {
      if (prev.some((x) => x.uid === sc.uid)) {
        return prev.length > 1 ? prev.filter((x) => x.uid !== sc.uid) : prev;
      }
      return [...prev, sc].slice(-5);
    });
  };

  const availableShortcuts = useMemo<PinnedShortcut[]>(() => {
    const classItems: PinnedShortcut[] = classes.map((c) => ({
      uid: `class:${c.id}`,
      kind: "class",
      targetId: String(c.id),
      label: c.title,
      subtitle: `${c.section === "mis_clases" ? "Mis clases" : "Videoteca"} · ${c.thematicArea || "Clase"}`,
    }));
    const normatecaShortcuts: PinnedShortcut[] = normatecaItems.map((n) => ({
      uid: `normateca:${n.id}`,
      kind: "normateca",
      targetId: String(n.id),
      label: n.titulo,
      subtitle: `Normateca · ${n.area}`,
    }));
    const rutaShortcuts: PinnedShortcut[] = RUTAS_MINSA.map((r) => ({
      uid: `ruta:${r.ref.path}`,
      kind: "ruta",
      targetId: String(r.ref.path),
      label: r.title,
      subtitle: "Norma MINSA",
    }));
    const examShortcuts: PinnedShortcut[] = exams.map((e) => ({
      uid: `exam:${e.id}`,
      kind: "exam",
      targetId: String(e.id),
      label: e.title,
      subtitle: `Simulacro · ${e.thematicArea || "SERUMS"}`,
    }));
    return [...classItems, ...normatecaShortcuts, ...rutaShortcuts, ...examShortcuts, ...TAB_SHORTCUTS];
  }, [classes, normatecaItems, exams]);

  const filteredPickerItems = useMemo(() => {
    const q = quickSearch.trim().toLowerCase();
    return availableShortcuts
      .filter((item) => (quickFilter === "all" ? true : item.kind === quickFilter))
      .filter((item) => !q || item.label.toLowerCase().includes(q) || item.subtitle.toLowerCase().includes(q))
      .slice(0, 60);
  }, [availableShortcuts, quickFilter, quickSearch]);

  const baseItems: NavItem[] = isDemo
    ? NAV_ITEMS.map((it) => (it.id === "mis-clases" ? { ...it, hint: "Solo inscritos", badge: "🔒" } : it))
    : NAV_ITEMS;

  const items: NavItem[] = isAdmin
    ? [...baseItems, { id: "admin", label: "Panel Admin", shortLabel: "Admin", hint: "Panel del director", icon: ShieldCheck, tone: "from-[#0f2e48] to-[#174063]", badge: "ADMIN" }]
    : baseItems;

  const getMagnification = (key: string) => {
    if (!canHover || mouseX === null) return { scale: 1, lift: 0, margin: 0 };
    const el = itemRefs.current[key];
    if (!el) return { scale: 1, lift: 0, margin: 0 };
    const rect = el.getBoundingClientRect();
    const center = rect.left + rect.width / 2;
    const dist = Math.abs(mouseX - center);
    if (dist >= MAX_DOCK_MAG_DIST) return { scale: 1, lift: 0, margin: 0 };
    const proximity = 1 - dist / MAX_DOCK_MAG_DIST;
    const weight = 0.5 * (1 - Math.cos(Math.PI * proximity));
    return {
      scale: 1 + 0.34 * weight,
      lift: 5 * weight,
      margin: 4 * weight,
    };
  };

  return (
    <>
      {/* ==================== DOCK FLOTANTE DELGADO CON MAXIMIZACIÓN macOS ==================== */}
      <nav
        aria-label="Navegación principal"
        className="fixed bottom-2 left-1/2 -translate-x-1/2 z-40 max-w-[96vw]"
        onMouseMove={(e) => { if (canHover) setMouseX(e.clientX); }}
        onMouseLeave={() => setMouseX(null)}
      >
        <div className="flex items-end rounded-[22px] bg-white/92 backdrop-blur-xl border border-[#dbe8ef] shadow-[0_14px_34px_-12px_rgba(23,64,99,0.34)] px-2 sm:px-2.5 py-1">
          <div className="flex items-end gap-0.5 sm:gap-1 max-lg:overflow-x-auto max-lg:pt-2 lg:overflow-visible no-scrollbar px-0.5 snap-x snap-mandatory touch-pan-x">
            {items.map((item) => {
              const Icon = item.icon;
              const isActive = currentTab === item.id || (item.alias && currentTab === item.alias);
              const isLiveItem = item.id === "en-vivo" && liveNowCount > 0;
              const badgeText = isLiveItem ? "EN VIVO" : item.badge;
              const mag = getMagnification(item.id);
              return (
                <button
                  key={item.id}
                  ref={(el) => { itemRefs.current[item.id] = el; }}
                  id={`sidebar-nav-${item.id}`}
                  type="button"
                  onClick={() => handleSelect(item.id)}
                  title={`${item.label} — ${item.hint}`}
                  style={{
                    zIndex: mag.scale > 1.06 ? 30 : 1,
                    marginLeft: `${mag.margin.toFixed(1)}px`,
                    marginRight: `${mag.margin.toFixed(1)}px`,
                    transition: "margin 85ms cubic-bezier(0.22, 1, 0.36, 1)",
                  }}
                  className={`group relative snap-start shrink-0 flex flex-col items-center justify-end min-w-[48px] sm:min-w-[54px] px-1 pt-2.5 pb-0.5 rounded-xl cursor-pointer ${
                    isActive
                      ? "bg-cyan-50/90 text-[#0a8fa8]"
                      : "text-[#5d7487] hover:text-[#174063]"
                  }`}
                >
                  {/* Tooltip flotante estilo macOS al acercar el cursor */}
                  <span className="hidden md:block pointer-events-none opacity-0 group-hover:opacity-100 -top-7 left-1/2 -translate-x-1/2 absolute whitespace-nowrap px-2 py-0.5 rounded-lg bg-[#0f2e48]/95 text-white text-[9.5px] font-bold shadow-md transition-opacity z-40">
                    {item.label}
                  </span>

                  {badgeText && (
                    <span
                      className={`absolute top-0 right-0 z-20 px-1 py-[0.5px] rounded-full text-[6.5px] font-black leading-[11px] tracking-wide shadow-xs whitespace-nowrap border border-white ${
                        isLiveItem
                          ? "bg-red-600 text-white animate-pulse"
                          : badgeText === "ADMIN"
                            ? "bg-[#0f2e48] text-white"
                            : badgeText === "RUTAS"
                              ? "bg-[#174063] text-white"
                              : badgeText === "🔒"
                                ? "bg-amber-100 text-amber-800"
                                : "bg-gradient-to-r from-[#00B9D3] to-[#00BBA7] text-white"
                      }`}
                    >
                      {badgeText}
                    </span>
                  )}
                  <span
                    style={{
                      transform: `translateY(-${mag.lift.toFixed(1)}px) scale(${mag.scale.toFixed(3)})`,
                      transformOrigin: "bottom center",
                      transition: "transform 85ms cubic-bezier(0.22, 1, 0.36, 1)",
                    }}
                    className={`w-8 h-8 rounded-[11px] flex items-center justify-center bg-gradient-to-br ${item.tone} shadow-[inset_0_-2.5px_0_rgba(0,0,0,0.18),0_5px_12px_-6px_rgba(23,64,99,0.5)] ${
                      isActive ? "ring-2 ring-[#00B9D3] ring-offset-1" : "opacity-92 group-hover:opacity-100"
                    }`}
                  >
                    <Icon className="w-4 h-4 text-white drop-shadow" />
                  </span>
                  <span
                    className={`mt-1 text-[8.5px] sm:text-[9px] leading-tight whitespace-nowrap ${
                      isActive ? "font-extrabold text-[#174063]" : "font-semibold"
                    }`}
                  >
                    {item.shortLabel}
                  </span>
                </button>
              );
            })}
          </div>

          {onLogout && (
            <>
              <div className="h-8 w-px bg-slate-200/90 mx-1 shrink-0 self-center" />
              <div className="shrink-0">
                {(() => {
                  const mag = getMagnification("__logout");
                  return (
                    <button
                      ref={(el) => { itemRefs.current.__logout = el; }}
                      type="button"
                      onClick={onLogout}
                      title="Cerrar sesión"
                      style={{
                        zIndex: mag.scale > 1.06 ? 30 : 1,
                        marginLeft: `${mag.margin.toFixed(1)}px`,
                        marginRight: `${mag.margin.toFixed(1)}px`,
                        transition: "margin 85ms cubic-bezier(0.22, 1, 0.36, 1)",
                      }}
                      className="group relative flex flex-col items-center justify-end min-w-[42px] sm:min-w-[46px] px-1 pt-2.5 pb-0.5 rounded-xl text-rose-600 cursor-pointer"
                    >
                      <span className="hidden md:block pointer-events-none opacity-0 group-hover:opacity-100 -top-7 left-1/2 -translate-x-1/2 absolute whitespace-nowrap px-2 py-0.5 rounded-lg bg-rose-700 text-white text-[9.5px] font-bold shadow-md transition-opacity z-40">
                        Salir
                      </span>
                      <span
                        style={{
                          transform: `translateY(-${mag.lift.toFixed(1)}px) scale(${mag.scale.toFixed(3)})`,
                          transformOrigin: "bottom center",
                          transition: "transform 85ms cubic-bezier(0.22, 1, 0.36, 1)",
                        }}
                        className="w-8 h-8 rounded-[11px] bg-gradient-to-br from-rose-500 to-red-600 flex items-center justify-center shadow-[inset_0_-2.5px_0_rgba(0,0,0,0.18),0_5px_12px_-6px_rgba(225,29,72,0.5)]"
                      >
                        <LogOut className="w-3.5 h-3.5 text-white" />
                      </span>
                      <span className="mt-1 text-[8.5px] sm:text-[9px] font-bold leading-tight">Salir</span>
                    </button>
                  );
                })()}
              </div>
            </>
          )}
        </div>
      </nav>

      {/* ==================== ACCESOS RÁPIDOS LATERALES ESTILO iOS (MATERIALES ESPECÍFICOS) ==================== */}
      <div className="fixed right-0 top-1/2 -translate-y-1/2 z-40 flex items-center">
        {!quickRailOpen ? (
          <button
            type="button"
            onClick={() => setQuickRailOpen(true)}
            title="Abrir accesos rápidos a materiales"
            aria-label="Abrir accesos rápidos a materiales"
            className="group flex flex-col items-center gap-1.5 py-2.5 pl-1.5 pr-1 rounded-l-2xl bg-white/85 backdrop-blur-xl border border-r-0 border-[#cbdbe4] shadow-[-6px_4px_20px_-8px_rgba(23,64,99,0.35)] hover:bg-white hover:pl-2.5 transition-all cursor-pointer"
          >
            <ChevronLeft className="w-3.5 h-3.5 text-[#0a8fa8] group-hover:-translate-x-0.5 transition-transform" />
            <span className="w-6 h-6 rounded-lg bg-gradient-to-br from-[#174063] to-[#00B9D3] flex items-center justify-center shadow-xs">
              <Zap className="w-3.5 h-3.5 text-white" />
            </span>
            <span className="w-1 h-4 rounded-full bg-slate-300/90 group-hover:bg-[#00B9D3] transition-colors" />
          </button>
        ) : (
          <div className="relative mr-2 rounded-[22px] bg-white/92 backdrop-blur-xl border border-[#dbe8ef] shadow-[0_18px_40px_-10px_rgba(23,64,99,0.35)] p-1.5 flex flex-col items-center gap-1.5 animate-[fadeSlideIn_.2s_ease-out]">
            <button
              type="button"
              onClick={() => {
                setQuickRailOpen(false);
                setQuickPickerOpen(false);
              }}
              title="Ocultar accesos rápidos"
              className="w-9 h-6 rounded-xl bg-slate-100/80 hover:bg-slate-200/80 text-slate-500 hover:text-[#174063] flex items-center justify-center transition-colors cursor-pointer"
            >
              <ChevronRight className="w-4 h-4" />
            </button>

            <span className="text-[8px] font-black uppercase tracking-wider text-slate-400">Rápido</span>

            {pinned.map((sc) => {
              const QIcon = shortcutIcon(sc.kind, sc.targetId);
              const isActive = sc.kind === "tab" && currentTab === sc.targetId;
              return (
                <button
                  key={sc.uid}
                  type="button"
                  onClick={() => handleShortcutOpen(sc)}
                  title={`${sc.label} · ${sc.subtitle}`}
                  className={`group relative w-9 h-9 rounded-xl border flex items-center justify-center transition-all hover:scale-110 cursor-pointer ${
                    isActive
                      ? "bg-gradient-to-br from-[#00B9D3] to-[#00BBA7] text-white border-transparent shadow-md"
                      : "bg-slate-50/90 hover:bg-cyan-50 text-[#174063] border-slate-200 hover:border-[#00B9D3]"
                  }`}
                >
                  <QIcon className="w-4 h-4" />
                  <span className="hidden md:block pointer-events-none opacity-0 group-hover:opacity-100 absolute right-11 whitespace-nowrap px-2.5 py-1 rounded-xl bg-[#174063] text-white text-[10px] font-bold shadow-lg transition-opacity text-left">
                    <span className="block leading-tight">{sc.label}</span>
                    <span className="block text-[8.5px] font-medium text-cyan-200">{sc.subtitle}</span>
                  </span>
                </button>
              );
            })}

            <button
              type="button"
              onClick={() => setQuickPickerOpen((v) => !v)}
              title="Elegir materiales específicos para acceso rápido"
              className={`w-9 h-9 rounded-xl border border-dashed flex items-center justify-center transition-colors cursor-pointer ${
                quickPickerOpen
                  ? "border-[#0a8fa8] bg-cyan-50 text-[#0a8fa8]"
                  : "border-slate-300 bg-white hover:border-[#00B9D3] text-slate-500 hover:text-[#0a8fa8]"
              }`}
            >
              <Plus className="w-4 h-4" />
            </button>

            {quickPickerOpen && (
              <div className="absolute right-12 top-1/2 -translate-y-1/2 w-72 sm:w-80 max-h-[min(420px,calc(100dvh-130px))] flex flex-col rounded-2xl bg-white border border-slate-200 shadow-2xl p-3 z-50 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <span className="block text-xs font-extrabold text-[#174063]">Fijar materiales ({pinned.length}/5)</span>
                    <span className="block text-[10px] text-slate-400">Elige clases, normas o simulacros exactos</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setQuickPickerOpen(false)}
                    className="p-1 rounded-lg hover:bg-slate-100 text-slate-400 cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>

                <div className="flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-1.5">
                  <Search className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                  <input
                    type="text"
                    value={quickSearch}
                    onChange={(e) => setQuickSearch(e.target.value)}
                    placeholder="Buscar clase, norma, simulacro..."
                    className="w-full bg-transparent text-xs text-slate-800 placeholder:text-slate-400 focus:outline-none"
                  />
                </div>

                <div className="flex flex-wrap gap-1">
                  {(
                    [
                      ["all", "Todo"],
                      ["class", "Clases"],
                      ["normateca", "Normateca"],
                      ["ruta", "MINSA"],
                      ["exam", "Simulacros"],
                      ["tab", "Secciones"],
                    ] as const
                  ).map(([id, lbl]) => (
                    <button
                      key={id}
                      type="button"
                      onClick={() => setQuickFilter(id)}
                      className={`px-2 py-0.5 rounded-full text-[10px] font-bold transition cursor-pointer ${
                        quickFilter === id
                          ? "bg-[#174063] text-white"
                          : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                      }`}
                    >
                      {lbl}
                    </button>
                  ))}
                </div>

                <div className="space-y-1 flex-1 min-h-0 overflow-y-auto pr-0.5">
                  {filteredPickerItems.length === 0 ? (
                    <p className="py-4 text-center text-xs text-slate-400">Sin materiales que coincidan.</p>
                  ) : (
                    filteredPickerItems.map((opt) => {
                      const active = pinned.some((x) => x.uid === opt.uid);
                      const OIcon = shortcutIcon(opt.kind, opt.targetId);
                      return (
                        <button
                          key={opt.uid}
                          type="button"
                          onClick={() => togglePinned(opt)}
                          className={`w-full flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-xl text-left transition-colors cursor-pointer ${
                            active ? "bg-cyan-50 text-[#174063]" : "text-slate-700 hover:bg-slate-50"
                          }`}
                        >
                          <span className="flex items-center gap-2 min-w-0">
                            <OIcon className="w-3.5 h-3.5 text-[#0a8fa8] shrink-0" />
                            <span className="min-w-0">
                              <span className="block text-[11px] font-bold truncate">{opt.label}</span>
                              <span className="block text-[9.5px] text-slate-400 truncate">{opt.subtitle}</span>
                            </span>
                          </span>
                          {active && <Check className="w-3.5 h-3.5 text-[#0a8fa8] shrink-0" />}
                        </button>
                      );
                    })
                  )}
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </>
  );
};
