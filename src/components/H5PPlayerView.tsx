import React, { useState, useEffect, useRef } from "react";
import {
  Gamepad2,
  Play,
  Clock,
  ArrowLeft,
  Search,
  ListChecks,
  Puzzle,
  Film,
  CheckCircle,
  Timer,
  ExternalLink,
  Trophy,
  Lock,
} from "lucide-react";
import { H5PContent } from "../types";

interface H5PPlayerViewProps {
  contents: H5PContent[];
  onUploadContent?: (content: H5PContent) => void;
}

const typeMeta: Record<string, { label: string; icon: any; grad: string; chip: string; text: string }> = {
  video_interactive: {
    label: "Video Interactivo",
    icon: Film,
    grad: "from-rose-600 to-red-500",
    chip: "bg-rose-50 text-rose-700 border border-rose-200",
    text: "text-rose-700",
  },
  quiz: {
    label: "Quiz",
    icon: ListChecks,
    grad: "from-violet-600 to-purple-500",
    chip: "bg-violet-50 text-violet-700 border border-violet-200",
    text: "text-violet-700",
  },
  arrastra_y_suelta: {
    label: "Arrastra y Suelta",
    icon: Puzzle,
    grad: "from-blue-600 to-cyan-500",
    chip: "bg-blue-50 text-blue-700 border border-blue-200",
    text: "text-blue-700",
  },
};

const getMeta = (type: string) =>
  typeMeta[type] || {
    label: "Juego Interactivo",
    icon: Gamepad2,
    grad: "from-slate-700 to-slate-900",
    chip: "bg-slate-100 text-slate-600 border border-slate-200",
    text: "text-slate-700",
  };

const typeKeys = ["todos", "video_interactive", "quiz", "arrastra_y_suelta"];

