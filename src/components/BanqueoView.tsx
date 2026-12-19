import React, { useState, useEffect } from "react";
import {
  Flame,
  Play,
  Clock,
  Award,
  ArrowLeft,
  CheckCircle,
  User,
  Download,
  Video,
  Lock,
} from "lucide-react";
import { SafeMediaPlayer, getVideoEmbedUrl } from "./LiveClassesView";
import {
  findMatchingTeacherPhoto,
  getGoogleDriveFallbackThumbnailUrl,
  getGoogleDriveThumbnailUrl,
  getYouTubeThumbnailUrl,
} from "../lib/classCatalog";
import { api } from "../lib/api";

interface LegalDoc {
  title: string;
  code: string;
  type: string;
  url: string;
  size: string;
}

interface VideoSession {
  id: string;
  title: string;
  description: string;
  tag: string;
  videoUrl: string;
  poster: string;
  durationMinutes: number;
  lecturer: string;
  lecturerPhoto?: string;
  role: string;
  topicLabel: string;
  baseLegal: LegalDoc[];
  trialLocked?: boolean;
}

const BanqueoCardPreview: React.FC<{
  video: VideoSession;
  onOpen: () => void;
}> = ({ video, onOpen }) => {
  const ytThumb = getYouTubeThumbnailUrl(video.videoUrl);
  const gdriveThumb = getGoogleDriveThumbnailUrl(video.videoUrl);
  const gdriveFallbackThumb = getGoogleDriveFallbackThumbnailUrl(video.videoUrl);
  const initialImg = video.poster?.trim() || ytThumb || gdriveThumb || "";

  const [imgSrc, setImgSrc] = useState<string>(initialImg);
  const [imgVisible, setImgVisible] = useState<boolean>(Boolean(initialImg));
  const [fallbackStep, setFallbackStep] = useState<number>(0);

  useEffect(() => {
    const next = video.poster?.trim() || ytThumb || gdriveThumb || "";
    setImgSrc(next);
    setImgVisible(Boolean(next));
    setFallbackStep(0);
  }, [video.poster, video.videoUrl, ytThumb, gdriveThumb]);

  const { type, embedUrl } = getVideoEmbedUrl(video.videoUrl);

  const handleImgError = () => {
    if (ytThumb && fallbackStep === 0) {
      setFallbackStep(1);
      setImgSrc(ytThumb.replace("/hqdefault.jpg", "/mqdefault.jpg"));
      return;
    }
    if (gdriveFallbackThumb && fallbackStep === 0) {
      setFallbackStep(1);
      setImgSrc(gdriveFallbackThumb);
      return;
    }
    setImgVisible(false);
  };

  return (
    <div className="relative w-full aspect-video overflow-hidden bg-slate-950">
      {/* Base para archivos de video directos (.mp4/.webm) */}
      {type === "video" && embedUrl && (
        <video
          src={`${embedUrl}#t=0.5`}
          poster={video.poster || undefined}
          preload="metadata"
          muted
          playsInline
          className="absolute inset-0 w-full h-full object-cover pointer-events-none"
        />
      )}

      {/* Imagen de miniatura real de Google Drive / YouTube / Poster (sin cargar 28 iframes simultáneos) */}
      {imgVisible && imgSrc ? (
        <img
          src={imgSrc}
          alt={video.title}
          loading="lazy"
          referrerPolicy="no-referrer"
          onError={handleImgError}
          className="absolute inset-0 z-[1] w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
        />
      ) : (
        <div className="absolute inset-0 bg-gradient-to-br from-slate-900 via-slate-800 to-emerald-950 flex items-center justify-center p-4 text-center">
          <p className="text-xs font-extrabold text-white/80 line-clamp-3 max-w-[85%]">{video.title}</p>
        </div>
      )}

      {/* Sombra sutil inferior para legibilidad */}
      <div className="absolute inset-x-0 bottom-0 h-14 bg-gradient-to-t from-black/70 via-black/25 to-transparent pointer-events-none z-[2]" />

      {video.tag && (
        <div className="absolute top-3 left-3 z-[3] pointer-events-none">
          <span className="text-[10px] font-bold px-2.5 py-1 rounded-full bg-slate-900/80 backdrop-blur-sm text-white border border-white/15">
            {video.tag}
          </span>
        </div>
      )}

      {/* Botón Play central limpio */}
      <div className="absolute inset-0 z-[3] flex items-center justify-center pointer-events-none">
        <div className="w-14 h-12 rounded-2xl bg-black/75 text-white flex items-center justify-center group-hover:scale-110 group-hover:bg-emerald-600 transition-all shadow-lg border border-white/15">
          {video.trialLocked ? (
            <Lock className="w-5 h-5 text-white" />
          ) : (
            <Play className="w-6 h-6 fill-white translate-x-0.5" />
          )}
        </div>
      </div>

      <div className="absolute bottom-3 right-3 z-[3] text-[11px] font-semibold text-white bg-black/75 px-2 py-0.5 rounded backdrop-blur-sm pointer-events-none">
        {video.durationMinutes > 0 ? `${video.durationMinutes} min` : "Video HD"}
      </div>

      {/* Capa clicable transparente para abrir la sesión de frente */}
      <div
        onClick={(e) => {
          e.stopPropagation();
          onOpen();
        }}
        className="absolute inset-0 z-10 cursor-pointer"
        aria-label={`Abrir ${video.title}`}
      />
    </div>
  );
};

