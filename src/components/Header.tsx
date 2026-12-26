import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  Search,
  Flame,
  Clock,
  ChevronRight,
  ChevronDown,
  Bell,
  BellRing,
  Video,
  FileSpreadsheet,
  Gamepad2,
  CalendarDays,
  CheckCheck,
  BookOpen,
  BookOpenCheck,
  Stethoscope,
  Library,
  SlidersHorizontal,
  Mic,
  MicOff,
  Landmark,
  ShieldCheck,
} from "lucide-react";
import { StudentNotification } from "../types";
import type { ClassItem, MaterialDocument, Exam, ClinicalCase, LibraryItem } from "../types";
import { RUTAS_MINSA } from "../lib/related";

type SearchFilterType = "all" | "class" | "exam" | "normateca" | "ruta";

interface HeaderProps {
  onToggleMobileMenu?: () => void;
  onGoHome?: () => void;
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
  onOpenAdmin?: () => void;
  devAdminHref?: string | null;
  notifications?: StudentNotification[];
  onMarkNotificationRead?: (id: string) => void;
  onMarkAllNotificationsRead?: () => void;
  onOpenNotification?: (n: StudentNotification) => void;
  classes?: ClassItem[];
  documents?: MaterialDocument[];
  exams?: Exam[];
  clinicalCases?: ClinicalCase[];
  libraryItems?: LibraryItem[];
  normatecaItems?: Array<{ id: number; titulo: string; area: string; tipo?: string }>;
  onSearchResult?: (type: string, item: any) => void;
}

const FILTER_LABELS: Record<SearchFilterType, string> = {
  all: "Filtrar",
  class: "Clases",
  exam: "Simulacros",
  normateca: "Normateca",
  ruta: "MINSA",
};