export const H5PPlayerView: React.FC<H5PPlayerViewProps> = ({ contents }) => {
  const [activeContentId, setActiveContentId] = useState<string | null>(null);
  const [searchTerm, setSearchTerm] = useState("");
  const [activeType, setActiveType] = useState<string>("todos");

  const activeContent = contents.find((c) => c.id === activeContentId) || null;

  const filtered = contents.filter((c) => {
    const matchesType = activeType === "todos" || c.type === activeType;
    const term = searchTerm.toLowerCase();
    const matchesSearch =
      !term ||
      c.title.toLowerCase().includes(term) ||
      c.description.toLowerCase().includes(term);
    return matchesType && matchesSearch;
  });

  if (activeContent) {
    return <H5PPlayer content={activeContent} onBack={() => setActiveContentId(null)} />;
  }

  return (
    <div className="space-y-8 max-w-7xl mx-auto pb-12">
      {/* Header */}
      <div className="relative overflow-hidden rounded-3xl bg-gradient-to-r from-slate-900 via-slate-850 to-purple-950 p-6 md:p-8 text-white border border-slate-800 shadow-xl">
        <div className="absolute top-0 right-0 -mt-12 -mr-12 w-80 h-80 bg-purple-500/10 rounded-full blur-3xl pointer-events-none"></div>
        <div className="absolute bottom-0 left-1/4 -mb-24 w-72 h-72 bg-emerald-500/10 rounded-full blur-3xl pointer-events-none"></div>
        <div className="relative z-10 space-y-2">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-purple-500/20 border border-purple-500/30 text-purple-300 text-xs font-semibold">
            <Gamepad2 className="w-3.5 h-3.5" />
            Aprende Jugando
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-white tracking-tight">Juegos Interactivos</h1>
          <p className="text-slate-300 text-sm leading-relaxed">
            Aprende jugando con quizzes, videos interactivos y más. Contenido publicado por el equipo docente.
          </p>
        </div>
      </div>

      {/* Search and filters */}
      <div className="flex flex-col lg:flex-row gap-4 items-stretch lg:items-center justify-between">
        <div className="relative flex-1 max-w-md">
          <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Buscar juegos..."
            className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-white border border-slate-200 text-sm font-semibold focus:outline-none focus:ring-2 focus:ring-purple-500/20 focus:border-purple-500"
          />
        </div>
        <div className="flex items-center gap-1 bg-white border border-slate-200 rounded-xl p-1 flex-wrap">
          {typeKeys.map((key) => {
            const meta = key === "todos" ? { label: "Todos", icon: Gamepad2 } : getMeta(key);
            const LIcon = meta.icon;
            return (
              <button
                key={key}
                onClick={() => setActiveType(key)}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[11px] font-bold transition-colors cursor-pointer ${
                  activeType === key
                    ? "bg-purple-600 text-white shadow-sm"
                    : "text-slate-600 hover:bg-slate-100"
                }`}
              >
                <LIcon className="w-3.5 h-3.5" />
                {meta.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Games grid */}
      {filtered.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-14 text-center">
          <div className="mx-auto w-14 h-14 rounded-2xl bg-slate-100 text-slate-400 flex items-center justify-center mb-3">
            <Gamepad2 className="w-6 h-6" />
          </div>
          <p className="text-sm font-bold text-slate-600">No se encontraron juegos</p>
          <p className="text-xs text-slate-400 mt-1">Prueba con otra palabra o cambia de filtro.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {filtered.map((content) => {
            const isTrialLocked = Boolean((content as any).trialLocked);
            const meta = getMeta(content.type);
            const Icon = meta.icon;
            return (
              <div
                key={content.id}
                className={`group rounded-3xl bg-white border border-slate-200/90 shadow-sm transition-all duration-300 overflow-hidden flex flex-col cursor-pointer ${isTrialLocked ? "opacity-75 hover:shadow-lg" : "hover:shadow-xl hover:-translate-y-0.5"}`}
                onClick={() => isTrialLocked ? window.dispatchEvent(new CustomEvent("aula:trial-lock")) : setActiveContentId(content.id)}
              >
                <div className={`relative h-24 bg-gradient-to-br ${meta.grad} p-5 flex items-start justify-between`}>
                  <div className="w-12 h-12 rounded-2xl bg-white/20 backdrop-blur-sm text-white flex items-center justify-center shadow-inner">
                    <Icon className="w-6 h-6" />
                  </div>
                  <span className={`text-[10px] font-bold px-2.5 py-1 rounded-full bg-white/90 backdrop-blur-sm ${meta.text}`}>
                    {meta.label}
                  </span>
                </div>

                <div className="p-5 pt-8 flex flex-col flex-1 space-y-4">
                  <div className="space-y-1.5">
                    <h3 className="text-base font-extrabold text-slate-900 leading-snug group-hover:text-slate-700 transition-colors">
                      {content.title}
                    </h3>
                    <p className="text-xs text-slate-500 leading-relaxed line-clamp-2">{content.description}</p>
                  </div>

                  <div className="flex items-center justify-between text-[11px] text-slate-400 font-semibold">
                    <span className="flex items-center gap-1">
                      <Clock className="w-3.5 h-3.5" /> {content.estimatedMinutes} min
                    </span>
                    <span className="flex items-center gap-1">
                      <Timer className="w-3.5 h-3.5" /> 1 min/juego
                    </span>
                  </div>

                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      if (isTrialLocked) window.dispatchEvent(new CustomEvent("aula:trial-lock"));
                      else setActiveContentId(content.id);
                    }}
                    className="w-full py-2.5 rounded-xl bg-slate-900 hover:bg-purple-600 text-white text-xs font-bold flex items-center justify-center gap-1.5 transition-colors cursor-pointer mt-auto"
                  >
                    {isTrialLocked ? <><Lock className="w-3.5 h-3.5" /> Activar para jugar</> : <><Play className="w-3.5 h-3.5 fill-current" /> Jugar ahora</>}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};

// ============ H5P PLAYER ============
interface PlayerProps {
  content: H5PContent;
  onBack: () => void;
}

const H5PPlayer: React.FC<PlayerProps> = ({ content, onBack }) => {
  const meta = getMeta(content.type);
  const Icon = meta.icon;
  const [secondsLeft, setSecondsLeft] = useState(80);
  const [finished, setFinished] = useState(false);
  const endRef = useRef<number>(0);
  const [tick, setTick] = useState(0);

  useEffect(() => {
    endRef.current = Date.now() + 80 * 1000;
    setSecondsLeft(80);
    setFinished(false);
  }, [content.id]);

  useEffect(() => {
    if (finished) return;
    const iv = setInterval(() => setTick(t => t + 1), 250);
    return () => clearInterval(iv);
  }, [finished]);

  useEffect(() => {
    if (finished) return;
    const remaining = Math.max(0, Math.ceil((endRef.current - Date.now()) / 1000));
    setSecondsLeft(remaining);
    if (remaining <= 0) setFinished(true);
  }, [tick, finished]);

  const getEmbedUrl = (url: string): string => {
    if (!url) return "";
    // YouTube
    const ytMatch = url.match(/(?:youtube\.com\/watch\?v=|youtu\.be\/)([^&]+)/);
    if (ytMatch) return `https://www.youtube.com/embed/${ytMatch[1]}`;
    // Vimeo
    const vimeoMatch = url.match(/vimeo\.com\/(\d+)/);
    if (vimeoMatch) return `https://player.vimeo.com/video/${vimeoMatch[1]}`;
    // Already embed
    if (url.includes("/embed/")) return url;
    // Google Drive
    const driveMatch = url.match(/drive\.google\.com\/file\/d\/([^/]+)/);
    if (driveMatch) return `https://drive.google.com/file/d/${driveMatch[1]}/preview`;
    return url;
  };

  const embedUrl = getEmbedUrl(content.contentUrl);

  return (
    <div className="max-w-4xl mx-auto pb-12 space-y-6">
      {/* Top bar */}
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <button
          onClick={onBack}
          className="text-xs font-bold text-slate-500 hover:text-purple-700 flex items-center gap-1.5 cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" /> Volver a juegos
        </button>
        <div className="flex items-center gap-2">
          <span className={`text-[11px] font-bold px-2.5 py-1 rounded-full ${meta.chip} flex items-center gap-1`}>
            <Icon className="w-3 h-3" /> {meta.label}
          </span>
          <span className={`flex items-center gap-1.5 px-3 py-2 rounded-xl font-extrabold text-sm ${
            secondsLeft <= 15 && secondsLeft > 0 && !finished
              ? "bg-red-500/90 text-white animate-pulse"
              : finished
              ? "bg-emerald-500 text-white"
              : "bg-slate-900 text-white"
          }`}>
            <Timer className="w-4 h-4" /> {Math.floor(secondsLeft / 60)}:{(secondsLeft % 60).toString().padStart(2, "0")}
          </span>
        </div>
      </div>

      <div className="rounded-3xl bg-white border border-slate-200 shadow-xl overflow-hidden">
        <div className={`bg-gradient-to-r ${meta.grad} px-6 py-4 flex items-center justify-between`}>
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-11 h-11 rounded-2xl bg-white/20 backdrop-blur-sm text-white flex items-center justify-center shrink-0">
              <Icon className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2 className="text-base sm:text-lg font-extrabold text-white leading-tight truncate">{content.title}</h2>
              <p className="text-[11px] text-white/80">{content.estimatedMinutes} min estimados</p>
            </div>
          </div>
          {content.contentUrl && (
            <a
              href={content.contentUrl}
              target="_blank"
              rel="noopener noreferrer"
              onClick={(e) => e.stopPropagation()}
              className="hidden sm:flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-black/20 text-white text-[10px] font-bold hover:bg-black/30 transition-colors"
            >
              <ExternalLink className="w-3 h-3" /> Abrir enlace
            </a>
          )}
        </div>

        <div className="p-6 md:p-8">
          {content.description && (
            <p className="text-xs text-slate-500 leading-relaxed mb-5">{content.description}</p>
          )}

          {finished ? (
            <div className="text-center py-10 space-y-4">
              <div className="mx-auto w-16 h-16 rounded-full bg-emerald-50 flex items-center justify-center">
                <Trophy className="w-8 h-8 text-emerald-500" />
              </div>
              <h3 className="text-lg font-extrabold text-slate-900">Tiempo completado</h3>
              <p className="text-xs text-slate-500">Has completado el tiempo de juego para este contenido.</p>
              <button
                onClick={() => {
                  endRef.current = Date.now() + 60 * 1000;
                  setSecondsLeft(60);
                  setFinished(false);
                }}
                className="px-5 py-2.5 rounded-xl bg-purple-600 text-white text-xs font-bold flex items-center gap-1.5 mx-auto hover:bg-purple-700 cursor-pointer transition-colors"
              >
                <Play className="w-4 h-4 fill-current" /> Volver a jugar
              </button>
            </div>
          ) : embedUrl ? (
            <div className="w-full aspect-video rounded-2xl overflow-hidden bg-slate-50 border border-slate-200 relative">
              <iframe
                src={embedUrl}
                className="w-full h-full border-0"
                allowFullScreen
                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                title={content.title}
              />
            </div>
          ) : (
            <div className="text-center py-10 space-y-3">
              <div className="mx-auto w-14 h-14 rounded-2xl bg-slate-100 text-slate-400 flex items-center justify-center">
                <Gamepad2 className="w-7 h-7" />
              </div>
              <p className="text-sm font-bold text-slate-600">Sin enlace de contenido</p>
              <p className="text-xs text-slate-400">El administrador debe configurar la URL del juego.</p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