export const BanqueoView: React.FC = () => {
  const [videos, setVideos] = useState<VideoSession[]>([]);
  const [systemTeachers, setSystemTeachers] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeVideo, setActiveVideo] = useState<VideoSession | null>(null);
  const [activeTab, setActiveTab] = useState<"notes" | "docs">("notes");
  const [userNote, setUserNote] = useState<string>("");
  const [savedNotes, setSavedNotes] = useState<string[]>([]);

  useEffect(() => {
    api.listBanqueoSessions()
      .then(r => setVideos((r.sessions || []) as VideoSession[]))
      .catch(() => setVideos([]))
      .finally(() => setLoading(false));
    api.listTeachers()
      .then(r => setSystemTeachers(r.teachers || []))
      .catch(() => setSystemTeachers([]));
  }, []);

  useEffect(() => {
    if (!activeVideo) return;
    try {
      setSavedNotes(JSON.parse(localStorage.getItem(`aula_banqueo_notes_${activeVideo.id}`) || "[]"));
    } catch {
      setSavedNotes([]);
    }
  }, [activeVideo?.id]);

  const handleSaveNote = () => {
    if (userNote.trim()) {
      const nextNotes = [...savedNotes, userNote.trim()];
      setSavedNotes(nextNotes);
      try { localStorage.setItem(`aula_banqueo_notes_${activeVideo?.id}`, JSON.stringify(nextNotes)); } catch { /* almacenamiento no disponible */ }
      setUserNote("");
    }
  };

  const openSession = async (video: VideoSession) => {
    if (video.trialLocked) {
      window.dispatchEvent(new CustomEvent("aula:trial-lock"));
      return;
    }
    try {
      await api.openBanqueoSession(video.id);
      setActiveVideo(video);
    } catch {
      window.dispatchEvent(new CustomEvent("aula:trial-lock"));
    }
  };

  if (activeVideo) {
    return (
      <div className="w-full space-y-4 sm:space-y-6 max-w-7xl mx-auto pb-12">
        {/* Encabezado + Volver */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-4 pb-2 border-b border-slate-200">
          <div className="flex items-start sm:items-center gap-3 min-w-0">
            <button
              onClick={() => {
                setActiveVideo(null);
                setActiveTab("notes");
              }}
              className="p-2 rounded-xl border border-slate-200 hover:bg-slate-100 text-slate-700 transition-colors shrink-0"
              title="Volver al Jueves de Banqueo"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
                <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800">
                  Jueves de Banqueo
                </span>
                {activeVideo.topicLabel && (
                  <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-slate-100 text-slate-600">
                    {activeVideo.topicLabel}
                  </span>
                )}
              </div>
              <h1 className="text-base sm:text-xl font-extrabold text-slate-900 tracking-tight mt-0.5 break-words">
                {activeVideo.title}
              </h1>
            </div>
          </div>
        </div>

        {/* Video Player & Materiales */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-6">
          {/* Izquierda: Video (8 Cols) */}
          <div className="lg:col-span-8 space-y-4 min-w-0 w-full">
            <div className="relative w-full aspect-video min-h-[210px] sm:min-h-[320px] rounded-xl sm:rounded-2xl overflow-hidden bg-black shadow-lg border border-slate-800">
              <SafeMediaPlayer
                src={activeVideo.videoUrl}
                title={activeVideo.title}
                poster={activeVideo.poster}
                showPreview={false}
                onDurationDetected={(mins) => {
                  setActiveVideo((prev) =>
                    prev && (!prev.durationMinutes || prev.durationMinutes <= 0)
                      ? { ...prev, durationMinutes: mins }
                      : prev
                  );
                  setVideos((prev) =>
                    prev.map((v) =>
                      v.id === activeVideo.id && (!v.durationMinutes || v.durationMinutes <= 0)
                        ? { ...v, durationMinutes: mins }
                        : v
                    )
                  );
                }}
              />
            </div>

            {/* Card del docente */}
            {(() => {
              const teacherPhoto = findMatchingTeacherPhoto(
                activeVideo.lecturer,
                systemTeachers,
                activeVideo.lecturerPhoto
              );
              return (
                <div className="p-4 sm:p-5 rounded-2xl bg-white border border-slate-200/80 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-4">
                  <div className="flex items-center gap-3 sm:gap-4 min-w-0">
                    <div className="w-12 h-12 sm:w-14 sm:h-14 rounded-2xl overflow-hidden bg-slate-100 border border-slate-200 flex items-center justify-center shrink-0">
                      {teacherPhoto ? (
                        <img
                          src={teacherPhoto}
                          alt={activeVideo.lecturer || "Docente"}
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <User className="w-6 h-6 text-slate-500" />
                      )}
                    </div>
                    <div className="min-w-0">
                      <p className="text-[10px] font-bold uppercase tracking-wider text-emerald-600">Docente</p>
                      <h4 className="text-sm sm:text-base font-extrabold text-slate-900 truncate">
                        {activeVideo.lecturer || "Docente CAYCES"}
                      </h4>
                      <p className="text-xs text-slate-500 truncate">{activeVideo.role}</p>
                    </div>
                  </div>
                  <div className="text-left sm:text-right text-xs shrink-0">
                    <span className="font-semibold text-emerald-700">Duración</span>
                    <p className="text-slate-500 text-sm font-bold">
                      {activeVideo.durationMinutes > 0 ? `${activeVideo.durationMinutes} minutos` : "Video-clase completa"}
                    </p>
                  </div>
                </div>
              );
            })()}
          </div>

          {/* Derecha: Apuntes y Base Legal (4 Cols) */}
          <div className="lg:col-span-4 min-w-0 w-full">
            <div className="rounded-2xl bg-white border border-slate-200/80 shadow-xs overflow-hidden flex flex-col min-h-[360px] lg:h-[520px]">
              {/* Tabs */}
              <div className="flex items-center border-b border-slate-200 bg-slate-50/80 p-1.5 gap-1">
                <button
                  onClick={() => setActiveTab("notes")}
                  className={`flex-1 py-2 text-xs font-bold rounded-xl transition-all ${
                    activeTab === "notes"
                      ? "bg-white text-slate-900 shadow-xs border border-slate-200/60"
                      : "text-slate-500 hover:text-slate-900"
                  }`}
                >
                  Mis Apuntes
                </button>
                <button
                  onClick={() => setActiveTab("docs")}
                  className={`flex-1 py-2 text-xs font-bold rounded-xl transition-all ${
                    activeTab === "docs"
                      ? "bg-white text-slate-900 shadow-xs border border-slate-200/60"
                      : "text-slate-500 hover:text-slate-900"
                  }`}
                >
                  Base Legal
                </button>
              </div>

              {/* Tab 1: Mis Apuntes */}
              {activeTab === "notes" && (
                <div className="flex-1 p-4 overflow-y-auto flex flex-col justify-between space-y-3">
                  <div className="space-y-2">
                    <p className="text-xs font-semibold text-slate-700">Tus notas de esta sesión:</p>
                    <div className="space-y-2 max-h-48 overflow-y-auto">
                      {savedNotes.map((n, i) => (
                        <div
                          key={i}
                          className="p-2.5 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-800 flex items-start gap-2"
                        >
                          <CheckCircle className="w-3.5 h-3.5 text-emerald-600 shrink-0 mt-0.5" />
                          <span>{n}</span>
                        </div>
                      ))}
                      {savedNotes.length === 0 && <p className="text-xs text-slate-400 italic py-3">Aún no guardaste apuntes de esta sesión.</p>}
                    </div>
                  </div>

                  <div className="space-y-2 pt-2 border-t border-slate-100">
                    <textarea
                      placeholder="Escribe un apunte rápido para tu examen..."
                      value={userNote}
                      onChange={(e) => setUserNote(e.target.value)}
                      className="w-full text-xs p-2.5 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-600 resize-none h-18"
                    />
                    <button
                      onClick={handleSaveNote}
                      className="w-full py-2 bg-slate-900 hover:bg-slate-800 text-white rounded-xl text-xs font-bold"
                    >
                      Guardar Apunte
                    </button>
                  </div>
                </div>
              )}

              {/* Tab 2: Base Legal */}
              {activeTab === "docs" && (
                <div className="flex-1 p-4 overflow-y-auto space-y-3">
                  <p className="text-xs text-slate-500">
                    Documentos normativos oficiales vinculados a esta sesión:
                  </p>
                  {activeVideo.baseLegal.map((doc, idx) => (
                    <div
                      key={idx}
                      className="p-3 rounded-xl border border-slate-200 bg-white flex items-center justify-between gap-2"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div className="w-8 h-8 rounded-lg bg-rose-50 text-rose-700 border border-rose-200 flex items-center justify-center font-bold text-xs shrink-0">
                          {doc.type}
                        </div>
                        <div className="min-w-0">
                          <p className="text-xs font-bold text-slate-900 truncate">{doc.title}</p>
                          <p className="text-[11px] text-slate-400">{doc.size} • {doc.code}</p>
                        </div>
                      </div>
                      <a
                        href={doc.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="p-2 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 shrink-0 inline-flex items-center justify-center"
                        title="Descargar"
                      >
                        <Download className="w-4 h-4" />
                      </a>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="w-full space-y-6 sm:space-y-8 max-w-7xl mx-auto pb-12">
      {/* Header */}
      <div className="relative overflow-hidden rounded-3xl bg-gradient-to-r from-[#174063] via-[#0a8fa8] to-[#00BBA7] p-5 sm:p-6 md:p-8 text-white border border-slate-800 shadow-xl">
        <div className="absolute top-0 right-0 -mt-12 -mr-12 w-80 h-80 bg-emerald-500/10 rounded-full blur-3xl pointer-events-none"></div>
        <div className="absolute bottom-0 left-1/4 -mb-24 w-72 h-72 bg-amber-500/10 rounded-full blur-3xl pointer-events-none"></div>
        <div className="relative z-10 flex flex-col md:flex-row md:items-end justify-between gap-5 sm:gap-6">
          <div className="space-y-2 max-w-2xl">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-emerald-500/20 border border-emerald-500/30 text-emerald-300 text-xs font-semibold">
              <Flame className="w-3.5 h-3.5" />
              Jueves de Banqueo
            </div>
            <h1 className="text-xl sm:text-3xl font-extrabold text-white tracking-tight">Video-Clases del Banqueo</h1>
            <p className="text-slate-300 text-xs sm:text-sm leading-relaxed">
              Reproduce las video-clases del banqueo, revisa tus apuntes y consulta la base legal de cada sesión.
            </p>
          </div>
          <div className="grid grid-cols-3 sm:flex sm:items-center gap-2 sm:gap-3 flex-wrap">
            <div className="rounded-2xl bg-white/10 border border-white/15 backdrop-blur-sm px-3 sm:px-4 py-2.5 sm:py-3 flex items-center gap-2 sm:gap-3">
              <div className="p-1.5 sm:p-2 rounded-xl bg-emerald-500/20 text-emerald-300 shrink-0">
                <Play className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
              </div>
              <div className="min-w-0">
                <p className="text-[9px] sm:text-[10px] font-bold text-slate-300 uppercase tracking-wider truncate">Video-Clases</p>
                <p className="text-sm sm:text-lg font-extrabold text-white">{videos.length}</p>
              </div>
            </div>
            <div className="rounded-2xl bg-white/10 border border-white/15 backdrop-blur-sm px-3 sm:px-4 py-2.5 sm:py-3 flex items-center gap-2 sm:gap-3">
              <div className="p-1.5 sm:p-2 rounded-xl bg-amber-500/20 text-amber-300 shrink-0">
                <Clock className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
              </div>
              <div className="min-w-0">
                <p className="text-[9px] sm:text-[10px] font-bold text-slate-300 uppercase tracking-wider truncate">Duración total</p>
                <p className="text-sm sm:text-lg font-extrabold text-white">
                  {(() => {
                    const totalMin = videos.reduce((acc, v) => acc + (v.durationMinutes || 0), 0);
                    return totalMin > 0 ? `${totalMin} min` : "Acceso 24/7";
                  })()}
                </p>
              </div>
            </div>
            <div className="rounded-2xl bg-white/10 border border-white/15 backdrop-blur-sm px-3 sm:px-4 py-2.5 sm:py-3 flex items-center gap-2 sm:gap-3">
              <div className="p-1.5 sm:p-2 rounded-xl bg-purple-500/20 text-purple-300 shrink-0">
                <Award className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
              </div>
              <div className="min-w-0">
                <p className="text-[9px] sm:text-[10px] font-bold text-slate-300 uppercase tracking-wider truncate">Base Legal</p>
                <p className="text-sm sm:text-lg font-extrabold text-white">
                  {videos.reduce((acc, v) => acc + (v.baseLegal?.length || 0), 0)} docs
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Sesiones */}
      {loading && (
        <div className="flex items-center justify-center py-16">
          <div className="text-center space-y-3">
            <div className="w-10 h-10 rounded-full border-4 border-emerald-200 border-t-emerald-600 animate-spin mx-auto"></div>
            <p className="text-sm font-bold text-slate-500">Cargando sesiones de banqueo…</p>
          </div>
        </div>
      )}

      {!loading && videos.length === 0 && (
        <div className="rounded-3xl border-2 border-dashed border-slate-200 bg-slate-50/40 p-12 text-center space-y-3">
          <Video className="w-14 h-14 text-slate-300 mx-auto" />
          <h3 className="text-base font-extrabold text-slate-800">Próximamente</h3>
          <p className="text-sm text-slate-500 max-w-sm mx-auto">
            Las clases de banqueo estarán disponibles muy pronto. Mantente atento al calendario.
          </p>
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5 sm:gap-6">
        {videos.map((video) => {
          const cardTeacherPhoto = findMatchingTeacherPhoto(
            video.lecturer,
            systemTeachers,
            video.lecturerPhoto
          );
          return (
            <div
              key={video.id}
              className="group rounded-3xl bg-white border border-slate-200/90 shadow-sm hover:shadow-xl hover:-translate-y-0.5 transition-all duration-300 overflow-hidden flex flex-col cursor-pointer"
              onClick={() => { void openSession(video); }}
            >
              <BanqueoCardPreview
                video={video}
                onOpen={() => { void openSession(video); }}
              />
              <div className="p-5 pt-5 flex flex-col flex-1 space-y-4">
                <div className="space-y-2">
                  <h3 className="text-base font-extrabold text-slate-900 leading-snug">{video.title}</h3>
                  {video.description && (
                    <p className="text-xs text-slate-500 leading-relaxed">{video.description}</p>
                  )}
                  {video.lecturer && (
                    <div className="flex items-center gap-2 pt-0.5">
                      <span className="w-6 h-6 rounded-full overflow-hidden bg-slate-100 border border-slate-200 shrink-0 inline-flex items-center justify-center">
                        {cardTeacherPhoto ? (
                          <img src={cardTeacherPhoto} alt={video.lecturer} className="w-full h-full object-cover" />
                        ) : (
                          <User className="w-3.5 h-3.5 text-slate-400" />
                        )}
                      </span>
                      <div className="min-w-0">
                        <p className="text-xs font-bold text-slate-700 truncate">{video.lecturer}</p>
                        {video.role && <p className="text-[10px] text-slate-400 truncate">{video.role}</p>}
                      </div>
                    </div>
                  )}
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    {video.topicLabel && <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-slate-100 text-slate-600">{video.topicLabel}</span>}
                    <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-slate-100 text-slate-600">{video.baseLegal?.length || 0} docs</span>
                  </div>
                </div>
                <div className="flex items-center justify-between text-[11px] text-slate-400 font-semibold">
                  <span className="flex items-center gap-1">
                    <Clock className="w-3.5 h-3.5" />{" "}
                    {video.durationMinutes > 0 ? `${video.durationMinutes} min` : "Video-clase"}
                  </span>
                  <span className="flex items-center gap-1">
                    <CheckCircle className="w-3.5 h-3.5" /> Apuntes y base legal
                  </span>
                </div>
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    void openSession(video);
                  }}
                  className="w-full py-2.5 rounded-xl bg-[#174063] hover:bg-[#00a3b8] text-white text-xs font-bold flex items-center justify-center gap-1.5 transition-colors cursor-pointer mt-auto"
                >
                  {video.trialLocked ? <><Lock className="w-3.5 h-3.5" /> Activar para ver</> : <><Play className="w-3.5 h-3.5 fill-current" /> Reproducir video</>}
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
