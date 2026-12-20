import React, { useEffect, useState } from "react";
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
} from "lucide-react";

export type NavTab =
  | "dashboard"
  | "perfil"
  | "live-classes"
  | "classes"
  | "mis-clases"
  | "biblioteca"
  | "areas"
  | "normateca"
  | "banqueo"
  | "calendario"
  | "simulacro"
  | "player"
  | "exam-player"
  | "admin";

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
  { id: "classes", alias: "live-classes", label: "Videoteca", shortLabel: "Videoteca", hint: "Videos educativos por área", icon: Video, tone: "from-[#0a8fa8] to-[#00B9D3]" },
  { id: "calendario", label: "Mi calendario", shortLabel: "Calendario", hint: "Agenda del periodo", icon: CalendarDays, tone: "from-[#1f7ea8] to-[#00B9D3]" },
  { id: "banqueo", label: "Jueves de banqueo", shortLabel: "Banqueo", hint: "Práctica intensiva", icon: BanqueoIcon, tone: "from-[#f59e0b] to-[#f97316]" },
  { id: "simulacro", label: "Simulacro", shortLabel: "Simulacro", hint: "100 preguntas", icon: Timer, tone: "from-[#ef4f5f] to-[#f97393]" },
  { id: "biblioteca", label: "Normas MINSA", shortLabel: "MINSA", hint: "Direcciones del MINSA", icon: Landmark, tone: "from-[#174063] to-[#0a8fa8]", badge: "RUTAS" },
  { id: "normateca", label: "Normateca MINSA", shortLabel: "Normateca", hint: "Normas interactivas", icon: BookOpenCheck, tone: "from-[#174063] to-[#00B9D3]", badge: "NUEVO" },
  { id: "areas", label: "Áreas temáticas", shortLabel: "Áreas", hint: "Investigación y más", icon: Compass, tone: "from-[#00BBA7] to-[#12b886]", badge: "NUEVO" },
];

type QuickShortcut = {
  id: string;
  label: string;
  tab: string;
  icon: React.ElementType;
};

const QUICK_OPTIONS: QuickShortcut[] = [
  { id: "q-normas", label: "Normas MINSA", tab: "biblioteca", icon: FileText },
  { id: "q-videoteca", label: "Videoteca", tab: "classes", icon: Video },
  { id: "q-perfil", label: "Mi Progreso", tab: "perfil", icon: TrendingUp },
  { id: "q-clases", label: "Mis Clases", tab: "mis-clases", icon: GraduationCap },
  { id: "q-banqueo", label: "Banqueo", tab: "banqueo", icon: BanqueoIcon },
  { id: "q-simulacro", label: "Simulacro", tab: "simulacro", icon: Timer },
  { id: "q-normateca", label: "Normateca", tab: "normateca", icon: BookOpenCheck },
  { id: "q-calendario", label: "Calendario", tab: "calendario", icon: CalendarDays },
  { id: "q-cuenta", label: "Mi Cuenta", tab: "perfil", icon: UserCircle },
];

const QUICK_STORAGE_KEY = "cayces_dock_quick_v1";
const DEFAULT_QUICK_IDS = ["q-normas", "q-videoteca", "q-perfil", "q-clases", "q-banqueo"];

