import React from "react";
import {
  LayoutDashboard,
  Video,
  ChevronLeft,
  ChevronRight,
  Flame as BanqueoIcon,
  CalendarDays,
  Timer,
  ShieldCheck,
  Landmark,
  Compass,
  GraduationCap,
  Lock,
  BookOpenCheck,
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
}

type NavItem = {
  id: string;
  alias?: string;
  label: string;
  hint: string;
  icon: React.ElementType;
  tone: string; // gradiente del bloque 3D del icono
  badge?: string | null;
};

// Menú CAYCES HUB: claro, directo y con bloques 3D que reaccionan al cursor.
const NAV_ITEMS: NavItem[] = [
  { id: "dashboard", label: "Panel principal", hint: "Tu resumen", icon: LayoutDashboard, tone: "from-[#00B9D3] to-[#00BBA7]" },
  { id: "mis-clases", label: "Mis clases", hint: "Clases de tus docentes", icon: GraduationCap, tone: "from-[#174063] to-[#00B9D3]", badge: "Nuevo" },
  { id: "classes", alias: "live-classes", label: "Videoteca", hint: "Videos educativos por área", icon: Video, tone: "from-[#0a8fa8] to-[#00B9D3]" },
  { id: "calendario", label: "Mi calendario", hint: "Agenda del periodo", icon: CalendarDays, tone: "from-[#1f7ea8] to-[#00B9D3]" },
  { id: "banqueo", label: "Jueves de banqueo", hint: "Práctica intensiva", icon: BanqueoIcon, tone: "from-[#f59e0b] to-[#f97316]" },
  { id: "simulacro", label: "Simulacro", hint: "100 preguntas", icon: Timer, tone: "from-[#ef4f5f] to-[#f97393]" },
  { id: "biblioteca", label: "Normas MINSA", hint: "Direcciones del MINSA", icon: Landmark, tone: "from-[#174063] to-[#0a8fa8]", badge: "Rutas" },
  { id: "normateca", label: "Normateca MINSA", hint: "Normas interactivas", icon: BookOpenCheck, tone: "from-[#174063] to-[#00B9D3]", badge: "Nuevo" },
  { id: "areas", label: "Áreas temáticas", hint: "Investigación y más", icon: Compass, tone: "from-[#00BBA7] to-[#12b886]", badge: "Nuevo" },
];