export const Header: React.FC<HeaderProps> = ({
  onGoHome,
  streakDays = 0,
  onSearch,
  setSearchQuery,
  searchTerm = "",
  searchQuery = "",
  onQuickSimulacro,
  userName,
  careerName,
  careerColor = "#0a8fa8",
  onOpenProfile,
  onOpenAdmin,
  devAdminHref,
  notifications = [],
  onMarkNotificationRead,
  onMarkAllNotificationsRead,
  onOpenNotification,
  classes = [],
  documents = [],
  exams = [],
  clinicalCases = [],
  libraryItems = [],
  normatecaItems = [],
  onSearchResult,
}) => {
  const [notifOpen, setNotifOpen] = useState(false);
  const [searchFocused, setSearchFocused] = useState(false);
  const [filterOpen, setFilterOpen] = useState(false);
  const [searchFilter, setSearchFilter] = useState<SearchFilterType>("all");
  const [listening, setListening] = useState(false);
  const searchInputRef = useRef<HTMLInputElement>(null);

  const activeSearch = searchTerm || searchQuery;
  const unreadCount = notifications.filter((n) => !n.read).length;

  const handleSearchChange = (val: string) => {
    if (onSearch) onSearch(val);
    if (setSearchQuery) setSearchQuery(val);
  };

  // Atajo de teclado Ctrl+K / Cmd+K para enfocar el buscador global
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        searchInputRef.current?.focus();
        setSearchFocused(true);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  const speechSupported =
    typeof window !== "undefined" &&
    Boolean((window as any).SpeechRecognition || (window as any).webkitSpeechRecognition);

  const toggleVoiceSearch = () => {
    if (!speechSupported) return;
    const SpeechRec = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SpeechRec) return;
    if (listening) {
      setListening(false);
      return;
    }
    try {
      const rec = new SpeechRec();
      rec.lang = "es-PE";
      rec.interimResults = false;
      rec.maxAlternatives = 1;
      setListening(true);
      rec.onresult = (ev: any) => {
        const transcript = ev?.results?.[0]?.[0]?.transcript || "";
        if (transcript) {
          handleSearchChange(transcript);
          searchInputRef.current?.focus();
          setSearchFocused(true);
        }
        setListening(false);
      };
      rec.onerror = () => setListening(false);
      rec.onend = () => setListening(false);
      rec.start();
    } catch {
      setListening(false);
    }
  };

  const q = activeSearch.trim().toLowerCase();
  const searchResults = useMemo(() => {
    if (q.length < 2) return [];
    const matches = (text?: string) => (text || "").toLowerCase().includes(q);
    const all = [
      ...classes
        .filter((c) => matches(c.title) || matches(c.thematicArea) || matches(c.lecturer))
        .map((c) => ({
          type: "class" as const,
          id: c.id,
          title: c.title,
          subtitle: `${c.section === "mis_clases" ? "Mis clases" : "Videoteca"} · ${c.thematicArea}`,
        })),
      ...exams
        .filter((e) => matches(e.title) || matches(e.thematicArea))
        .map((e) => ({ type: "exam" as const, id: e.id, title: e.title, subtitle: "Simulacro" })),
      ...normatecaItems
        .filter((n) => matches(n.titulo) || matches(n.area))
        .map((n) => ({
          type: "normateca" as const,
          id: String(n.id),
          title: n.titulo,
          subtitle: `Normateca · ${n.area}`,
        })),
      ...RUTAS_MINSA.filter((r) => matches(r.title) || matches(r.area)).map((r) => ({
        type: "ruta" as const,
        id: r.ref.path,
        title: r.title,
        subtitle: "Normas MINSA",
      })),
      ...documents
        .filter((d) => matches(d.title) || matches(d.code))
        .map((d) => ({ type: "doc" as const, id: d.id, title: d.title, subtitle: d.code || "Normativa" })),
      ...clinicalCases
        .filter((c) => matches(c.title) || matches(c.thematicArea))
        .map((c) => ({ type: "case" as const, id: c.id, title: c.title, subtitle: c.thematicArea })),
      ...libraryItems
        .filter((l) => matches(l.title))
        .map((l) => ({ type: "library" as const, id: l.id, title: l.title, subtitle: "Biblioteca" })),
    ];

    return all
      .filter((item) => {
        if (searchFilter === "all") return true;
        if (searchFilter === "ruta") return item.type === "ruta" || item.type === "doc" || item.type === "library";
        return item.type === searchFilter;
      })
      .slice(0, 14);
  }, [q, searchFilter, classes, documents, exams, clinicalCases, libraryItems, normatecaItems]);

  const searchResultIcon = (type: string) => {
    if (type === "class") return <Video className="w-3.5 h-3.5 text-cyan-600" />;
    if (type === "exam") return <FileSpreadsheet className="w-3.5 h-3.5 text-purple-600" />;
    if (type === "normateca") return <BookOpenCheck className="w-3.5 h-3.5 text-sky-600" />;
    if (type === "ruta") return <Landmark className="w-3.5 h-3.5 text-emerald-600" />;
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
    <header className="sticky top-0 z-30 flex items-center justify-between gap-3 px-4 lg:px-6 h-16 sm:h-[68px] hub-header">
      {/* Izquierda: Marca CAYCES HUB */}
      <button
        type="button"
        onClick={onGoHome}
        className="flex items-center gap-2.5 shrink-0 text-left group cursor-pointer"
        title="Ir al Panel principal"
      >
        <span className="w-10 h-10 rounded-xl bg-gradient-to-br from-[#174063] via-[#0a8fa8] to-[#00BBA7] flex items-center justify-center shadow-md shadow-cyan-900/15 group-hover:scale-105 transition-transform">
          <img src="/cayces-hub-logo.png" alt="CAYCES" className="h-6 w-6 object-contain" />
        </span>
        <span className="hidden sm:flex flex-col leading-none">
          <span className="hub-display text-[22px] text-[#174063] tracking-tight">
            CAYCES <span className="hub-grad-text">HUB</span>
          </span>
          <span className="text-[9.5px] font-bold tracking-[0.12em] text-[#5d7487] uppercase mt-0.5">
            Preparación SERUMS
          </span>
        </span>
      </button>

      {/* Centro: Buscador Global con Ctrl+K, Filtrar y Micrófono */}
      <div className="relative flex-1 max-w-2xl mx-auto">
        <div className="flex items-center w-full bg-slate-100/90 border border-slate-200 rounded-2xl px-3 py-1.5 focus-within:ring-2 focus-within:ring-[#00B9D3]/25 focus-within:border-[#00B9D3] focus-within:bg-white transition-all">
          <Search className="w-4 h-4 text-slate-400 shrink-0 mr-2" />
          <input
            ref={searchInputRef}
            id="global-search-input"
            type="text"
            placeholder="Buscar clases, temas, simulacros, preguntas..."
            value={activeSearch}
            onChange={(e) => handleSearchChange(e.target.value)}
            onFocus={() => setSearchFocused(true)}
            onBlur={() => setTimeout(() => setSearchFocused(false), 180)}
            className="w-full min-w-0 bg-transparent text-xs sm:text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none"
          />

          <div className="flex items-center gap-1.5 shrink-0 ml-2">
            <kbd className="hidden lg:inline-flex items-center px-2 py-0.5 rounded-lg bg-white border border-slate-200 text-[10px] font-bold text-slate-500 shadow-2xs">
              Ctrl + K
            </kbd>

            {/* Botón Filtrar */}
            <div className="relative">
              <button
                type="button"
                onClick={() => setFilterOpen((v) => !v)}
                className={`hidden sm:inline-flex items-center gap-1 px-2.5 py-1 rounded-xl border text-[11px] font-bold transition-colors cursor-pointer ${
                  searchFilter !== "all"
                    ? "bg-[#174063] text-white border-[#174063]"
                    : "bg-white text-slate-600 border-slate-200 hover:bg-slate-50"
                }`}
                title="Filtrar búsqueda"
              >
                <SlidersHorizontal className="w-3 h-3" />
                <span>{FILTER_LABELS[searchFilter]}</span>
                <ChevronDown className="w-3 h-3 opacity-70" />
              </button>

              {filterOpen && (
                <div className="absolute right-0 mt-2 w-40 rounded-xl bg-white border border-slate-200 shadow-xl py-1 z-50">
                  {(Object.keys(FILTER_LABELS) as SearchFilterType[]).map((key) => (
                    <button
                      key={key}
                      type="button"
                      onMouseDown={(e) => {
                        e.preventDefault();
                        setSearchFilter(key);
                        setFilterOpen(false);
                        searchInputRef.current?.focus();
                      }}
                      className={`w-full text-left px-3 py-1.5 text-xs font-bold transition-colors ${
                        searchFilter === key
                          ? "bg-cyan-50 text-[#0a8fa8]"
                          : "text-slate-700 hover:bg-slate-50"
                      }`}
                    >
                      {key === "all" ? "Todo" : FILTER_LABELS[key]}
                    </button>
                  ))}
                </div>
              )}
            </div>

            {speechSupported && (
              <button
                type="button"
                onClick={toggleVoiceSearch}
                className={`p-1.5 rounded-lg transition-colors cursor-pointer ${
                  listening
                    ? "bg-rose-100 text-rose-600 animate-pulse"
                    : "text-slate-400 hover:text-[#0a8fa8] hover:bg-slate-200/60"
                }`}
                title={listening ? "Escuchando..." : "Buscar por voz"}
              >
                {listening ? <MicOff className="w-3.5 h-3.5" /> : <Mic className="w-3.5 h-3.5" />}
              </button>
            )}
          </div>
        </div>

        {/* Dropdown de resultados */}
        {searchFocused && q.length >= 2 && searchResults.length > 0 && (
          <div className="absolute left-0 right-0 mt-2 bg-white rounded-2xl shadow-xl border border-slate-100 overflow-hidden z-50">
            <div className="px-3.5 py-2 border-b border-slate-100 bg-slate-50/60 flex items-center justify-between">
              <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                {searchResults.length} resultado{searchResults.length !== 1 ? "s" : ""} para "{activeSearch}"
              </p>
              {searchFilter !== "all" && (
                <button
                  type="button"
                  onMouseDown={(e) => {
                    e.preventDefault();
                    setSearchFilter("all");
                  }}
                  className="text-[10px] font-bold text-[#0a8fa8] hover:underline"
                >
                  Ver todo
                </button>
              )}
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

      {/* Derecha: Panel Admin, Simulacro Rápido, Racha, Notificaciones, Perfil */}
      <div className="flex items-center gap-2 shrink-0">
        {onOpenAdmin && (
          <button
            id="header-admin-btn"
            type="button"
            onClick={onOpenAdmin}
            className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-extrabold text-white bg-gradient-to-r from-[#0f2e48] to-[#174063] hover:brightness-110 rounded-xl transition-all shadow-sm cursor-pointer"
            title="Abrir Panel de Administración"
          >
            <ShieldCheck className="w-3.5 h-3.5 text-cyan-300" />
            <span className="hidden sm:inline">Panel Admin</span>
            <span className="sm:hidden">Admin</span>
          </button>
        )}
        {!onOpenAdmin && devAdminHref && (
          <a
            href={devAdminHref}
            className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-extrabold text-[#174063] bg-cyan-50 hover:bg-cyan-100 border border-cyan-200 rounded-xl transition-all shadow-2xs"
            title="El Panel Admin corre en el puerto 3001 (npm run admin)"
          >
            <ShieldCheck className="w-3.5 h-3.5 text-[#0a8fa8]" />
            <span className="hidden sm:inline">Abrir Admin (:3001)</span>
            <span className="sm:hidden">Admin :3001</span>
          </a>
        )}
        {onQuickSimulacro && (
          <button
            id="quick-simulacro-btn"
            onClick={onQuickSimulacro}
            className="hidden lg:flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold text-purple-700 bg-purple-50 hover:bg-purple-100 border border-purple-200 rounded-xl transition-all shadow-2xs cursor-pointer"
          >
            <Clock className="w-3.5 h-3.5" />
            <span>Simulacro Rápido</span>
          </button>
        )}

        <div
          id="streak-badge"
          className="flex items-center gap-1.5 px-3 py-1.5 bg-gradient-to-r from-amber-50 to-orange-50 border border-amber-300/80 rounded-xl text-xs sm:text-sm font-extrabold text-amber-900 shadow-2xs"
          title="Racha de estudio continuo"
        >
          <Flame className="w-4 h-4 text-amber-500 fill-amber-500" />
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
            <div className="absolute right-0 mt-2 w-80 sm:w-96 bg-white rounded-2xl shadow-xl border border-slate-100 overflow-hidden z-50">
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

        {/* Pill de Usuario */}
        {userName && (
          <button
            onClick={() => {
              if (onOpenProfile) onOpenProfile();
            }}
            className="flex items-center gap-2 pl-1.5 pr-2.5 py-1 bg-slate-100 hover:bg-slate-200/80 border border-slate-200 rounded-xl transition-all cursor-pointer"
            title="Mi perfil"
          >
            <span
              className="w-7 h-7 rounded-lg flex items-center justify-center text-white text-xs font-black"
              style={{ backgroundColor: careerColor }}
            >
              {userName.charAt(0).toUpperCase()}
            </span>
            <span className="hidden md:block text-left">
              <span className="block text-[11px] font-bold text-slate-800 leading-none max-w-[115px] truncate">
                {userName}
              </span>
              <span className="block text-[10px] text-slate-500 leading-none mt-0.5 max-w-[115px] truncate">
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
