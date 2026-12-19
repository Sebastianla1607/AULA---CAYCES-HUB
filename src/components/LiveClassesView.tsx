import React, { useState } from "react";
import {
  Play,
  Download,
  Sparkles,
  ChevronLeft,
  ChevronRight,
  Clock,
  User,
  ArrowLeft,
  ArrowRight,
  CheckCircle,
  CheckCircle2,
  GraduationCap,
  Trophy,
  Video,
  Layers,
  Activity,
  HeartPulse,
  ShieldCheck,
  FileSpreadsheet,
  Stethoscope,
  BookOpen,
  Users,
  Lock,
  Maximize2,
  Minimize2,
  RotateCw,
} from "lucide-react";
import { ClassItem, ThematicArea, TransversalTopic, AreaCard, ClassExamResult, CatalogThematicArea } from "../types";
import { ClassExamRunner } from "./ClassExamRunner";
import { SlidesPreview, getSlidesEmbedUrl } from "./SlidesPreview";
import { RichNotesEditor } from "./RichNotesEditor";
import { parseDate, dateParts } from "../lib/dates";
import { api } from "../lib/api";

// Portadas oficiales CAYCES HUB de las 5 áreas temáticas (16:9, con el lobo de la marca).
const AREA_COVERS: Record<string, string> = {
  "Salud Pública": "/areas/area-salud-publica.jpg",
  "Gestión de Servicios de Salud": "/areas/area-gestion-servicios.jpg",
  "Cuidado Integral de la Salud": "/areas/area-cuidado-integral.jpg",
  "Ética e Interculturalidad": "/areas/area-etica-interculturalidad.jpg",
  "Investigación": "/areas/area-investigacion.jpg",
};

// Portadas de la VIDEOTECA (fondo oscuro, tema normativa/bibliografía MINSA).
const AREA_COVERS_VIDEOTECA: Record<string, string> = {
  "Salud Pública": "/areas/videoteca-salud-publica.jpg",
  "Gestión de Servicios de Salud": "/areas/videoteca-gestion-servicios.jpg",
  "Cuidado Integral de la Salud": "/areas/videoteca-cuidado-integral.jpg",
  "Ética e Interculturalidad": "/areas/videoteca-etica-interculturalidad.jpg",
  "Investigación": "/areas/videoteca-investigacion.jpg",
};
import {
  CLASS_THEMATIC_AREAS,
  extractGoogleDriveFileId,
  extractYouTubeVideoId,
  findMatchingTeacherPhoto,
  getGoogleDriveFallbackThumbnailUrl,
  getGoogleDriveThumbnailUrl,
  getRestrictedYouTubeEmbedUrl,
  getVideoThumbnailUrl,
  getYouTubeThumbnailUrl,
  normalizeClassThematicArea,
} from "../lib/classCatalog";

const iconMap: Record<string, any> = {
  Activity,
  Layers,
  HeartPulse,
  ShieldCheck,
  FileSpreadsheet,
  Stethoscope,
  Video,
  BookOpen,
  Pill: Stethoscope,
};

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

const stateBadge: Record<string, { label: string; cls: string; dot: string }> = {
  "en-progreso": { label: "En progreso", cls: "bg-emerald-50 text-emerald-700 border-emerald-200", dot: "bg-emerald-500" },
  pendiente: { label: "Pendiente", cls: "bg-amber-50 text-amber-700 border-amber-200", dot: "bg-amber-500" },
  completado: { label: "Completado", cls: "bg-blue-50 text-blue-700 border-blue-200", dot: "bg-blue-500" },
};

interface LiveClassesViewProps {
  classes: ClassItem[];
  activeClass: ClassItem | null;
  transversalTopics: TransversalTopic[];
  areaCards?: AreaCard[];
  thematicAreas?: CatalogThematicArea[];
  initialThematicArea?: string | null;
  onSelectClass: (c: ClassItem) => void;
  onSelectDay?: (dayIndex: number) => void;
  onOpenDoc: (docId: string) => void;
  onAddClass?: (newClass: ClassItem) => void;
  onUpdateClass?: (updated: ClassItem) => void;
  onExitClass?: () => void;
  onMarkDayComplete?: (classItem: ClassItem, dayIndex: number) => void;
  onClassExamResult?: (result: ClassExamResult) => void;
  studentClassProgress?: Record<string, { dayId: string; positionSeconds: number; isCompleted: boolean; updatedAt: string }>;
  classNotes?: Record<string, string>;
  onSaveClassNotes?: (classKey: string, note: string) => void;
  /** Textos de la sección (Videoteca o Mis clases). */
  sectionTitle?: string;
  sectionEyebrow?: string;
  sectionSubtitle?: string;
  /** Mis clases: ordenar de la más reciente a la más antigua y destacar fecha y docente. */
  sortByDateDesc?: boolean;
  /** Portadas de las áreas: "clases" (claras) o "videoteca" (oscuras, normativa). */
  coverVariant?: "clases" | "videoteca";
  /** Mis clases: área temática que se desarrolla esta semana (se resalta con neón). */
  weekArea?: string | null;
  /** Solo el administrador puede marcar/desmarcar el área de la semana. */
  canSetWeekArea?: boolean;
  onSetWeekArea?: (area: string | null) => void;
}

export function getVideoEmbedUrl(url?: string): { type: "iframe" | "video"; embedUrl: string } {
  if (!url) {
    return { type: "iframe", embedUrl: "" };
  }

  // YouTube: dominio sin cookies y parámetros que reducen navegación externa,
  // pantalla completa, atajos y recomendaciones ajenas a la clase.
  const restrictedYouTubeUrl = getRestrictedYouTubeEmbedUrl(url);
  if (restrictedYouTubeUrl) return { type: "iframe", embedUrl: restrictedYouTubeUrl };

  // Google Drive
  const gdriveId = extractGoogleDriveFileId(url);
  if (gdriveId) {
    return { type: "iframe", embedUrl: `https://drive.google.com/file/d/${gdriveId}/preview` };
  }

  // Vimeo
  const vimeoMatch = url.match(/vimeo\.com\/([0-9]+)/);
  if (vimeoMatch && vimeoMatch[1]) {
    return { type: "iframe", embedUrl: `https://player.vimeo.com/video/${vimeoMatch[1]}` };
  }

  // Direct video file
  if (url.match(/\.(mp4|webm|ogg)($|\?)/i)) {
    return { type: "video", embedUrl: url };
  }

  return { type: "iframe", embedUrl: url };
}

