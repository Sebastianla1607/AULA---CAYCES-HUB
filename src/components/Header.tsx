import React, { useMemo, useState } from "react";
import {
  Search,
  Flame,
  Menu,
  Clock,
  UserCircle,
  ChevronRight,
  Bell,
  BellRing,
  Video,
  FileSpreadsheet,
  Gamepad2,
  CalendarDays,
  X,
  CheckCheck,
  BookOpen,
  Stethoscope,
  Library,
} from "lucide-react";
import { StudentNotification } from "../types";
import type { ClassItem, MaterialDocument, Exam, ClinicalCase, LibraryItem } from "../types";

interface HeaderProps {
  onToggleMobileMenu?: () => void;
  streakDays?: number;
  onSearch?: (term: string) => void;
  setSearchQuery?: (term: string) => void;
  searchTerm?: string;
  searchQuery?: string;
  onQuickSimulacro?: () => void;
  userName?: string;
  careerName?: string;
  careerColor?: string;
  onLogout?: () => void;
  onOpenProfile?: () => void;
  notifications?: StudentNotification[];
  onMarkNotificationRead?: (id: string) => void;
  onMarkAllNotificationsRead?: () => void;
  onOpenNotification?: (n: StudentNotification) => void;
  classes?: ClassItem[];
  documents?: MaterialDocument[];
  exams?: Exam[];
  clinicalCases?: ClinicalCase[];
  libraryItems?: LibraryItem[];
  onSearchResult?: (type: string, item: any) => void;
}