export const Sidebar: React.FC<SidebarProps> = ({
  currentTab,
  setCurrentTab,
  onSelectTab,
  onCloseMobile,
  isAdmin = false,
  isDemo = false,
  onLogout,
}) => {
  // Pestaña lateral estilo iPhone (plegada por defecto para no tapar contenido)
  const [quickRailOpen, setQuickRailOpen] = useState(false);
  const [quickPickerOpen, setQuickPickerOpen] = useState(false);
  const [quickIds, setQuickIds] = useState<string[]>(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(QUICK_STORAGE_KEY) || "null");
      if (Array.isArray(saved) && saved.length > 0) return saved.slice(0, 5);
    } catch { /* ignore */ }
    return DEFAULT_QUICK_IDS;
  });

  useEffect(() => {
    try {
      localStorage.setItem(QUICK_STORAGE_KEY, JSON.stringify(quickIds));
    } catch { /* ignore */ }
  }, [quickIds]);

  const handleSelect = (id: string) => {
    if (setCurrentTab) setCurrentTab(id);
    if (onSelectTab) onSelectTab(id);
    if (onCloseMobile) onCloseMobile();
  };

  const toggleQuickId = (id: string) => {
    setQuickIds((prev) => {
      if (prev.includes(id)) {
        return prev.length > 1 ? prev.filter((x) => x !== id) : prev;
      }
      return [...prev, id].slice(-5);
    });
  };

  const baseItems: NavItem[] = isDemo
    ? NAV_ITEMS.map((it) => (it.id === "mis-clases" ? { ...it, hint: "Solo inscritos", badge: "🔒" } : it))
    : NAV_ITEMS;

  const items: NavItem[] = isAdmin
    ? [...baseItems, { id: "admin", label: "Administración", shortLabel: "Admin", hint: "Panel del director", icon: ShieldCheck, tone: "from-[#0f2e48] to-[#174063]" }]
    : baseItems;

  const quickShortcuts = quickIds
    .map((id) => QUICK_OPTIONS.find((q) => q.id === id))
    .filter(Boolean) as QuickShortcut[];

  return (
    <>
      {/* ==================== DOCK FLOTANTE UNIFICADO (MÓVIL + TABLET + DESKTOP) ==================== */}
      <nav
        aria-label="Navegación principal"
        className="fixed bottom-2.5 sm:bottom-3.5 left-1/2 -translate-x-1/2 z-40 max-w-[96vw]"
      >
        <div className="flex items-center rounded-[26px] bg-white/92 backdrop-blur-xl border border-[#dbe8ef] shadow-[0_18px_42px_-12px_rgba(23,64,99,0.34)] px-2 sm:px-3 py-1.5">
          {/* Contenedor deslizable en móvil/tablet: cada botón reserva espacio superior propio para su badge */}
          <div className="flex items-end gap-0.5 sm:gap-1.5 overflow-x-auto no-scrollbar py-0.5 px-1 snap-x snap-mandatory touch-pan-x">
            {items.map((item) => {
              const Icon = item.icon;
              const isActive = currentTab === item.id || (item.alias && currentTab === item.alias);
              return (
                <button
                  key={item.id}
                  id={`sidebar-nav-${item.id}`}
                  type="button"
                  onClick={() => handleSelect(item.id)}
                  title={`${item.label} — ${item.hint}`}
                  className={`group relative snap-start shrink-0 flex flex-col items-center justify-end min-w-[58px] sm:min-w-[66px] px-1.5 pt-3 pb-1 rounded-2xl transition-all duration-200 cursor-pointer ${
                    isActive
                      ? "bg-cyan-50/90 text-[#0a8fa8]"
                      : "text-[#5d7487] hover:text-[#174063] hover:bg-slate-50/90"
                  }`}
                >
                  {/* Badge 100% dentro de los límites del botón (cero recorte en overflow) */}
                  {item.badge && (
                    <span
                      className={`absolute top-0.5 right-0.5 z-10 px-1.5 py-[1px] rounded-full text-[7.5px] sm:text-[8px] font-black leading-tight tracking-wide shadow-xs whitespace-nowrap border border-white ${
                        item.badge === "RUTAS"
                          ? "bg-[#174063] text-white"
                          : item.badge === "🔒"
                          ? "bg-amber-100 text-amber-800"
                          : "bg-gradient-to-r from-[#00B9D3] to-[#00BBA7] text-white"
                      }`}
                    >
                      {item.badge}
                    </span>
                  )}
                  <span
                    className={`w-9 h-9 sm:w-10 sm:h-10 rounded-xl flex items-center justify-center bg-gradient-to-br ${item.tone} shadow-[inset_0_-3px_0_rgba(0,0,0,0.18),0_6px_14px_-6px_rgba(23,64,99,0.5)] transition-transform duration-200 group-hover:scale-105 ${
                      isActive ? "ring-2 ring-[#00B9D3] ring-offset-2" : "opacity-90 group-hover:opacity-100"
                    }`}
                  >
                    <Icon className="w-4 h-4 sm:w-5 sm:h-5 text-white drop-shadow" />
                  </span>
                  <span
                    className={`mt-1 text-[9.5px] sm:text-[10px] leading-tight whitespace-nowrap ${
                      isActive ? "font-extrabold text-[#174063]" : "font-semibold"
                    }`}
                  >
                    {item.shortLabel}
                  </span>
                </button>
              );
            })}
          </div>

          {/* Separador + Salir (siempre accesible al extremo derecho del dock) */}
          {onLogout && (
            <>
              <div className="h-10 w-px bg-slate-200/90 mx-1 sm:mx-1.5 shrink-0" />
              <div className="py-0.5 shrink-0">
                <button
                  type="button"
                  onClick={onLogout}
                  title="Cerrar sesión"
                  className="flex flex-col items-center justify-end min-w-[46px] sm:min-w-[52px] px-1.5 pt-3 pb-1 rounded-2xl text-rose-600 hover:bg-rose-50 transition-colors cursor-pointer"
                >
                  <span className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-gradient-to-br from-rose-500 to-red-600 flex items-center justify-center shadow-[inset_0_-3px_0_rgba(0,0,0,0.18),0_6px_14px_-6px_rgba(225,29,72,0.5)]">
                    <LogOut className="w-4 h-4 text-white" />
                  </span>
                  <span className="mt-1 text-[9.5px] sm:text-[10px] font-bold leading-tight">Salir</span>
                </button>
              </div>
            </>
          )}
        </div>
      </nav>

      {/* ==================== ACCESOS RÁPIDOS LATERALES ESTILO iOS / DYNAMIC EDGE ==================== */}
      <div className="fixed right-0 top-1/2 -translate-y-1/2 z-40 flex items-center">
        {/* Pestaña compacta pegada al borde derecho cuando está contraída (no tapa contenido) */}
        {!quickRailOpen ? (
          <button
            type="button"
            onClick={() => setQuickRailOpen(true)}
            title="Abrir accesos rápidos"
            aria-label="Abrir accesos rápidos"
            className="group flex flex-col items-center gap-1.5 py-3 pl-1.5 pr-1 rounded-l-2xl bg-white/85 backdrop-blur-xl border border-r-0 border-[#cbdbe4] shadow-[-6px_4px_20px_-8px_rgba(23,64,99,0.35)] hover:bg-white hover:pl-2.5 transition-all cursor-pointer"
          >
            <ChevronLeft className="w-3.5 h-3.5 text-[#0a8fa8] group-hover:-translate-x-0.5 transition-transform" />
            <span className="w-6 h-6 rounded-lg bg-gradient-to-br from-[#174063] to-[#00B9D3] flex items-center justify-center shadow-xs">
              <Zap className="w-3.5 h-3.5 text-white" />
            </span>
            <span className="w-1 h-4 rounded-full bg-slate-300/90 group-hover:bg-[#00B9D3] transition-colors" />
          </button>
        ) : (
          <div className="relative mr-2 rounded-[24px] bg-white/90 backdrop-blur-xl border border-[#dbe8ef] shadow-[0_18px_40px_-10px_rgba(23,64,99,0.35)] p-2 flex flex-col items-center gap-1.5 animate-[fadeSlideIn_.2s_ease-out]">
            {/* Encabezado / botón contraer */}
            <button
              type="button"
              onClick={() => {
                setQuickRailOpen(false);
                setQuickPickerOpen(false);
              }}
              title="Ocultar accesos rápidos"
              className="w-9 h-7 rounded-xl bg-slate-100/80 hover:bg-slate-200/80 text-slate-500 hover:text-[#174063] flex items-center justify-center transition-colors cursor-pointer"
            >
              <ChevronRight className="w-4 h-4" />
            </button>

            <span className="text-[8.5px] font-black uppercase tracking-wider text-slate-400">
              Rápido
            </span>

            {/* Lista de 5 accesos rápidos */}
            {quickShortcuts.map((qs) => {
              const QIcon = qs.icon;
              const isActive = currentTab === qs.tab;
              return (
                <button
                  key={qs.id}
                  type="button"
                  onClick={() => {
                    handleSelect(qs.tab);
                    setQuickRailOpen(false);
                  }}
                  title={qs.label}
                  className={`group relative w-10 h-10 rounded-2xl border flex items-center justify-center transition-all cursor-pointer ${
                    isActive
                      ? "bg-gradient-to-br from-[#00B9D3] to-[#00BBA7] text-white border-transparent shadow-md"
                      : "bg-slate-50/90 hover:bg-cyan-50 text-[#174063] border-slate-200 hover:border-[#00B9D3]"
                  }`}
                >
                  <QIcon className="w-4 h-4" />
                  {/* Tooltip lateral en desktop */}
                  <span className="hidden md:block pointer-events-none opacity-0 group-hover:opacity-100 absolute right-12 whitespace-nowrap px-2.5 py-1 rounded-lg bg-[#174063] text-white text-[10px] font-bold shadow-lg transition-opacity">
                    {qs.label}
                  </span>
                </button>
              );
            })}

            {/* Botón + para personalizar */}
            <button
              type="button"
              onClick={() => setQuickPickerOpen((v) => !v)}
              title="Personalizar accesos rápidos"
              className={`w-10 h-10 rounded-2xl border border-dashed flex items-center justify-center transition-colors cursor-pointer ${
                quickPickerOpen
                  ? "border-[#0a8fa8] bg-cyan-50 text-[#0a8fa8]"
                  : "border-slate-300 bg-white hover:border-[#00B9D3] text-slate-500 hover:text-[#0a8fa8]"
              }`}
            >
              <Plus className="w-4 h-4" />
            </button>

            {/* Selector flotante al costado del rail */}
            {quickPickerOpen && (
              <div className="absolute right-16 bottom-0 w-56 rounded-2xl bg-white border border-slate-200 shadow-2xl p-3 z-50">
                <div className="flex items-center justify-between mb-2">
                  <span className="text-xs font-extrabold text-[#174063]">Accesos rápidos (máx. 5)</span>
                  <button
                    type="button"
                    onClick={() => setQuickPickerOpen(false)}
                    className="p-1 rounded-lg hover:bg-slate-100 text-slate-400"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
                <div className="space-y-1 max-h-56 overflow-y-auto">
                  {QUICK_OPTIONS.map((opt) => {
                    const active = quickIds.includes(opt.id);
                    const OIcon = opt.icon;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => toggleQuickId(opt.id)}
                        className={`w-full flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-xl text-xs font-bold transition-colors cursor-pointer ${
                          active ? "bg-cyan-50 text-[#174063]" : "text-slate-600 hover:bg-slate-50"
                        }`}
                      >
                        <span className="flex items-center gap-2">
                          <OIcon className="w-3.5 h-3.5 text-[#0a8fa8]" />
                          {opt.label}
                        </span>
                        {active && <Check className="w-3.5 h-3.5 text-[#0a8fa8]" />}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </>
  );
};