// Reproductor seguro (patrón "black box"): el iframe/video se crea manualmente
// dentro de un contenedor que React NO gestiona, eliminando el error
// "removeChild is not a child of this node" que ocurría con los iframes.
export const SafeMediaPlayer: React.FC<{
  src: string;
  title: string;
  poster?: string;
  showPreview?: boolean;
  className?: string;
  onDurationDetected?: (minutes: number) => void;
  /** Drive: usar directamente el reproductor de Google (más confiable para clases largas). */
  driveEmbedFirst?: boolean;
}> = ({ src, title, poster, showPreview = false, className = "w-full h-full", onDurationDetected, driveEmbedFirst = false }) => {
  const wrapperRef = React.useRef<HTMLDivElement>(null);
  const containerRef = React.useRef<HTMLDivElement>(null);
  const [started, setStarted] = useState(!showPreview);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [isLandscapeRotated, setIsLandscapeRotated] = useState(false);
  const [gdriveDirectFailed, setGdriveDirectFailed] = useState(driveEmbedFirst);

  React.useEffect(() => {
    setStarted(!showPreview);
    setIsFullscreen(false);
    setIsLandscapeRotated(false);
    setGdriveDirectFailed(driveEmbedFirst);
  }, [src, showPreview, driveEmbedFirst]);

  React.useEffect(() => {
    const handleFsChange = () => {
      const doc: any = document;
      const fsEl = doc.fullscreenElement || doc.webkitFullscreenElement;
      if (!fsEl) {
        setIsFullscreen(false);
        setIsLandscapeRotated(false);
      }
    };
    document.addEventListener("fullscreenchange", handleFsChange);
    document.addEventListener("webkitfullscreenchange", handleFsChange);
    return () => {
      document.removeEventListener("fullscreenchange", handleFsChange);
      document.removeEventListener("webkitfullscreenchange", handleFsChange);
    };
  }, []);

  React.useEffect(() => {
    if (!isFullscreen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setIsFullscreen(false);
        setIsLandscapeRotated(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isFullscreen]);

  const toggleFullscreen = async (e: React.MouseEvent) => {
    e.stopPropagation();
    const doc: any = document;
    const el: any = wrapperRef.current;

    if (!isFullscreen) {
      setIsFullscreen(true);
      try {
        if (el?.requestFullscreen) {
          await el.requestFullscreen();
        } else if (el?.webkitRequestFullscreen) {
          el.webkitRequestFullscreen();
        }
        if ((screen as any)?.orientation?.lock) {
          await (screen as any).orientation.lock("landscape").catch(() => {});
        }
      } catch {
        // En iOS Safari y navegadores móviles sin Fullscreen API en div, el modo fixed inset-0 z-[9999] cubre toda la pantalla.
      }
    } else {
      setIsFullscreen(false);
      setIsLandscapeRotated(false);
      try {
        if (doc.fullscreenElement && doc.exitFullscreen) {
          await doc.exitFullscreen();
        } else if (doc.webkitFullscreenElement && doc.webkitExitFullscreen) {
          doc.webkitExitFullscreen();
        }
        if ((screen as any)?.orientation?.unlock) {
          (screen as any).orientation.unlock();
        }
      } catch {
        /* ignore */
      }
    }
  };

  const gdriveId = extractGoogleDriveFileId(src);
  const isYouTube = Boolean(extractYouTubeVideoId(src));
  const isGoogleDrive = Boolean(gdriveId);

  React.useEffect(() => {
    if (!started || !src) return;
    const container = containerRef.current;
    if (!container) return;

    const { type, embedUrl } = getVideoEmbedUrl(src);
    const useNativeVideo = type === "video" || (Boolean(gdriveId) && !gdriveDirectFailed);
    const resolvedVideoUrl =
      Boolean(gdriveId) && !gdriveDirectFailed
        ? `/api/stream/gdrive/${encodeURIComponent(gdriveId!)}`
        : embedUrl;

    let node: HTMLElement;
    if (useNativeVideo) {
      const video = document.createElement("video");
      video.src = resolvedVideoUrl;
      video.controls = true;
      video.autoplay = true;
      video.playsInline = true;
      video.setAttribute("playsinline", "true");
      video.setAttribute("webkit-playsinline", "true");
      video.setAttribute("controlsList", "nodownload");
      video.setAttribute("disablePictureInPicture", "true");
      video.oncontextmenu = (e) => e.preventDefault();
      if (poster) {
        video.poster = poster;
      } else {
        const autoPoster = getVideoThumbnailUrl(src, poster);
        if (autoPoster) video.poster = autoPoster;
      }
      video.onloadedmetadata = () => {
        if (video.duration && Number.isFinite(video.duration) && video.duration > 0) {
          onDurationDetected?.(Math.max(1, Math.round(video.duration / 60)));
        }
      };
      if (gdriveId && !gdriveDirectFailed) {
        video.onerror = () => {
          setGdriveDirectFailed(true);
        };
        // Si el video directo no empieza a cargar en 8 s, pasamos al reproductor de Google Drive.
        const fallbackTimer = window.setTimeout(() => {
          if (video.readyState < 2) setGdriveDirectFailed(true);
        }, 8000);
        video.addEventListener("loadeddata", () => window.clearTimeout(fallbackTimer), { once: true });
        video.addEventListener("emptied", () => window.clearTimeout(fallbackTimer), { once: true });
      }
      video.className = "absolute inset-0 w-full h-full object-contain bg-black";
      node = video;
    } else {
      const iframe = document.createElement("iframe");
      iframe.src = embedUrl;
      iframe.title = title;
      iframe.className = "absolute inset-0 w-full h-full border-0";
      iframe.style.position = "absolute";
      iframe.style.top = "0";
      iframe.style.left = "0";
      iframe.style.right = "0";
      iframe.style.bottom = "0";
      iframe.style.width = "100%";
      iframe.style.height = "100%";
      iframe.style.maxWidth = "100%";
      iframe.style.maxHeight = "100%";
      iframe.style.border = "0";
      iframe.style.background = "#000";
      iframe.allowFullscreen = true;
      iframe.setAttribute("allowfullscreen", "true");
      iframe.setAttribute("webkitallowfullscreen", "true");
      iframe.setAttribute("mozallowfullscreen", "true");
      iframe.setAttribute("playsinline", "true");
      // SEGURIDAD ESTRICTA: sandbox SIN allow-popups y SIN allow-top-navigation
      // Bloquea al 100% cualquier intento de abrir YouTube o Google Drive fuera de la app.
      iframe.setAttribute("sandbox", "allow-scripts allow-same-origin allow-presentation");
      iframe.setAttribute(
        "allow",
        "autoplay; fullscreen; encrypted-media; picture-in-picture"
      );
      iframe.setAttribute("referrerpolicy", "strict-origin-when-cross-origin");
      node = iframe;
    }

    container.appendChild(node);

    // VISTA "TIPO PC" PARA GOOGLE DRIVE EN CELULAR:
    // El reproductor de Drive dibuja controles gigantes y recorta el video (efecto "zoom")
    // cuando el iframe es angosto. Renderizamos el iframe a un ancho virtual de escritorio
    // (960px) y lo escalamos proporcionalmente al tamaño real del contenedor, así en el
    // celular se ve exactamente igual que en la computadora, completo y bonito.
    let resizeObserver: ResizeObserver | null = null;
    if (!useNativeVideo && gdriveId) {
      const iframeEl = node as HTMLIFrameElement;
      const DESKTOP_WIDTH = 960;
      const applyDesktopScale = () => {
        const w = container.clientWidth;
        const h = container.clientHeight;
        if (!w || !h) return;
        if (w >= DESKTOP_WIDTH) {
          iframeEl.style.width = "100%";
          iframeEl.style.height = "100%";
          iframeEl.style.maxWidth = "100%";
          iframeEl.style.maxHeight = "100%";
          iframeEl.style.transform = "none";
          return;
        }
        const scale = w / DESKTOP_WIDTH;
        iframeEl.style.right = "auto";
        iframeEl.style.bottom = "auto";
        iframeEl.style.maxWidth = "none";
        iframeEl.style.maxHeight = "none";
        iframeEl.style.width = `${DESKTOP_WIDTH}px`;
        iframeEl.style.height = `${Math.ceil(h / scale)}px`;
        iframeEl.style.transformOrigin = "0 0";
        iframeEl.style.transform = `scale(${scale})`;
      };
      applyDesktopScale();
      if (typeof ResizeObserver !== "undefined") {
        resizeObserver = new ResizeObserver(() => applyDesktopScale());
        resizeObserver.observe(container);
      }
    }

    return () => {
      resizeObserver?.disconnect();
      try {
        if ((node as HTMLVideoElement).pause) (node as HTMLVideoElement).pause();
      } catch { /* ignore */ }
      try {
        if ((node as HTMLIFrameElement).src) (node as HTMLIFrameElement).src = "about:blank";
      } catch { /* ignore */ }
      if (node.parentNode) node.parentNode.removeChild(node);
    };
  }, [started, src, title, poster, gdriveId, gdriveDirectFailed]);

  if (!src) {
    return (
      <div className={`relative w-full h-full ${className}`}>
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 text-center px-6 bg-slate-950">
          <Play className="w-9 h-9 text-slate-600" />
          <p className="text-sm font-bold text-slate-300">El video aún no está disponible.</p>
        </div>
      </div>
    );
  }

  const previewThumb = getVideoThumbnailUrl(src, poster);

  return (
    <div
      ref={wrapperRef}
      onContextMenu={(e) => e.preventDefault()}
      className={
        isFullscreen
          ? "fixed inset-0 z-[9999] w-screen h-[100dvh] bg-black overflow-hidden flex items-center justify-center select-none"
          : `absolute inset-0 w-full h-full overflow-hidden bg-black ${className}`
      }
    >
      {!started ? (
        <button
          onClick={() => setStarted(true)}
          className="absolute inset-0 z-10 w-full h-full cursor-pointer group bg-slate-950 overflow-hidden"
          aria-label="Reproducir video"
        >
          {previewThumb ? (
            <img
              src={previewThumb}
              alt={title}
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover"
              onError={(e) => {
                e.currentTarget.style.display = "none";
              }}
            />
          ) : (
            <div className="w-full h-full flex items-center justify-center bg-slate-950" />
          )}
          <div className="absolute inset-0 bg-slate-950/30 flex items-center justify-center group-hover:bg-slate-950/20 transition-colors">
            <div className="w-16 h-16 rounded-full bg-black/75 text-white flex items-center justify-center shadow-xl group-hover:scale-110 transition-transform">
              <Play className="w-7 h-7 fill-white translate-x-0.5" />
            </div>
            <span className="absolute bottom-4 right-4 px-3 py-1 rounded-full bg-black/60 text-white text-[11px] font-bold backdrop-blur-sm">
              Reproducir
            </span>
          </div>
        </button>
      ) : (
        <div
          className={
            isFullscreen && isLandscapeRotated
              ? "relative w-[100dvh] h-[100dvw] rotate-90 overflow-hidden bg-black shrink-0"
              : "relative w-full h-full overflow-hidden bg-black"
          }
        >
          <div ref={containerRef} className="absolute inset-0 w-full h-full overflow-hidden bg-black" />

          {/* Escudos de seguridad en YouTube para bloquear clics en el título, ícono de enlace 🔗 y logo de YouTube */}
          {isYouTube && (
            <>
              {/* Barra superior: avatar del canal + título del video */}
              <div
                className="absolute top-0 left-0 right-24 h-16 z-20"
                onClick={(e) => e.stopPropagation()}
              />
              {/* Esquina inferior izquierda: botón de enlace externo 🔗 en móvil */}
              <div
                className="absolute bottom-0 left-0 w-24 h-14 z-20 sm:hidden"
                onClick={(e) => e.stopPropagation()}
              />
              {/* Esquina inferior derecha: logo/marca de agua de YouTube */}
              <div
                className="absolute bottom-0 right-0 w-36 h-12 z-20"
                onClick={(e) => e.stopPropagation()}
              />
            </>
          )}

          {/* Esquina superior derecha: bloquea cualquier botón externo [↗] y ofrece Pantalla Completa + Giro Horizontal dentro de la app */}
          {(isGoogleDrive || isYouTube || isFullscreen) && (
            <div
              className="absolute top-0 right-0 z-30 p-2 min-w-[68px] min-h-[58px] flex items-start justify-end gap-1.5"
              onClick={(e) => e.stopPropagation()}
            >
              {isFullscreen && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setIsLandscapeRotated((prev) => !prev);
                  }}
                  className="sm:hidden flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-900/90 hover:bg-slate-800 text-white text-xs font-extrabold border border-white/20 shadow-lg backdrop-blur-md active:scale-95 transition-all"
                  title="Girar pantalla horizontal/vertical"
                >
                  <RotateCw className="w-4 h-4 text-emerald-400" />
                  <span>{isLandscapeRotated ? "Vertical" : "Horizontal"}</span>
                </button>
              )}
              <button
                type="button"
                onClick={toggleFullscreen}
                className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-900/90 hover:bg-emerald-600 text-white text-xs font-extrabold border border-white/20 shadow-lg backdrop-blur-md active:scale-95 transition-all cursor-pointer"
                title={isFullscreen ? "Salir de pantalla completa" : "Ver en pantalla completa"}
              >
                {isFullscreen ? (
                  <>
                    <Minimize2 className="w-4 h-4 text-emerald-400" />
                    <span>Salir</span>
                  </>
                ) : (
                  <>
                    <Maximize2 className="w-4 h-4 text-emerald-400" />
                    <span className="hidden xs:inline sm:inline">Ampliar</span>
                  </>
                )}
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
};

export const LiveClassesView: React.FC<LiveClassesViewProps> = ({
  classes,
  activeClass,
  transversalTopics,
  areaCards = [],
  thematicAreas = [],
  initialThematicArea = null,
  onSelectClass,
  onSelectDay,
  onOpenDoc,
  onAddClass,
  onExitClass,
  onMarkDayComplete,
  onClassExamResult,
  studentClassProgress = {},
  classNotes = {},
  onSaveClassNotes,
  sectionTitle = "Videoteca",
  sectionEyebrow = "Videos educativos por área temática",
  sectionSubtitle = "Elige un área temática para ver sus videos.",
  sortByDateDesc = false,
  coverVariant = "clases",
  weekArea = null,
  canSetWeekArea = false,
  onSetWeekArea,
}) => {
  const [selectedThematicArea, setSelectedThematicArea] = useState<string | null>(normalizeClassThematicArea(initialThematicArea));
  const [selectedDayIndex, setSelectedDayIndex] = useState<number>(0);
  const [systemTeachers, setSystemTeachers] = useState<any[]>([]);

  React.useEffect(() => {
    api.listTeachers().then((result) => setSystemTeachers(result.teachers || [])).catch(() => setSystemTeachers([]));
  }, []);

  // Sync when the dashboard selects an area (navigates to classes)
  React.useEffect(() => {
    if (initialThematicArea) {
      setSelectedThematicArea(normalizeClassThematicArea(initialThematicArea));
    }
  }, [initialThematicArea]);

  const [currentSlideIndex, setCurrentSlideIndex] = useState<number>(0);
    const [activeTab, setActiveTab] = useState<"slides" | "exam" | "notes" | "docs">("slides");
  const [noteDraft, setNoteDraft] = useState<string>("");
  const [notesSavedFlash, setNotesSavedFlash] = useState<boolean>(false);
  const [selectedExamId, setSelectedExamId] = useState<string | null>(null);
  const [mainView, setMainView] = useState<"video" | "slides">("video");

  const savedNote = activeClass ? (classNotes[activeClass.id] ?? "") : "";
  React.useEffect(() => {
    setNoteDraft(activeClass ? (classNotes[activeClass.id] ?? "") : "");
    setNotesSavedFlash(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeClass?.id]);
  const handleSaveNote = () => {
    if (!activeClass || !onSaveClassNotes) return;
    onSaveClassNotes(activeClass.id, noteDraft);
    setNotesSavedFlash(true);
    window.setTimeout(() => setNotesSavedFlash(false), 2200);
  };

  const selectedTopic = selectedThematicArea
    ? transversalTopics.find((t) => normalizeClassThematicArea(t.thematicArea) === selectedThematicArea) || null
    : null;

  const getClassProgress = (item: ClassItem) => {
    const total = item.days?.length || 0;
    const done = item.days?.filter((d) => d.isCompleted).length || 0;
    return { total, done, pct: total ? Math.round((done / total) * 100) : 0 };
  };

  const getExamHistory = (examId: string): ClassExamResult[] => {
    try {
      const raw = localStorage.getItem(`aula_class_exam_attempts_${examId}`);
      if (raw) return JSON.parse(raw) as ClassExamResult[];
    } catch {
      /* ignore */
    }
    return [];
  };

  const persistExamHistory = (examId: string, results: ClassExamResult[]) => {
    try {
      localStorage.setItem(`aula_class_exam_attempts_${examId}`, JSON.stringify(results));
    } catch {
      /* ignore */
    }
  };

  const handleClassExamResult = (examId: string, result: ClassExamResult) => {
    const history = getExamHistory(examId);
    const next = [result, ...history].slice(0, 20);
    persistExamHistory(examId, next);
    if (onClassExamResult) onClassExamResult(result);
  };

  // If a class is actively selected for viewing
  if (activeClass) {
    const days = activeClass.days?.length ? activeClass.days : [];
    const safeDayIndex = days.length ? Math.min(selectedDayIndex, days.length - 1) : 0;
    const activeDay = days[safeDayIndex] || null;
    const slides = activeDay?.slides?.length ? activeDay.slides : (activeClass.slides || []);
    const attachedDocs = [
      ...(activeClass.baseLegal || []),
      ...(activeDay?.documents?.length ? activeDay.documents : []),
      ...(activeClass.documents || []),
    ].filter((d: any, i: number, arr: any[]) => d && d.title && arr.findIndex((x) => x.title === d.title && x.url === d.url) === i);
    const slidesPdf = activeClass.slidesPdfUrl
      ? { url: activeClass.slidesPdfUrl, name: activeClass.slidesPdfName || "Diapositivas de la clase" }
      : null;
    const classExams: any[] = (activeClass.classExams && activeClass.classExams.length
      ? activeClass.classExams
      : activeClass.classExam ? [activeClass.classExam] : []);
    const classExam = classExams.find((e: any) => e.id === selectedExamId) || classExams[0] || null;
    const currentSlide = slides[currentSlideIndex] || slides[0];
    const hasVideo = Boolean(activeDay?.videoUrl || activeDay?.embedUrl || activeClass.videoUrl || activeClass.embedUrl);
    const currentVideoUrl = hasVideo
      ? (activeDay?.videoUrl || activeDay?.embedUrl || activeClass.videoUrl || activeClass.embedUrl) as string
      : "";

    return (
      <div className="space-y-6 max-w-7xl mx-auto pb-12">
        {/* Navigation Breadcrumb & Back */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-2 border-b border-slate-200">
          <div className="flex items-center gap-3">
            <button
              onClick={() => {
                if (onExitClass) onExitClass();
                else onSelectClass(classes[0]);
              }}
              className="p-2 rounded-xl border border-slate-200 hover:bg-slate-100 text-slate-700 transition-colors"
              title={`Volver a ${sectionTitle}`}
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800">
                  {activeClass.thematicArea}
                </span>
                {activeClass.status === "live" && (
                  <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-rose-500 text-white animate-pulse">
                    EN VIVO
                  </span>
                )}
                <span className="text-xs text-slate-400 font-medium">
                  {activeClass.date} • {activeClass.time}
                </span>
              </div>
              <h1 className="text-lg sm:text-xl font-extrabold text-slate-900 tracking-tight mt-0.5">
                {activeClass.title}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {onMarkDayComplete && activeDay && (
              <button
                onClick={() => onMarkDayComplete(activeClass, safeDayIndex)}
                className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-500 shadow-sm transition-all"
              >
                <CheckCircle className="w-4 h-4" />
                <span>Marcar día como completado</span>
              </button>
            )}
          </div>
        </div>

        {/* Day Selector (Día 1, Día 2...) */}
        {days.length > 0 && (
          <div className="flex items-center gap-2 overflow-x-auto pb-2 scrollbar-none">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400 shrink-0 pr-1">
              Días:
            </span>
            {days.map((day, i) => (
              <button
                key={day.id}
                onClick={() => {
                  setSelectedDayIndex(i);
                  setCurrentSlideIndex(0);
                  if (onSelectDay) onSelectDay(i);
                }}
                className={`px-3.5 py-2 rounded-xl text-xs font-bold shrink-0 transition-all cursor-pointer flex items-center gap-1.5 ${
                  safeDayIndex === i
                    ? "bg-emerald-600 text-white shadow-xs"
                    : "bg-white text-slate-600 border border-slate-200 hover:bg-slate-50"
                }`}
              >
                <span>Día {day.dayNumber}</span>
                {studentClassProgress[`${activeClass.id}::${day.id}`]?.isCompleted && (
                  <CheckCircle className="w-3.5 h-3.5 text-white" />
                )}
                {day.isCompleted && <CheckCircle className="w-3.5 h-3.5" />}
                {day.isLocked && !day.isCompleted && <span className="w-3.5 h-3.5">🔒</span>}
              </button>
            ))}
          </div>
        )}

        {/* Video Player & Synchronized Materials Split Screen */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-6">
          {/* Left: Video Player (8 Cols - más grande) */}
          <div className="lg:col-span-8 space-y-4 min-w-0 w-full">
            {slidesPdf && getSlidesEmbedUrl(slidesPdf.url) && (
              <div className="inline-flex rounded-xl border border-slate-200 bg-white p-1 shadow-xs">
                {([["video", "🎬 Video de la clase"], ["slides", "📑 Diapositivas"]] as const).map(([val, label]) => (
                  <button
                    key={val}
                    type="button"
                    onClick={() => setMainView(val)}
                    className={`px-3.5 py-1.5 rounded-lg text-xs font-extrabold transition ${mainView === val ? "bg-[#174063] text-white shadow-xs" : "text-slate-600 hover:bg-slate-50"}`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            )}
            <div className="relative w-full aspect-video min-h-[210px] sm:min-h-[320px] rounded-xl sm:rounded-2xl overflow-hidden bg-black shadow-lg border border-slate-800">
              {mainView === "slides" && slidesPdf && getSlidesEmbedUrl(slidesPdf.url) ? (
                <iframe
                  src={getSlidesEmbedUrl(slidesPdf.url)!}
                  title={`Diapositivas: ${slidesPdf.name}`}
                  className="absolute inset-0 w-full h-full bg-white"
                  allow="fullscreen"
                  sandbox="allow-scripts allow-same-origin allow-presentation"
                />
              ) : (
                <SafeMediaPlayer
                  src={currentVideoUrl}
                  title={activeClass.title}
                  showPreview={false}
                  driveEmbedFirst
                />
              )}
            </div>

            {/* Lecturer Card (bonita, con foto del docente) */}
            {(() => {
              const resolvedPhoto = findMatchingTeacherPhoto(activeClass.lecturer, systemTeachers, activeClass.lecturerPhoto);
              return (
                <div className="p-5 rounded-2xl bg-white border border-slate-200/80 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div className="flex items-center gap-4">
                    <div className="w-16 h-16 rounded-2xl overflow-hidden bg-slate-100 border border-slate-200 shrink-0">
                      {resolvedPhoto ? (
                        <img src={resolvedPhoto} alt={activeClass.lecturer} className="w-full h-full object-cover" />
                      ) : (
                        <div className="w-full h-full flex items-center justify-center">
                          <User className="w-7 h-7 text-slate-500" />
                        </div>
                      )}
                    </div>
                    <div>
                      <p className="text-[10px] font-bold uppercase tracking-wider text-emerald-600">Docente</p>
                      <h4 className="text-base font-extrabold text-slate-900">{activeClass.lecturer}</h4>
                      <p className="text-xs text-slate-500">{activeClass.role}</p>
                    </div>
                  </div>
                  <div className="text-left sm:text-right text-xs shrink-0">
                    <span className="font-semibold text-emerald-700">Duración Oficial</span>
                    <p className="text-slate-500 text-sm font-bold">
                      {activeClass.durationMinutes > 0 ? `${activeClass.durationMinutes} minutos` : "Video-clase completa"}
                    </p>
                  </div>
                </div>
              );
            })()}
          </div>

          {/* Right: Synchronized Slides & Technical Norms (4 Cols) */}
          <div className="lg:col-span-4 space-y-4">
            <div className="rounded-2xl bg-white border border-slate-200/80 shadow-xs overflow-hidden flex flex-col h-[520px]">
              {/* Tab Selector */}
              <div className="flex flex-wrap items-center border-b border-slate-200 bg-slate-50/80 p-1.5 gap-1">
                <button
                  onClick={() => setActiveTab("slides")}
                  className={`flex-1 py-2 text-xs font-bold rounded-xl transition-all ${
                    activeTab === "slides"
                      ? "bg-white text-slate-900 shadow-xs border border-slate-200/60"
                      : "text-slate-500 hover:text-slate-900"
                  }`}
                >
                  Diapositivas{slides.length ? ` (${slides.length})` : ""}
                </button>
                <button
                  onClick={() => setActiveTab("exam")}
                  className={`flex-1 py-2 text-xs font-bold rounded-xl transition-all ${
                    activeTab === "exam"
                      ? "bg-white text-slate-900 shadow-xs border border-slate-200/60"
                      : "text-slate-500 hover:text-slate-900"
                  }`}
                >
                  Examen
                </button>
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
                {attachedDocs.length > 0 && (
                  <button
                    onClick={() => setActiveTab("docs")}
                    className={`flex-1 py-2 text-xs font-bold rounded-xl transition-all ${
                      activeTab === "docs"
                        ? "bg-white text-slate-900 shadow-xs border border-slate-200/60"
                        : "text-slate-500 hover:text-slate-900"
                    }`}
                  >
                    📄 Documentos ({attachedDocs.length})
                  </button>
                )}
              </div>

              {/* Tab 1: Synchronized Slides */}
              {activeTab === "slides" && (
                <div className="flex-1 p-4 overflow-y-auto flex flex-col justify-between space-y-4">
                  {slidesPdf && (
                    <div className="space-y-3">
                      <SlidesPreview url={slidesPdf.url} name={slidesPdf.name} onShowLarge={() => setMainView("slides")} />
                    </div>
                  )}
                  {currentSlide ? (
                    <div className="space-y-3">
                      <div className="flex items-center justify-between text-xs text-slate-400">
                        <span className="font-bold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-md">
                          Diapositiva {currentSlideIndex + 1} de {slides.length}
                        </span>
                        <span className="font-medium text-slate-500">{currentSlide.normRef}</span>
                      </div>
                      <h3 className="text-sm font-extrabold text-slate-900 leading-snug">
                        {currentSlide.title}
                      </h3>
                      <p className="text-xs text-slate-600 leading-relaxed bg-slate-50 p-3 rounded-xl border border-slate-100">
                        {currentSlide.content}
                      </p>

                      <div className="p-3 rounded-xl bg-amber-50/70 border border-amber-200/60 space-y-1">
                        <span className="text-[10px] font-bold text-amber-900 uppercase tracking-wider">
                          Punto clave para CAYCES HUB
                        </span>
                        <p className="text-xs text-amber-950 font-medium">
                          {currentSlide.keyTakeaway}
                        </p>
                      </div>
                    </div>
                  ) : (
                    !slidesPdf && (
                      <p className="text-xs text-slate-400 text-center py-10">
                        Las diapositivas aún no están disponibles.
                      </p>
                    )
                  )}

                  {/* Slide Stepper Controls - solo si hay slides individuales */}
                  {slides.length > 0 && (
                    <div className="flex items-center justify-between pt-3 border-t border-slate-100">
                      <button
                        disabled={currentSlideIndex === 0}
                        onClick={() => setCurrentSlideIndex((prev) => Math.max(prev - 1, 0))}
                        className="flex items-center gap-1 px-3 py-1.5 rounded-xl border border-slate-200 text-xs font-bold text-slate-700 hover:bg-slate-50 disabled:opacity-40"
                      >
                        <ChevronLeft className="w-3.5 h-3.5" /> Anterior
                      </button>
                      <span className="text-xs font-semibold text-slate-500">
                        {currentSlideIndex + 1} / {slides.length}
                      </span>
                      <button
                        disabled={currentSlideIndex >= slides.length - 1}
                        onClick={() =>
                          setCurrentSlideIndex((prev) => Math.min(prev + 1, slides.length - 1))
                        }
                        className="flex items-center gap-1 px-3 py-1.5 rounded-xl border border-slate-200 text-xs font-bold text-slate-700 hover:bg-slate-50 disabled:opacity-40"
                      >
                        Siguiente <ChevronRight className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  )}
                </div>
              )}

              {/* Tab 2: Examen de la clase (se despliega a pantalla completa debajo) */}
              {activeTab === "exam" && (
                <div className="flex-1 p-4 overflow-y-auto">
                  {classExams.length > 0 ? (
                    <div className="space-y-2.5">
                      <p className="text-[11px] font-bold text-slate-500">
                        {classExams.length === 1 ? "Examen de esta clase:" : `Esta clase tiene ${classExams.length} exámenes para ti:`}
                      </p>
                      {classExams.map((ex: any) => {
                        const selected = classExam && ex.id === classExam.id;
                        const attempts = getExamHistory(ex.id).length;
                        return (
                          <button
                            key={ex.id}
                            type="button"
                            onClick={() => setSelectedExamId(ex.id)}
                            className={`w-full text-left p-3 rounded-xl border transition ${selected ? "bg-emerald-50 border-emerald-300 shadow-xs" : "bg-white border-slate-200 hover:border-emerald-300"}`}
                          >
                            <p className="text-xs font-extrabold text-emerald-900">📝 {ex.title}</p>
                            <p className="text-[11px] text-emerald-700 mt-1">
                              {ex.questions.length} preguntas • {ex.timeLimitMinutes} min
                              {ex.careerId ? " • de tu carrera" : " • transversal"}
                              {attempts > 0 ? ` • ${attempts} intento(s)` : ""}
                            </p>
                          </button>
                        );
                      })}
                      <p className="text-[11px] text-slate-500 leading-relaxed">
                        El examen elegido se muestra abajo, a pantalla completa.
                      </p>
                    </div>
                  ) : (
                    <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 text-center">
                      <p className="text-xs text-slate-500 font-medium">
                        Este examen todavía no está disponible.
                      </p>
                    </div>
                  )}
                </div>
              )}

              {/* Tab 3: Apuntes propios del alumno (persistidos en su perfil) */}
              {activeTab === "notes" && (
                <div className="flex-1 p-4 overflow-y-auto flex flex-col justify-between space-y-3">
                  <div className="space-y-2">
                    <p className="text-xs font-semibold text-slate-700">
                      ✍️ Tus apuntes de esta clase
                      <span className="ml-1.5 text-[10px] font-normal text-slate-400">se guardan automáticamente en tu cuenta</span>
                    </p>
                    <RichNotesEditor
                      value={noteDraft}
                      onChange={setNoteDraft}
                      fileTitle={`Apuntes - ${activeClass.title}`}
                      placeholder="Escribe aquí tus apuntes: definiciones clave, datos para el examen, dudas…"
                    />
                    {savedNote && !noteDraft && (
                      <p className="text-[10px] text-emerald-700 font-semibold">✓ Apuntes guardados ({savedNote.length} caracteres)</p>
                    )}
                  </div>

                  <div className="space-y-2 pt-2 border-t border-slate-100 flex items-center gap-2">
                    <button
                      onClick={handleSaveNote}
                      disabled={!activeClass}
                      className="flex-1 py-2 bg-slate-900 hover:bg-slate-800 text-white rounded-xl text-xs font-bold disabled:opacity-50"
                    >
                      Guardar apuntes
                    </button>
                    {noteDraft && (
                      <button
                        onClick={() => setNoteDraft("")}
                        className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-bold text-slate-600 hover:bg-slate-50"
                      >
                        Descartar cambios
                      </button>
                    )}
                    {notesSavedFlash && (
                      <span className="text-[11px] font-extrabold text-emerald-700">✓ Guardado</span>
                    )}
                  </div>
                </div>
              )}

              {/* Tab 4: Documentos / base legal de la clase (solo si el admin subió documentos) */}
              {activeTab === "docs" && (
                <div className="flex-1 p-4 overflow-y-auto space-y-3">
                  <p className="text-xs text-slate-500">
                    Documentos y normas oficiales vinculados a esta clase:
                  </p>
                  {attachedDocs.map((doc: any, idx: number) => {
                    const url = String(doc.url || "");
                    const isReal = /^https?:\/\//i.test(url);
                    return (
                      <div
                        key={idx}
                        className="p-3 rounded-xl border border-slate-200 bg-white flex items-center justify-between gap-2"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <div className="w-8 h-8 rounded-lg bg-rose-50 text-rose-700 border border-rose-200 flex items-center justify-center font-bold text-xs shrink-0">
                            {doc.type || "DOC"}
                          </div>
                          <div className="min-w-0">
                            <p className="text-xs font-bold text-slate-900 truncate">{doc.title}</p>
                            {doc.code && <p className="text-[11px] text-slate-400">{doc.code}</p>}
                          </div>
                        </div>
                        <button
                          onClick={() => isReal && window.open(url, "_blank", "noopener")}
                          className={`p-2 rounded-lg shrink-0 ${isReal ? "bg-slate-100 hover:bg-slate-200 text-slate-700" : "bg-slate-50 text-slate-400"}`}
                          title={isReal ? "Abrir documento" : "Sin URL todavía"}
                          disabled={!isReal}
                        >
                          <Download className="w-4 h-4" />
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Examen de la clase — panel a pantalla completa */}
        {activeTab === "exam" && classExam && (
          <div className="pt-2">
            <ClassExamRunner
              key={classExam.id}
              exam={classExam}
              className={activeClass.title}
              existingHistory={getExamHistory(classExam.id)}
              onResult={(result) => handleClassExamResult(classExam.id, result)}
              onBack={() => setActiveTab("slides")}
            />
          </div>
        )}
      </div>
    );
  }

  // ----------------------------------------------------------------
  // CLASES — Catálogo del alumno (sin opciones de subir/adjuntar)
  // Flujo: CLASES → 5 BLOQUES GRANDES → Área → Videos/clases
  // ----------------------------------------------------------------
  const areaClasses = (selectedThematicArea
    ? classes.filter((c) => normalizeClassThematicArea(c.thematicArea) === selectedThematicArea)
    : []).slice().sort((a, b) => {
      if (!sortByDateDesc) return 0;
      // Sin fecha: se toma la fecha de publicación; si tampoco hay, va primero (la más reciente).
      const when = (c: any) => (parseDate(c.date) || parseDate(c.createdAt))?.getTime() ?? Number.MAX_SAFE_INTEGER;
      const da = when(a);
      const db = when(b);
      return db - da;
    });

  const activeBlocks = areaCards
    .filter((a) => a.status === "active")
    .sort((a, b) => a.order - b.order);

  // ================================================================
  // MODO 1: ÁREA SELECCIONADA → mostramos los videos/clases de ese tema
  // ================================================================
  if (selectedThematicArea) {
    return (
      <div className="space-y-6 max-w-7xl mx-auto pb-12">
        {/* Encabezado del área + Volver */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-2 border-b border-slate-200">
          <div className="flex items-center gap-3">
            <button
              onClick={() => setSelectedThematicArea(null)}
              className="p-2 rounded-xl border border-slate-200 hover:bg-slate-100 text-slate-700 transition-colors"
              title="Volver a las áreas"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800">
                  {selectedThematicArea}
                </span>
                {selectedTopic && (
                  <span className="text-xs text-slate-400 font-medium">
                    {selectedTopic.completedClasses}/{selectedTopic.totalClasses} clases completadas
                  </span>
                )}
              </div>
              <h1 className="text-xl sm:text-2xl font-extrabold text-slate-900 tracking-tight mt-0.5">
                {selectedTopic ? selectedTopic.name : selectedThematicArea}
              </h1>
              {selectedTopic && (
                <p className="text-xs sm:text-sm text-slate-500 mt-0.5">{selectedTopic.description}</p>
              )}
            </div>
          </div>
        </div>

        {/* Videos / Clases de esta área */}
        {areaClasses.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center">
            <p className="text-sm font-bold text-slate-600">Clases aún no disponibles</p>
            <p className="text-xs text-slate-400 mt-1">
              {`Las masterclasses de ${selectedThematicArea} estarán disponibles pronto.`}
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-6">
            {areaClasses.map((item, idx) => {
              const progress = getClassProgress(item);
              const isDone = progress.total > 0 && progress.done === progress.total;
              const isTrialLocked = Boolean((item as any).trialLocked);
              const videoSource = item.videoUrl || item.embedUrl || item.days?.find((day) => day.videoUrl || day.embedUrl)?.videoUrl || item.days?.find((day) => day.videoUrl || day.embedUrl)?.embedUrl;
              const youtubeThumbnail = getYouTubeThumbnailUrl(videoSource);
              const gdriveThumbnail = getGoogleDriveThumbnailUrl(videoSource);
              const gdriveFallbackThumbnail = getGoogleDriveFallbackThumbnailUrl(videoSource);
              const thumbnail = item.previewThumbnail?.trim() || youtubeThumbnail || gdriveThumbnail || "";
              const cardTeacherPhoto = findMatchingTeacherPhoto(item.lecturer, systemTeachers, item.lecturerPhoto);
              return (
                <div
                  key={item.id}
                  className={`group rounded-3xl bg-white border border-slate-200/80 overflow-hidden shadow-sm transition-all flex flex-col justify-between ${isTrialLocked ? "opacity-75 hover:shadow-lg" : "hover:shadow-xl hover:border-slate-300 hover:-translate-y-0.5"}`}
                >
                  {/* Thumbnail Header */}
                  <div className="relative aspect-video overflow-hidden bg-slate-950">
                    {thumbnail ? (
                      <img
                        src={thumbnail}
                        alt={`Miniatura de ${item.title}`}
                        loading="lazy"
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                        onError={(event) => {
                          const image = event.currentTarget;
                          if (youtubeThumbnail && !image.dataset.fallbackApplied) {
                            image.dataset.fallbackApplied = "true";
                            image.src = youtubeThumbnail.replace("/hqdefault.jpg", "/mqdefault.jpg");
                            return;
                          }
                          if (gdriveFallbackThumbnail && !image.dataset.gdriveFallbackApplied) {
                            image.dataset.gdriveFallbackApplied = "true";
                            image.src = gdriveFallbackThumbnail;
                            return;
                          }
                          image.style.display = "none";
                        }}
                      />
                    ) : (
                      <div className="w-full h-full bg-gradient-to-br from-slate-800 via-slate-900 to-emerald-950" />
                    )}
                    <div className="absolute inset-0 bg-gradient-to-t from-slate-950/90 via-slate-950/30 to-transparent"></div>

                    {/* Número de clase */}
                    <div className="absolute top-3 left-3 flex items-center gap-1.5">
                      <span className="px-2.5 py-1 rounded-full text-[11px] font-extrabold bg-slate-900/80 backdrop-blur-md text-white">
                        Clase {String(idx + 1).padStart(2, "0")}
                      </span>
                      {item.status === "live" && (
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-rose-500 text-white animate-pulse">
                          EN VIVO
                        </span>
                      )}
                    </div>

                    {/* Fecha de la clase */}
                    {(() => {
                      const dp = dateParts(item.date);
                      if (!dp) return null;
                      return (
                        <div className={`absolute ${isDone ? "top-10" : "top-3"} right-3 rounded-xl bg-white/95 text-center shadow-md overflow-hidden min-w-[52px]`}>
                          <div className="bg-[#0a8fa8] px-2 py-0.5 text-[9px] font-black tracking-wider text-white">{dp.month} {dp.year}</div>
                          <div className="px-2 pt-0.5 text-lg font-black leading-none text-[#174063]">{dp.day}</div>
                          <div className="pb-1 text-[9px] font-bold text-slate-500">{dp.weekday}</div>
                        </div>
                      );
                    })()}

                    {/* Progress / Completed Badge */}
                    {isDone && (
                      <div className="absolute top-3 right-3 flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-500 text-white text-[10px] font-extrabold">
                        <CheckCircle className="w-3 h-3" />
                        Completada
                      </div>
                    )}

                    {/* Play Overlay Button */}
                    <div
                      onClick={() => onSelectClass(item)}
                      className="absolute inset-0 flex items-center justify-center cursor-pointer"
                    >
                      <div className="w-14 h-14 rounded-full bg-emerald-500 text-slate-950 flex items-center justify-center group-hover:scale-110 transition-transform shadow-lg shadow-emerald-500/30">
                        {isTrialLocked ? <Lock className="w-6 h-6" /> : <Play className="w-6 h-6 fill-slate-950 translate-x-0.5" />}
                      </div>
                    </div>

                    <div className="absolute bottom-3 right-3 text-[11px] font-semibold text-slate-300 bg-black/60 px-2 py-0.5 rounded backdrop-blur-sm">
                      {item.durationMinutes > 0 ? `${item.durationMinutes} min` : "Video HD"}
                    </div>
                  </div>

                  {/* Content Body */}
                  <div className="p-5 flex-1 flex flex-col justify-between space-y-3">
                    <div className="space-y-2">
                      <div className="flex items-center gap-2 text-xs text-slate-400">
                        <Clock className="w-3.5 h-3.5" />
                        <span className="font-semibold text-slate-500">{(() => { const dp = dateParts(item.date); return dp ? `${dp.weekday} ${dp.day} ${dp.month.charAt(0)}${dp.month.slice(1).toLowerCase()} ${dp.year}` : (item.date || "Sin fecha"); })()}{item.time ? ` · ${item.time}` : ""}</span>
                      </div>
                      <h3
                        onClick={() => onSelectClass(item)}
                        className="text-sm font-bold text-slate-900 group-hover:text-emerald-700 transition-colors cursor-pointer line-clamp-2 leading-snug"
                      >
                        {item.title}
                      </h3>
                      <p className="text-xs text-slate-500 line-clamp-1 flex items-center gap-1.5">
                        <span className="w-5 h-5 rounded-full overflow-hidden bg-slate-100 shrink-0 inline-flex items-center justify-center">
                          {cardTeacherPhoto ? (
                            <img src={cardTeacherPhoto} alt={item.lecturer} className="w-full h-full object-cover" />
                          ) : (
                            <User className="w-3 h-3 text-slate-400" />
                          )}
                        </span>
                        <span className="truncate">{item.lecturer ? <><span className="text-slate-400">Docente:</span> <b className="text-slate-700">{item.lecturer}</b></> : "Docente por confirmar"}</span>
                      </p>
                    </div>

                    {/* Class Progress Bar */}
                    {progress.total > 0 && (
                      <div>
                        <div className="flex items-center justify-between text-[11px] font-bold text-slate-500 mb-1">
                          <span>
                            {progress.done}/{progress.total} días
                          </span>
                          <span className="text-emerald-700">{progress.pct}%</span>
                        </div>
                        <div className="h-1.5 rounded-full bg-slate-100 overflow-hidden">
                          <div
                            className="h-full rounded-full bg-gradient-to-r from-emerald-500 to-teal-400"
                            style={{ width: `${progress.pct}%` }}
                          />
                        </div>
                      </div>
                    )}

                    {/* Actions Footer */}
                    <div className="pt-2 border-t border-slate-100 flex items-center justify-between gap-2">
                      <button
                        onClick={() => onSelectClass(item)}
                        className="flex-1 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold flex items-center justify-center gap-1.5 transition-colors"
                      >
                        {isTrialLocked ? <Lock className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5 fill-white" />}
                        <span>{isTrialLocked ? "Activar para ver" : progress.done > 0 && !isDone ? "Continuar" : "Reproducir"}</span>
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    );
  }

  // ================================================================
  // MODO 2: SIN ÁREA SELECCIONADA → 5 BLOQUES GRANDES (como Panel Principal)
  // ================================================================
  const totalDone = transversalTopics.reduce((a, t) => a + t.completedClasses, 0);
  const totalAll = transversalTopics.reduce((a, t) => a + t.totalClasses, 0);
  const overallPct = totalAll ? Math.round((totalDone / totalAll) * 100) : 0;

  const sourceBlocks = activeBlocks.length > 0 ? activeBlocks : thematicAreas || [];
  const blocks = CLASS_THEMATIC_AREAS.map((areaName) => {
    const source = sourceBlocks.find((area: any) => normalizeClassThematicArea(area.thematicArea || area.name) === areaName);
    const topic = transversalTopics.find((item) => normalizeClassThematicArea(item.thematicArea) === areaName);
    return source
      ? { ...source, name: areaName, thematicArea: areaName }
      : {
          id: `class-area-${areaName}`,
          name: areaName,
          thematicArea: areaName,
          description: topic?.description || `Clases de ${areaName}`,
          icon: "Layers",
          order: CLASS_THEMATIC_AREAS.indexOf(areaName) + 1,
          code: String(CLASS_THEMATIC_AREAS.indexOf(areaName) + 1).padStart(2, "0"),
          color: "emerald",
          progress: 0,
          totalContents: topic?.totalClasses || 0,
          completedContents: topic?.completedClasses || 0,
          pendingContents: Math.max(0, (topic?.totalClasses || 0) - (topic?.completedClasses || 0)),
          state: "pendiente",
        };
  });

  return (
    <div className="space-y-6 max-w-7xl mx-auto pb-12">
      {/* Header: CLASES + progreso general */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 text-xs font-bold text-emerald-700 uppercase tracking-wider">
            <GraduationCap className="w-4 h-4" />
            {sectionEyebrow}
          </div>
          <h1 className="hub-display text-3xl sm:text-4xl text-[#174063] mt-1">
            {sectionTitle}
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 mt-1">
            {sectionSubtitle}
          </p>
        </div>

        {/* Overall Progress Summary */}
        <div className="flex items-center gap-3 rounded-2xl bg-white border border-slate-200/80 shadow-xs px-4 py-3">
          <div className="p-2.5 rounded-xl bg-amber-50 text-amber-700 border border-amber-200">
            <Trophy className="w-5 h-5" />
          </div>
          <div>
            <p className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">
              Avance general
            </p>
            <p className="text-sm font-extrabold text-slate-900">
              {totalDone} de {totalAll} clases
              <span className="text-emerald-600 font-extrabold ml-2">{overallPct}%</span>
            </p>
            <div className="mt-1.5 w-40 h-1.5 rounded-full bg-slate-100 overflow-hidden">
              <div
                className="h-full rounded-full bg-gradient-to-r from-emerald-500 to-teal-400"
                style={{ width: `${overallPct}%` }}
              />
            </div>
          </div>
        </div>
      </div>

      {/* 5 BLOQUES GRANDES DE ÁREAS (misma lógica visual que el Panel Principal) */}
      <div className="space-y-4">
        <div className="flex items-end justify-between">
          <div>
            <h2 className="text-xl font-extrabold text-slate-900 tracking-tight">Áreas Temáticas</h2>
            <p className="text-sm text-slate-500 mt-0.5">Selecciona un área para ingresar a sus clases.</p>
          </div>
        </div>

        {classes.length === 0 && (
          <div className="rounded-2xl bg-white border border-dashed border-slate-300 p-10 text-center space-y-2">
            <GraduationCap className="w-10 h-10 text-slate-300 mx-auto" />
            <h3 className="text-base font-extrabold text-slate-800">Aún no tienes clases disponibles.</h3>
            <p className="text-sm text-slate-500 max-w-md mx-auto">
              Cuando tu grupo tenga clases habilitadas aparecerán automáticamente aquí.
            </p>
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
          {blocks.map((area: any) => {
            const Icon = getIcon(area.icon || area.iconName);
            const badge = stateBadge[area.state || "en-progreso"] || stateBadge["en-progreso"];
            const areaName = normalizeClassThematicArea(area.thematicArea || area.name);
            const isWeek = !!weekArea && normalizeClassThematicArea(weekArea) === areaName;
            const areaKey = area.id || (area.iconName || "").toLowerCase().replace(/ /g, "-");
            const cover = (coverVariant === "videoteca" ? AREA_COVERS_VIDEOTECA : AREA_COVERS)[area.name as string];
            const imageUrl = cover || area.imageUrl || area.image_url;
            const gifUrl = cover ? undefined : area.gifUrl || area.gif_url;
            return (
              <div
                key={areaKey}
                onClick={() =>
                  setSelectedThematicArea(normalizeClassThematicArea(area.thematicArea || area.name))
                }
                className={`group rounded-3xl bg-white border shadow-sm hover:shadow-2xl overflow-hidden transition-all duration-300 hover:-translate-y-1 cursor-pointer flex flex-col ${isWeek ? "neon-week border-transparent" : "border-slate-200/90"}`}
              >
                {/* Imagen / GIF */}
                <div className="relative aspect-[16/9] overflow-hidden bg-slate-900">
                  {gifUrl ? (
                    <img src={gifUrl} alt={area.name} className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500" />
                  ) : imageUrl ? (
                    <img src={imageUrl} alt={area.name} className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500" />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center bg-gradient-to-br from-emerald-600 to-teal-500">
                      <Icon className="w-14 h-14 text-white/80" />
                    </div>
                  )}
                  {cover ? (
                    <div className="absolute inset-0 bg-gradient-to-t from-[#174063]/25 via-transparent to-transparent"></div>
                  ) : (
                    <>
                      <div className="absolute inset-0 bg-gradient-to-t from-slate-950/90 via-slate-950/20 to-transparent"></div>
                      {/* Número del área */}
                      <div className="absolute top-3 left-3 text-3xl font-black text-white/90 drop-shadow-lg">
                        {area.code || String((area.order || 0)).padStart(2, "0")}
                      </div>
                    </>
                  )}
                  {/* Estado: el área de la semana se marca "Esta semana"; el admin la cambia con un clic */}
                  {(() => {
                    const chip = isWeek
                      ? "bg-cyan-400 text-[#0b2540] border-cyan-200 shadow-[0_0_14px_rgba(34,211,238,.9)]"
                      : badge.cls;
                    const content = (
                      <>
                        <span className={`w-1.5 h-1.5 rounded-full ${isWeek ? "bg-[#0b2540] animate-ping" : badge.dot}`}></span>
                        {isWeek ? "Esta semana" : badge.label}
                      </>
                    );
                    return canSetWeekArea && onSetWeekArea ? (
                      <button
                        type="button"
                        title={isWeek ? "Quitar como área de esta semana" : "Marcar como área de esta semana"}
                        onClick={(e) => {
                          e.stopPropagation();
                          onSetWeekArea(isWeek ? null : areaName);
                        }}
                        className={`absolute top-3 right-3 z-10 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[10px] font-bold border backdrop-blur-sm cursor-pointer hover:scale-105 transition ${chip}`}
                      >
                        {content}
                      </button>
                    ) : (
                      <div className={`absolute top-3 right-3 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[10px] font-bold border backdrop-blur-sm ${chip}`}>
                        {content}
                      </div>
                    );
                  })()}
                  {/* Hover overlay play */}
                  <div className="absolute inset-0 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity duration-300">
                    <div className="w-14 h-14 rounded-full bg-white/90 text-slate-900 flex items-center justify-center shadow-xl">
                      <ArrowRight className="w-6 h-6" />
                    </div>
                  </div>
                  <div className="absolute bottom-3 right-3 text-[11px] font-semibold text-slate-300 bg-black/50 px-2 py-0.5 rounded-lg backdrop-blur-sm">
                    {area.lastActivity || (area.progress ? `${area.progress}% de avance` : "Sin actividad reciente")}
                  </div>
                </div>

                {/* Contenido */}
                <div className="p-5 space-y-4 flex flex-col flex-1">
                  <div className="flex items-start gap-3">
                    <div className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0 bg-slate-900 text-white">
                      <Icon className="w-5 h-5" />
                    </div>
                    <div>
                      <h3 className="text-lg font-extrabold text-slate-900 leading-tight">{area.name}</h3>
                      <p className="text-xs text-slate-500 mt-0.5 leading-relaxed line-clamp-2">
                        {area.description}
                      </p>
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
                      <Video className="w-3.5 h-3.5" />{" "}
                      {area.completedContents || selectedTopic?.completedClasses || 0}/
                      {area.totalContents || selectedTopic?.totalClasses || 0} contenidos
                    </span>
                    <span className="flex items-center gap-1 text-amber-600">
                      <Clock className="w-3.5 h-3.5" /> {area.pendingContents || 0} pendientes
                    </span>
                  </div>

                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      setSelectedThematicArea(normalizeClassThematicArea(area.thematicArea || area.name));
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

        {/* Mis Docentes */}
        {(() => {
          const teachers = systemTeachers;
          if (!teachers.length) return null;
          return (
            <div className="mt-10">
              <div className="flex items-center gap-2 mb-4">
                <div className="w-8 h-8 rounded-xl bg-emerald-100 text-emerald-700 flex items-center justify-center">
                  <Users className="w-4 h-4" />
                </div>
                <div>
                  <h2 className="text-base font-extrabold text-slate-900">Mis Docentes</h2>
                  <p className="text-xs text-slate-500">{teachers.length} profesionales que te enseñan</p>
                </div>
              </div>
              <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-4">
                {teachers.map((teacher) => (
                  <div
                    key={teacher.id}
                    className="rounded-2xl bg-white border border-slate-200/80 shadow-sm hover:shadow-xl transition-all hover:-translate-y-0.5 p-4 flex flex-col items-center text-center gap-2"
                  >
                    <div className="w-16 h-16 rounded-full overflow-hidden bg-slate-100 border-2 border-emerald-100">
                      {teacher.avatarUrl ? (
                        <img src={teacher.avatarUrl} alt={teacher.name} className="w-full h-full object-cover" />
                      ) : (
                        <div className="w-full h-full flex items-center justify-center">
                          <User className="w-7 h-7 text-slate-500" />
                        </div>
                      )}
                    </div>
                    <div>
                      <h4 className="text-xs font-extrabold text-slate-900 leading-tight">{teacher.name}</h4>
                      <p className="text-[10px] text-slate-500 line-clamp-2 mt-0.5">{teacher.specialty}</p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          );
        })()}
      </div>
    </div>
  );
};