export const Header: React.FC<HeaderProps> = ({
  onToggleMobileMenu,
  streakDays = 14,
  onSearch,
  setSearchQuery,
  searchTerm = "",
  searchQuery = "",
  onQuickSimulacro,
  userName,
  careerName,
  careerColor = "#10b981",
  onLogout,
  onOpenProfile,
  notifications = [],
  onMarkNotificationRead,
  onMarkAllNotificationsRead,
  onOpenNotification,
  classes = [],
  documents = [],
  exams = [],
  clinicalCases = [],
  libraryItems = [],
  onSearchResult,
}) => {
  const [notifOpen, setNotifOpen] = useState(false);
  const [searchFocused, setSearchFocused] = useState(false);

  const activeSearch = searchTerm || searchQuery;
  const unreadCount = notifications.filter((n) => !n.read).length;
  const handleSearchChange = (val: string) => {
    if (onSearch) onSearch(val);
    if (setSearchQuery) setSearchQuery(val);
  };

  // ===== P2: Resultados de búsqueda global =====
  const q = activeSearch.trim().toLowerCase();
  const searchResults = useMemo(() => {
    if (q.length < 2) return [];
    const matches = (text?: string) => (text || "").toLowerCase().includes(q);
    return [
      ...classes.filter((c) => matches(c.title) || matches(c.thematicArea)).map((c) => ({ type: "class" as const, id: c.id, title: c.title, subtitle: c.thematicArea })),
      ...documents.filter((d) => matches(d.title) || matches(d.code)).map((d) => ({ type: "doc" as const, id: d.id, title: d.title, subtitle: d.code })),
      ...exams.filter((e) => matches(e.title) || matches(e.thematicArea)).map((e) => ({ type: "exam" as const, id: e.id, title: e.title, subtitle: "Simulacro" })),
      ...clinicalCases.filter((c) => matches(c.title) || matches(c.thematicArea)).map((c) => ({ type: "case" as const, id: c.id, title: c.title, subtitle: c.thematicArea })),
      ...libraryItems.filter((l) => matches(l.title)).map((l) => ({ type: "library" as const, id: l.id, title: l.title, subtitle: "Biblioteca" })),
    ].slice(0, 12);
  }, [q, classes, documents, exams, clinicalCases, libraryItems]);

  const searchResultIcon = (type: string) => {
    if (type === "class") return <Video className="w-3.5 h-3.5 text-emerald-600" />;
    if (type === "exam") return <FileSpreadsheet className="w-3.5 h-3.5 text-purple-600" />;
    if (type === "doc") return <BookOpen className="w-3.5 h-3.5 text-blue-600" />;
    if (type === "case") return <Stethoscope className="w-3.5 h-3.5 text-rose-600" />;
    return <Library className="w-3.5 h-3.5 text-slate-500" />;
  };

  const notifIcon = (type: string) => {
    if (type === "class") return <Video className="w-4 h-4 text-emerald-600" />;
    if (type === "exam") return <FileSpreadsheet className="w-4 h-4 text-purple-600" />;
    if (type === "banqueo") return <Gamepad2 className="w-4 h-4 text-orange-600" />;
    if (type === "event") return <CalendarDays className="w-4 h-4 text-sky-600" />;
    return <Bell className="w-4 h-4 text-slate-500" />;
  };

  const notifBg: Record<string, string> = {
    class: "bg-emerald-50",
    exam: "bg-purple-50",
    banqueo: "bg-orange-50",
    event: "bg-sky-50",
    system: "bg-slate-50",
  };

  const timeAgo = (iso: string) => {
    const diff = Date.now() - new Date(iso).getTime();
    const mins = Math.floor(diff / 60000);
    if (mins < 1) return "ahora";
    if (mins < 60) return `hace ${mins} min`;
    const hrs = Math.floor(mins / 60);
    if (hrs < 24) return `hace ${hrs} h`;
    const days = Math.floor(hrs / 24);
    return `hace ${days} d`;
  };

  return (
    <header className="sticky top-0 z-20 flex items-center justify-between px-4 lg:px-6 h-18 hub-header">
      {/* Left side: Mobile trigger & Search */}
      <div className="flex items-center gap-3 flex-1 max-w-xl">
        <button
          id="mobile-menu-btn"
          onClick={onToggleMobileMenu}
          className="md:hidden p-2 rounded-lg text-slate-600 hover:bg-slate-100 hover:text-slate-900"
          title="Menú"
        >
          <Menu className="w-5 h-5" />
        </button>

        {/* Global Search Bar */}
        <div className="relative w-full max-w-md">
          <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
          <input
            id="global-search-input"
            type="text"
            placeholder="Buscar clases, temas o simulacros..."
            value={activeSearch}
            onChange={(e) => handleSearchChange(e.target.value)}
            onFocus={() => setSearchFocused(true)}
            onBlur={() => setTimeout(() => setSearchFocused(false), 150)}
            className="w-full pl-9 pr-4 py-2 text-sm bg-slate-100/90 border border-slate-200 rounded-xl text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-600 focus:bg-white transition-all"
          />

          {searchFocused && q.length >= 2 && searchResults.length > 0 && (
            <div className="absolute left-0 right-0 mt-2 bg-white rounded-2xl shadow-xl border border-slate-100 overflow-hidden z-50 animate-in fade-in zoom-in-95 duration-100">
              <div className="px-3.5 py-2 border-b border-slate-100 bg-slate-50/60">
                <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                  {searchResults.length} resultado{searchResults.length !== 1 ? "s" : ""} para "{activeSearch}"
                </p>
              </div>
              <div className="max-h-80 overflow-y-auto divide-y divide-slate-50">
                {searchResults.map((r) => (
                  <button
                    key={`${r.type}-${r.id}`}
                    onMouseDown={(e) => {
                      e.preventDefault();
                      if (onSearchResult) onSearchResult(r.type, r.id);
                      setSearchFocused(false);
                      handleSearchChange("");
                    }}
                    className="w-full text-left px-3.5 py-2.5 flex items-center gap-3 hover:bg-slate-50 transition-colors cursor-pointer"
                  >
                    <span className="w-8 h-8 rounded-lg bg-slate-50 border border-slate-100 flex items-center justify-center shrink-0">
                      {searchResultIcon(r.type)}
                    </span>
                    <span className="flex-1 min-w-0">
                      <span className="block text-xs font-bold text-slate-900 truncate">{r.title}</span>
                      <span className="block text-[10px] text-slate-400 font-semibold truncate">{r.subtitle}</span>
                    </span>
                    <ChevronRight className="w-3.5 h-3.5 text-slate-300 shrink-0" />
                  </button>
                ))}
              </div>
            </div>
          )}

          {searchFocused && q.length >= 2 && searchResults.length === 0 && (
            <div className="absolute left-0 right-0 mt-2 bg-white rounded-2xl shadow-xl border border-slate-100 px-4 py-3 z-50">
              <p className="text-xs font-semibold text-slate-400">Sin resultados para "{activeSearch}".</p>
            </div>
          )}
        </div>
      </div>

      {/* Right side controls */}
      <div className="flex items-center gap-2 sm:gap-3">
        {/* Quick Simulacro Action */}
        {onQuickSimulacro && (
          <button
            id="quick-simulacro-btn"
            onClick={onQuickSimulacro}
            className="hidden md:flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold text-purple-700 bg-purple-50 hover:bg-purple-100 border border-purple-200 rounded-xl transition-all shadow-xs"
          >
            <Clock className="w-3.5 h-3.5" />
            <span>Simulacro Rápido</span>
          </button>
        )}

        {/* Streak Counter */}
        <div
          id="streak-badge"
          className="flex items-center gap-2 px-4 py-2 bg-gradient-to-r from-amber-50 to-orange-50 border border-amber-300/80 rounded-2xl text-sm font-extrabold text-amber-900 shadow-sm"
          title="Racha de estudio continuo"
        >
          <Flame className="w-5 h-5 text-amber-500 fill-amber-500 animate-pulse" />
          <span>{streakDays}d</span>
          <span className="hidden sm:inline text-[11px] font-bold text-amber-700">Racha</span>
        </div>

        {/* Notificaciones */}
        <div className="relative">
          <button
            id="notifications-btn"
            onClick={() => setNotifOpen(!notifOpen)}
            className="relative flex items-center justify-center w-9 h-9 rounded-xl bg-slate-100 hover:bg-slate-200/80 border border-slate-200 text-slate-600 transition-all cursor-pointer"
            title="Notificaciones"
          >
            {unreadCount > 0 ? <BellRing className="w-4 h-4 text-amber-600" /> : <Bell className="w-4 h-4" />}
            {unreadCount > 0 && (
              <span className="absolute -top-1.5 -right-1.5 min-w-[18px] h-[18px] px-1 rounded-full bg-amber-500 text-white text-[10px] font-black flex items-center justify-center shadow-sm">
                {unreadCount > 9 ? "9+" : unreadCount}
              </span>
            )}
          </button>

          {notifOpen && (
            <div className="absolute right-0 mt-2 w-80 sm:w-96 bg-white rounded-2xl shadow-xl border border-slate-100 overflow-hidden z-50 animate-in fade-in zoom-in-95 duration-100">
              <div className="flex items-center justify-between px-4 py-3 border-b border-slate-100 bg-slate-50/60">
                <p className="text-sm font-extrabold text-slate-900">
                  Notificaciones
                  {unreadCount > 0 && (
                    <span className="ml-2 text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-100 text-amber-800">
                      {unreadCount} nuevas
                    </span>
                  )}
                </p>
                {unreadCount > 0 && onMarkAllNotificationsRead && (
                  <button
                    onClick={onMarkAllNotificationsRead}
                    className="flex items-center gap-1 text-[11px] font-bold text-emerald-600 hover:text-emerald-800 cursor-pointer"
                  >
                    <CheckCheck className="w-3.5 h-3.5" /> Marcar todas
                  </button>
                )}
              </div>

              <div className="max-h-80 overflow-y-auto divide-y divide-slate-50">
                {notifications.length === 0 && (
                  <div className="text-center py-10 space-y-2">
                    <Bell className="w-8 h-8 text-slate-300 mx-auto" />
                    <p className="text-sm font-semibold text-slate-400">No tienes notificaciones.</p>
                  </div>
                )}
                {notifications.map((n) => (
                  <button
                    key={n.id}
                    onClick={() => {
                      if (onMarkNotificationRead) onMarkNotificationRead(n.id);
                      if (onOpenNotification) onOpenNotification(n);
                      setNotifOpen(false);
                    }}
                    className={`w-full text-left px-4 py-3 flex items-start gap-3 transition-colors cursor-pointer ${
                      n.read ? "bg-white hover:bg-slate-50" : "bg-amber-50/50 hover:bg-amber-50"
                    }`}
                  >
                    <span className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${notifBg[n.type] || "bg-slate-50"}`}>
                      {notifIcon(n.type)}
                    </span>
                    <span className="flex-1 min-w-0">
                      <span className="flex items-center justify-between gap-2">
                        <span className={`text-xs font-bold truncate ${n.read ? "text-slate-700" : "text-slate-900"}`}>
                          {n.title}
                        </span>
                        <span className="text-[10px] text-slate-400 shrink-0">{timeAgo(n.createdAt)}</span>
                      </span>
                      <span className="block text-[11px] text-slate-500 mt-0.5 line-clamp-2">{n.message}</span>
                    </span>
                    {!n.read && <span className="w-2 h-2 rounded-full bg-amber-500 shrink-0 mt-1.5"></span>}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* User Profile Menu */}
        {userName && (
          <button
            onClick={() => {
              if (onOpenProfile) onOpenProfile();
            }}
            className="flex items-center gap-2 pl-1.5 pr-2.5 py-1.5 bg-slate-100 hover:bg-slate-200/80 border border-slate-200 rounded-xl transition-all cursor-pointer"
            title="Mi perfil"
          >
            <span
              className="w-7 h-7 rounded-lg flex items-center justify-center text-white text-xs font-black"
              style={{ backgroundColor: careerColor }}
            >
              {userName.charAt(0).toUpperCase()}
            </span>
            <span className="hidden md:block text-left">
              <span className="block text-[11px] font-bold text-slate-800 leading-none max-w-[120px] truncate">
                {userName}
              </span>
              <span className="block text-[10px] text-slate-500 leading-none mt-0.5 max-w-[120px] truncate">
                {careerName}
              </span>
            </span>
            <ChevronRight className="w-3.5 h-3.5 text-slate-500" />
          </button>
        )}
      </div>
    </header>
  );
};