export const Sidebar: React.FC<SidebarProps> = ({
  currentTab,
  setCurrentTab,
  onSelectTab,
  isCollapsed,
  setIsCollapsed,
  collapsed,
  onToggleCollapse,
  mobileOpen = false,
  onCloseMobile,
  isAdmin = false,
  isDemo = false,
}) => {
  const isMenuCollapsed = isCollapsed ?? collapsed ?? false;

  const handleSelect = (id: string) => {
    if (setCurrentTab) setCurrentTab(id);
    if (onSelectTab) onSelectTab(id);
    if (onCloseMobile) onCloseMobile();
  };

  const handleToggle = () => {
    if (setIsCollapsed) setIsCollapsed((prev) => !prev);
    if (onToggleCollapse) onToggleCollapse();
  };

  const baseItems: NavItem[] = isDemo
    ? NAV_ITEMS.map((it) => (it.id === "mis-clases" ? { ...it, hint: "Solo inscritos", badge: "🔒" } : it))
    : NAV_ITEMS;
  const items: NavItem[] = isAdmin
    ? [...baseItems, { id: "admin", label: "Administración", hint: "Panel del director", icon: ShieldCheck, tone: "from-[#0f2e48] to-[#174063]" }]
    : baseItems;

  // Inclinación 3D suave que sigue al cursor (solo en equipos con mouse).
  const handleTilt = (e: React.MouseEvent<HTMLButtonElement>) => {
    const el = e.currentTarget;
    const r = el.getBoundingClientRect();
    const x = (e.clientX - r.left) / r.width - 0.5;
    const y = (e.clientY - r.top) / r.height - 0.5;
    el.style.setProperty("--rx", `${(-y * 10).toFixed(2)}deg`);
    el.style.setProperty("--ry", `${(x * 12).toFixed(2)}deg`);
  };
  const resetTilt = (e: React.MouseEvent<HTMLButtonElement>) => {
    e.currentTarget.style.setProperty("--rx", "0deg");
    e.currentTarget.style.setProperty("--ry", "0deg");
  };

  return (
    <>
      {/* Fondo del menú móvil */}
      {mobileOpen && (
        <div className="fixed inset-0 z-40 bg-[#0f2e48]/40 backdrop-blur-xs lg:hidden" onClick={onCloseMobile} />
      )}

      <aside
        className={`hub-sidebar flex flex-col text-[#14344f] transition-all duration-300 z-50 ${
          isMenuCollapsed ? "w-[92px]" : "w-72"
        } ${mobileOpen ? "fixed top-0 left-0 h-full shadow-2xl" : "relative lg:flex hidden md:flex"}`}
      >
        {/* Marca */}
        <div className="flex items-center justify-between gap-2 px-4 pt-5 pb-4">
          <button
            id="brand-header"
            onClick={() => handleSelect("dashboard")}
            className="flex items-center gap-3 min-w-0 text-left"
            title="CAYCES HUB"
          >
            <span className="hub-logo-tile shrink-0">
              <img src="/cayces-hub-logo.png" alt="CAYCES" className="h-9 w-9 object-contain" />
            </span>
            {!isMenuCollapsed && (
              <span className="flex flex-col min-w-0">
                <span className="hub-display text-[26px] leading-none text-[#174063] truncate">
                  CAYCES <span className="hub-grad-text">HUB</span>
                </span>
                <span className="text-[11px] font-bold tracking-[0.12em] text-[#5d7487] uppercase truncate">
                  Preparación SERUMS
                </span>
              </span>
            )}
          </button>
          <button
            id="collapse-sidebar-btn"
            onClick={handleToggle}
            className="hidden md:flex items-center justify-center w-8 h-8 rounded-xl bg-white shadow-[0_6px_14px_-8px_rgba(23,64,99,.5)] text-[#174063] hover:text-[#00a3b8] transition-colors shrink-0"
            title={isMenuCollapsed ? "Expandir menú" : "Colapsar menú"}
          >
            {isMenuCollapsed ? <ChevronRight className="w-4 h-4" /> : <ChevronLeft className="w-4 h-4" />}
          </button>
        </div>

        {!isMenuCollapsed && (
          <p className="px-6 pb-2 text-[10px] font-extrabold tracking-[0.18em] text-[#8aa1b3] uppercase">Menú</p>
        )}

        {/* Navegación 3D */}
        <nav className="flex-1 px-3 pb-4 space-y-2 overflow-y-auto hub-nav">
          {items.map((item) => {
            const Icon = item.icon;
            const isActive = currentTab === item.id || (item.alias && currentTab === item.alias);
            return (
              <button
                key={item.id}
                id={`sidebar-nav-${item.id}`}
                onClick={() => handleSelect(item.id)}
                onMouseMove={handleTilt}
                onMouseLeave={resetTilt}
                title={isMenuCollapsed ? item.label : undefined}
                className={`hub-nav-item group ${isActive ? "is-active" : ""} ${isMenuCollapsed ? "justify-center px-2" : "px-3"}`}
              >
                <span className={`hub-icon-block bg-gradient-to-br ${item.tone}`}>
                  <Icon className="w-5 h-5 text-white drop-shadow" />
                </span>
                {!isMenuCollapsed && (
                  <span className="flex-1 min-w-0 text-left">
                    <span className="flex items-center gap-2">
                      <span className="text-[14px] font-extrabold truncate">{item.label}</span>
                      {item.badge && <span className="hub-badge">{item.badge}</span>}
                    </span>
                    <span className="block text-[11px] font-semibold text-[#6b8296] truncate">{item.hint}</span>
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        {!isMenuCollapsed && (
          <div className="hub-sidebar-promo mx-4 mb-5 rounded-2xl hub-mini-card p-3 flex items-center gap-3">
            <img src="/cayces-hub-lobo.png" alt="Lobo CAYCES" className="w-12 h-12 object-contain hub-float" />
            <p className="text-[11px] font-bold leading-snug text-white">
              Estudia un poco cada día.
              <span className="block font-semibold text-white/80">¡Tu plaza SERUMS te espera!</span>
            </p>
          </div>
        )}
      </aside>
    </>
  );
};
