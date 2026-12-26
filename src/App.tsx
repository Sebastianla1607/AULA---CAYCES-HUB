import React, { lazy, Suspense, useCallback, useEffect, useMemo, useState } from "react";
import { Sidebar } from "./components/Sidebar";
import { Header } from "./components/Header";
import { AuthView } from "./components/AuthView";
import { TrialActivationModal } from "./components/TrialActivationModal";
import { DemoCountdown, DemoExpiredPanel, MisClasesLocked } from "./components/DemoAccess";
import { BrandCursorFx } from "./components/BrandCursorFx";
import { RelatedToast, rutasDesactivadas } from "./components/RelatedToast";
import { buildIndex, suggest, RUTAS_MINSA, type RelatedItem, type Suggestion } from "./lib/related";
import { ShieldAlert, Radio, Video, X } from "lucide-react";
import { api, AuthUser } from "./lib/api";
import { liveApi, type LiveSession } from "./lib/liveApi";

import {
  ThematicSegment,
  Exam,
  ClassItem,
  MaterialDocument,
  PerformanceMetrics,
  TransversalTopic,
  FlashcardDeck,
  ClinicalCase,
  ClinicalArea,
  ClinicalBatch,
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
  StudentProgressData,
  StudentNotification,
  ClassExamResult,
  CatalogThematicArea,
  GroupItem,
  SimulacroInfo,
  ThematicArea,
  FlashcardTopic,
} from "./types";

// Cada módulo pesado se descarga únicamente cuando el alumno lo abre. Esto
// acelera el ingreso inicial y evita descargar administración, exámenes y
// reproductores que aún no se están usando.
const PanelPrincipal = lazy(async () => ({ default: (await import("./components/PanelPrincipal")).PanelPrincipal }));
const LiveClassesView = lazy(async () => ({ default: (await import("./components/LiveClassesView")).LiveClassesView }));
const InteractiveExamPlayer = lazy(async () => ({ default: (await import("./components/InteractiveExamPlayer")).InteractiveExamPlayer }));
const AreasTematicasView = lazy(async () => ({ default: (await import("./components/AreasTematicasView")).AreasTematicasView }));
const NormatecaView = lazy(async () => ({ default: (await import("./components/NormatecaView")).NormatecaView }));
const BibliotecaView = lazy(async () => ({ default: (await import("./components/BibliotecaView")).BibliotecaView }));
const BanqueoView = lazy(async () => ({ default: (await import("./components/BanqueoView")).BanqueoView }));
const ProfileView = lazy(async () => ({ default: (await import("./components/ProfileView")).ProfileView }));
const CalendarioView = lazy(async () => ({ default: (await import("./components/CalendarioView")).CalendarioView }));
const SimulacroView = lazy(async () => ({ default: (await import("./components/SimulacroView")).SimulacroView }));
const ClasesEnVivoView = lazy(async () => ({ default: (await import("./components/ClasesEnVivoView")).ClasesEnVivoView }));
const AdminPanelView = lazy(async () => ({ default: (await import("./components/AdminPanelView")).AdminPanelView }));

const ZERO_METRICS: PerformanceMetrics = {
  overallAverage: 0,
  totalSimulations: 0,
  hoursStudied: 0,
  streakDays: 0,
  targetExamDate: "",
  transversalMastery: 0,
  specificMastery: 0,
  areaProgress: [],
};

/** Calcula la racha de días consecutivos de actividad del alumno */
function calcStreak(progress: StudentProgressData | null): number {
  if (!progress) return 0;

  // Usar activityDates (persistido en backend) como fuente primaria
  const dateSet = new Set<string>(progress.activityDates || []);

  // Fallback: escanear classProgress y examResults para retrocompatibilidad
  if (dateSet.size === 0) {
    Object.values(progress.classProgress || {}).forEach((cp) => {
      if (cp.isCompleted && cp.updatedAt) dateSet.add(cp.updatedAt.slice(0, 10));
    });
    (progress.examResults || []).forEach((er) => {
      if (er.completedAt) dateSet.add(er.completedAt.slice(0, 10));
    });
  }

  if (dateSet.size === 0) return 0;
  const sorted = Array.from(dateSet).sort((a, b) => (a > b ? -1 : 1));
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const yesterday = new Date(today);
  yesterday.setDate(yesterday.getDate() - 1);
  const mostRecent = new Date(sorted[0] + "T00:00:00");
  if (mostRecent < yesterday) return 0;
  let streak = 1;
  for (let i = 1; i < sorted.length; i++) {
    const prev = new Date(sorted[i - 1] + "T00:00:00");
    const curr = new Date(sorted[i] + "T00:00:00");
    const diffDays = Math.round((prev.getTime() - curr.getTime()) / 86400000);
    if (diffDays === 1) { streak++; } else { break; }
  }
  return streak;
}

/** Registra hoy como día de actividad (idempotente) y persiste en el backend */
function recordActivityDay(
  progress: StudentProgressData,
  updateFn: (mutator: (p: StudentProgressData) => StudentProgressData) => void
) {
  const today = new Date().toISOString().slice(0, 10);
  const current = progress.activityDates || [];
  if (current.includes(today)) return; // ya registrado hoy
  updateFn((prev) => ({
    ...prev,
    activityDates: Array.from(new Set([...(prev.activityDates || []), today]))
      .sort((a, b) => (a > b ? -1 : 1))
      .slice(0, 365),
  }));
}

const EMPTY_BANNER: DashboardBanner = { id: "banner", title: "", subtitle: "", status: "active" };
const EMPTY_MESSAGES: DashboardMessages = { welcomePhrase: "", motivationalPhrase: "" };
const NEUTRAL_NEXT_ACTIVITY: NextActivity = {
  id: "next-activity", type: "banqueo", title: "", schedule: "",
  description: "", icon: "Flame", targetTab: "banqueo",
};

export default function App() {
  // Auth State
  const [user, setUser] = useState<AuthUser | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [authLoading, setAuthLoading] = useState<boolean>(true);
  const [studentProgress, setStudentProgress] = useState<StudentProgressData | null>(null);
  const [trial, setTrial] = useState<any>(null);
  const [trialLockOpen, setTrialLockOpen] = useState(false);
  // Acceso DEMO 48 h
  const [demoExpired, setDemoExpired] = useState(false);
  const isDemo = user?.accessType === "demo";

  useEffect(() => {
    const onExpired = () => setDemoExpired(true);
    window.addEventListener("aula:demo-expired", onExpired);
    return () => window.removeEventListener("aula:demo-expired", onExpired);
  }, []);

  useEffect(() => {
    setDemoExpired(Boolean(user?.demoExpired) && !user?.isAdmin);
  }, [user?.id, user?.demoExpired, user?.isAdmin]);

  useEffect(() => {
    const showLock = () => setTrialLockOpen(true);
    window.addEventListener("aula:trial-lock", showLock);
    return () => window.removeEventListener("aula:trial-lock", showLock);
  }, []);

  useEffect(() => {
    const savedToken = localStorage.getItem("aula_token");
    if (!savedToken) {
      setAuthLoading(false);
      return;
    }
    api
      .me(savedToken)
      .then((res) => {
        setUser(res.user);
        setToken(savedToken);
        setIsAdmin(Boolean(res.user.isAdmin));
        return api.getStudentProgress(savedToken).catch(() => null);
      })
      .then((prog) => {
        if (prog && prog.progress) setStudentProgress(prog.progress);
        loadBootstrap(savedToken);
      })
      .catch(() => {
        // Solo invalida la sesión si el token sigue siendo el mismo
        // (evita borrar una sesión recién iniciada por un me() viejo).
        if (localStorage.getItem("aula_token") === savedToken) {
          localStorage.removeItem("aula_token");
        }
      })
      .finally(() => setAuthLoading(false));
  }, []);

  const handleAuthenticated = (u: AuthUser, t: string) => {
    localStorage.setItem("aula_token", t);
    setUser(u);
    setToken(t);
    setIsAdmin(Boolean(u.isAdmin));
    try {
      const q = new URLSearchParams(window.location.search);
      if (u.isAdmin && import.meta.env.VITE_ENABLE_ADMIN === "true" && (q.has("admin") || window.location.hash === "#admin")) {
        setCurrentTab("admin");
      }
    } catch { /* noop */ }
    api
      .getStudentProgress(t)
      .then((res) => {
        if (res.progress) setStudentProgress(res.progress);
      })
      .catch(() => {});
    loadBootstrap(t);
  };

  // Construye el aula del alumno a partir de su GRUPO (backend)
  const loadBootstrap = async (t: string) => {
    try {
      const res = await api.getBootstrap(t);
      if (!res?.success) return;
      setClasses(res.classes || []);
      setDocuments(res.documents || []);
      setExams(res.exams || []);
      setTransversalTopics(res.transversalTopics || []);
      setFlashcardDecks(res.flashcardDecks || []);
      setFlashcardTopics(res.flashcardTopics || []);
      setClinicalCases(res.clinicalCases || []);
      setClinicalAreas(res.clinicalAreas || []);
      setClinicalBatches(res.clinicalBatches || []);
      setLibraryItems(res.libraryItems || []);
      setH5pContents(res.h5pContents || []);
      setAreaCards(res.areaCards || []);
      setStudyModules(res.studyModules || []);
      setDashboardBanner(res.banner || EMPTY_BANNER);
      setDashboardMessages(res.messages || EMPTY_MESSAGES);
      setContinueActivities(res.continueActivities || []);
      setNextActivity(res.nextActivity || NEUTRAL_NEXT_ACTIVITY);
      setRecommendedActivities(res.recommendedActivities || []);
      setQuickAccess(res.quickAccess || []);
      setCatalogAreas(res.thematicAreas || []);
      setStudentGroup(res.group || null);
      setSimulacro(res.simulacro || null);
      setTrial(res.trial || null);
      if (res.user) setIsAdmin(Boolean(res.user.isAdmin));
      if (res.access) {
        setUser((prev) => (prev ? { ...prev, ...res.access } : prev));
        if (res.access.demoExpired) setDemoExpired(true);
      }
    } catch {
      // El aula queda con estados vacíos; nunca contenido ficticio.
    }
  };

  const handleLogout = () => {
    if (token) api.logout(token).catch(() => {});
    localStorage.removeItem("aula_token");
    setUser(null);
    setToken(null);
    setStudentProgress(null);
    setTrial(null);
    setDemoExpired(false);
  };

  // Actualiza el progreso local y lo persiste en el backend (por alumno)
  const updateStudentProgress = (mutator: (prev: StudentProgressData) => StudentProgressData) => {
    setStudentProgress((prev) => {
      const base: StudentProgressData = prev || {
        classProgress: {},
        examResults: [],
        questionStats: {},
        notifications: [],
        lastActivity: null,
        classNotes: {},
      };
      const next = mutator(base);
      if (token) api.saveStudentProgress(token, next).catch(() => {});
      return next;
    });
  };

  // Apuntes propios del alumno (persistidos por clase)
  const handleSaveClassNotes = (classKey: string, note: string) => {
    updateStudentProgress((prev) => ({
      ...prev,
      classNotes: { ...(prev.classNotes || {}), [classKey]: note },
    }));
  };

  // ===== Notificaciones =====
  const handleMarkNotificationRead = (id: string) => {
    updateStudentProgress((prev) => ({
      ...prev,
      notifications: prev.notifications.map((n) => (n.id === id ? { ...n, read: true } : n)),
    }));
  };

  const handleMarkAllNotificationsRead = () => {
    updateStudentProgress((prev) => ({
      ...prev,
      notifications: prev.notifications.map((n) => (n.read ? n : { ...n, read: true })),
    }));
  };

  const handleOpenNotification = (n: StudentNotification) => {
    if (n.targetTab) setCurrentTab(n.targetTab);
  };

  // ===== P2: Navegar desde resultados de búsqueda =====
  const handleSearchResult = (type: string, id: string) => {
    if (type === "class") {
      const cls = classes.find((c) => c.id === id);
      if (cls) {
        handleSelectClass(cls);
        return;
      }
    }
    if (type === "normateca") {
      handleTabChange("normateca");
      setNormatecaOpen({ id: Number(id), n: Date.now() });
      return;
    }
    if (type === "ruta") {
      handleTabChange("biblioteca");
      setBibliotecaPath(id);
      return;
    }
    if (type === "doc") {
      setCurrentTab("biblioteca");
      return;
    }
    if (type === "exam") {
      const ex = exams.find((e) => e.id === id);
      if (ex) {
        handleStartExam(ex);
        return;
      }
    }
    if (type === "case") {
      setCurrentTab("dashboard");
      return;
    }
    if (type === "library") {
      setCurrentTab("biblioteca");
      return;
    }
    if (type === "simulacro") {
      setCurrentTab("simulacro");
      return;
    }
  };

  // Navigation State
  const [currentTab, setCurrentTab] = useState<string>(() => {
    try {
      const t = new URLSearchParams(window.location.search).get("tab")?.trim().toLowerCase();
      if (t === "en-vivo" || t === "zoom" || t === "clases-en-vivo") return "en-vivo";
      if (t) return t;
    } catch { /* noop */ }
    return "dashboard";
  });
  const [liveSessions, setLiveSessions] = useState<LiveSession[]>([]);
  const [liveBannerDismissedId, setLiveBannerDismissedId] = useState<string | null>(null);
  const [aprendeSection, setAprendeSection] = useState<"tarjetas" | "casos" | "juegos" | undefined>(undefined);
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState<boolean>(false);

  // Celular/tablet en HORIZONTAL (pantalla baja): el menú se contrae solo para dar espacio al contenido.
  useEffect(() => {
    const mq = window.matchMedia("(max-height: 520px) and (orientation: landscape)");
    const apply = () => { if (mq.matches) setIsSidebarCollapsed(true); };
    apply();
    mq.addEventListener?.("change", apply);
    return () => mq.removeEventListener?.("change", apply);
  }, []);
  const [mobileMenuOpen, setMobileMenuOpen] = useState<boolean>(false);
  const [selectedThematicSegment, setSelectedThematicSegment] = useState<ThematicSegment>("Todos");

  // Core Educational Data State (servido por el backend según el GRUPO del alumno)
  const [classes, setClasses] = useState<ClassItem[]>([]);
  const [documents, setDocuments] = useState<MaterialDocument[]>([]);
  const [exams, setExams] = useState<Exam[]>([]);
  const [metrics, setMetrics] = useState<PerformanceMetrics>(ZERO_METRICS);

  // New Modules State
  const [transversalTopics, setTransversalTopics] = useState<TransversalTopic[]>([]);
  const [flashcardDecks, setFlashcardDecks] = useState<FlashcardDeck[]>([]);
  const [flashcardTopics, setFlashcardTopics] = useState<FlashcardTopic[]>([]);
  const [clinicalCases, setClinicalCases] = useState<ClinicalCase[]>([]);
  const [clinicalAreas, setClinicalAreas] = useState<ClinicalArea[]>([]);
  const [clinicalBatches, setClinicalBatches] = useState<ClinicalBatch[]>([]);
  const [libraryItems, setLibraryItems] = useState<LibraryItem[]>([]);
  const [h5pContents, setH5pContents] = useState<H5PContent[]>([]);

  // ===== Rutas de estudio: temas conectados entre secciones =====
  const [normatecaList, setNormatecaList] = useState<any[]>([]);
  const [normatecaOpen, setNormatecaOpen] = useState<{ id: number; n: number } | null>(null);
  const [bibliotecaPath, setBibliotecaPath] = useState<string | null>(null);
  const [related, setRelated] = useState<{ topic: string; items: Suggestion[]; n: number } | null>(null);
  const [weekArea, setWeekArea] = useState<string | null>(null);

  // Dashboard (CMS-ready) State
  const [areaCards, setAreaCards] = useState<AreaCard[]>([]);
  const [studyModules, setStudyModules] = useState<StudyModuleCard[]>([]);
  const [dashboardBanner, setDashboardBanner] = useState<DashboardBanner>(EMPTY_BANNER);
  const [dashboardMessages, setDashboardMessages] = useState<DashboardMessages>(EMPTY_MESSAGES);
  const [continueActivities, setContinueActivities] = useState<ContinueActivity[]>([]);
  const [nextActivity, setNextActivity] = useState<NextActivity>(NEUTRAL_NEXT_ACTIVITY);
  const [recommendedActivities, setRecommendedActivities] = useState<RecommendedActivity[]>([]);
  const [quickAccess, setQuickAccess] = useState<QuickAccess[]>([]);
  const [selectedThematicArea, setSelectedThematicArea] = useState<string | null>(null);

  // Grupo / permisos / administración
  const [catalogAreas, setCatalogAreas] = useState<CatalogThematicArea[]>([]);
  const [studentGroup, setStudentGroup] = useState<GroupItem | null>(null);
  const [simulacro, setSimulacro] = useState<SimulacroInfo | null>(null);
  const [isAdmin, setIsAdmin] = useState<boolean>(false);
  // El panel de administración solo existe en la app privada del PC del
  // administrador (`npm run admin`). En el build público nunca se habilita.
  const adminUiEnabled = isAdmin && import.meta.env.VITE_ENABLE_ADMIN === "true";

  // Active Flow State
  const [activeClass, setActiveClass] = useState<ClassItem | null>(null);
  const [activeExam, setActiveExam] = useState<Exam | null>(null);

  // Search State
  const [globalSearchTerm, setGlobalSearchTerm] = useState<string>("");

  // Handlers
  const handleStartExam = (exam: Exam) => {
    if ((exam as any).trialLocked) { setTrialLockOpen(true); return; }
    setActiveExam(exam);
    setCurrentTab("player");
  };

  const handleSelectClass = (c: ClassItem) => {
    if ((c as any).trialLocked) { setTrialLockOpen(true); return; }
    setActiveClass(c);
    setCurrentTab(c.section === "mis_clases" ? "mis-clases" : "classes");
  };

  // Al salir de una clase se vuelve a la lista de clases de SU área (no al menú de áreas).
  const handleExitClass = () => {
    if (activeClass?.thematicArea) setSelectedThematicArea(activeClass.thematicArea);
    setActiveClass(null);
  };

  const handleSelectArea = (area: AreaCard) => {
    const thematicArea =
      area.id === "area-salud-publica" ? "Salud Pública"
      : area.id === "area-gestion" ? "Gestión de Servicios de Salud"
      : area.id === "area-cuidado" ? "Cuidado Integral de la Salud"
      : area.id === "area-etica" ? "Ética e Interculturalidad"
      : area.id === "area-investigacion" ? "Investigación"
      : null;
    setSelectedThematicArea(thematicArea);
    setActiveClass(null);
    setCurrentTab("classes");
  };

  const handleTabChange = (tab: string, section?: "tarjetas" | "casos" | "juegos") => {
    setNormatecaOpen(null);
    setBibliotecaPath(null);
    const target = String(tab || "").trim().toLowerCase();
    // "Aprende Jugando" fue retirado del aula: cualquier enlace antiguo vuelve al panel.
    const legacyTargets: Record<string, string> = {
      flashcards: "dashboard", tarjetas: "dashboard", casos: "dashboard", "casos-clinicos": "dashboard",
      "casos clínicos": "dashboard", juegos: "dashboard", "aprender-jugando": "dashboard", "aprende-jugando": "dashboard",
      "aprende-jugando:tarjetas": "dashboard", "aprende-jugando:casos": "dashboard", "aprende-jugando:juegos": "dashboard",
      clases: "classes", "live-classes": "classes", videoteca: "classes", "mis_clases": "mis-clases", misclases: "mis-clases", library: "biblioteca", normas: "biblioteca", "normas-minsa": "biblioteca",
      "areas-tematicas": "areas", "normateca-minsa": "normateca", diapositivas: "normateca",
      "clases-en-vivo": "en-vivo", "en_vivo": "en-vivo", zoom: "en-vivo",
    };
    tab = legacyTargets[target] || target;
    if (trial && (tab === "biblioteca" || tab === "library" || tab === "areas" || tab === "normateca")) {
      setTrialLockOpen(true);
      return;
    }
    if (tab === "classes" || tab === "live-classes" || tab === "mis-clases") {
      setSelectedThematicArea(null);
      setActiveClass(null);
    }
    setAprendeSection(undefined);
    setCurrentTab(tab);
  };

  const handleOpenDocInRepo = (_docId: string) => {
    // La sección Base Legal fue eliminada: los documentos viven en Biblioteca.
    setCurrentTab("biblioteca");
  };

  const handleExamFinished = (completedExam: Exam) => {
    setActiveExam(completedExam);
    // Update exam in the saved list
    setExams((prev) =>
      prev.map((e) => (e.id === completedExam.id ? completedExam : e))
    );

    // Update performance metrics
    if (completedExam.totalScore !== undefined) {
      setMetrics((prev) => {
        const newTotal = prev.totalSimulations + 1;
        const newAvg =
          Math.round(((prev.overallAverage * prev.totalSimulations + completedExam.totalScore!) / newTotal) * 10) / 10;
        return {
          ...prev,
          overallAverage: newAvg,
          totalSimulations: newTotal,
        };
      });
    }

    // Persist exam result + last activity in per-student progress
    if (completedExam.percentageScore !== undefined) {
      updateStudentProgress((prev) => ({
        ...prev,
        examResults: [
          ...prev.examResults,
          {
            examId: completedExam.id,
            title: completedExam.title,
            thematicArea: completedExam.thematicArea,
            percentage: completedExam.percentageScore,
            score: completedExam.totalScore || 0,
            passed: Boolean(completedExam.passed),
            completedAt: new Date().toISOString(),
          },
        ],
        lastActivity: {
          type: "exam",
          title: completedExam.title,
          targetTab: "player",
          at: new Date().toISOString(),
        },
        notifications: [
          {
            id: `notif-exam-${completedExam.id}-${Date.now()}`,
            type: "exam" as const,
            title: completedExam.passed ? "¡Simulacro aprobado!" : "Simulacro finalizado",
            message: `Obtuviste ${completedExam.percentageScore}% en "${completedExam.title}". ${
              completedExam.passed ? "¡Sigue así!" : "Revisa tus preguntas difíciles para mejorar."
            }`,
            read: false,
            createdAt: new Date().toISOString(),
            targetTab: "player",
          },
          ...prev.notifications,
        ].slice(0, 20),
      }));
    }
  };

  // Marca un día de clase como completado y lo persiste por alumno
  const handleMarkClassDayComplete = (classItem: ClassItem, dayIndex: number) => {
    const day = classItem.days?.[dayIndex];
    if (!day) return;
    // Registrar actividad del día (racha)
    if (studentProgress) recordActivityDay(studentProgress, updateStudentProgress);
    updateStudentProgress((prev) => ({
      ...prev,
      classProgress: {
        ...prev.classProgress,
        [`${classItem.id}::${day.id}`]: {
          dayId: day.id,
          positionSeconds: day.durationMinutes * 60,
          isCompleted: true,
          updatedAt: new Date().toISOString(),
        },
      },
      lastActivity: {
        type: "class",
        title: `${classItem.title} — ${day.title}`,
        targetTab: "classes",
        at: new Date().toISOString(),
      },
      notifications: [
{
            id: `notif-day-${classItem.id}-${day.id}-${Date.now()}`,
            type: "class" as const,
          title: "Día de clase completado",
          message: `Completaste "${day.title}" de ${classItem.title}.`,
          read: false,
          createdAt: new Date().toISOString(),
          targetTab: "classes",
        },
        ...prev.notifications,
      ].slice(0, 20),
    }));
  };

  // Registra aciertos/fallos por pregunta en el progreso del alumno
  const handleQuestionResults = (results: Array<{ questionId: string; correct: boolean; thematicArea?: string; stem?: string }>) => {
    updateStudentProgress((prev) => {
      const questionStats = { ...prev.questionStats };
      results.forEach((r) => {
        const existing = questionStats[r.questionId];
        questionStats[r.questionId] = {
          questionId: r.questionId,
          attempts: (existing?.attempts || 0) + 1,
          correct: (existing?.correct || 0) + (r.correct ? 1 : 0),
          incorrect: (existing?.incorrect || 0) + (r.correct ? 0 : 1),
          thematicArea: r.thematicArea || existing?.thematicArea || "General",
          stem: r.stem || existing?.stem || "",
          lastWrongAt: r.correct ? existing?.lastWrongAt : new Date().toISOString(),
        };
      });
      return { ...prev, questionStats };
    });
  };

  const handleAddClass = (newClass: ClassItem) => {
    setClasses((prev) => [newClass, ...prev]);
  };

  // Registra un intento del examen de clase en el progreso del alumno
  const handleClassExamResult = (result: ClassExamResult) => {
    const area = activeClass?.thematicArea || "Salud Pública";
    // Registrar actividad del día (racha)
    if (studentProgress) recordActivityDay(studentProgress, updateStudentProgress);
    updateStudentProgress((prev) => ({
      ...prev,
      examResults: [
        ...prev.examResults,
        {
          examId: result.classExamId,
          title: `Examen de clase · ${result.className}`,
          thematicArea: area,
          percentage: result.percentage,
          score: result.score,
          passed: result.passed,
          completedAt: result.completedAt,
        },
      ],
      lastActivity: {
        type: "exam",
        title: result.className,
        targetTab: "live-classes",
        at: new Date().toISOString(),
      },
    }));
  };

  const handleUpdateClass = (updated: ClassItem) => {
    setClasses((prev) => prev.map((c) => (c.id === updated.id ? updated : c)));
    setActiveClass(updated);
  };

  const handleAddDocument = (newDoc: MaterialDocument) => {
    setDocuments((prev) => [newDoc, ...prev]);
  };

  const handleReviewCard = (deckId: string, card: any, known: boolean) => {
    setFlashcardDecks((prev) =>
      prev.map((deck) => {
        if (deck.id !== deckId) return deck;
        const updatedCards = deck.cards.map((c) =>
          c.id === card.id
            ? { ...c, timesReviewed: c.timesReviewed + 1, easeFactor: known ? Math.min(c.easeFactor + 0.15, 3.0) : Math.max(c.easeFactor - 0.2, 1.3), interval: known ? Math.round(c.interval * 2) + 1 : 1 }
            : c
        );
        const mastered = updatedCards.filter((c) => c.timesReviewed >= 3 && c.easeFactor >= 2.0).length;
        return { ...deck, cards: updatedCards, masteredCards: mastered, reviewCount: deck.reviewCount + 1 };
      })
    );
  };

  const handleFinishCase = (clinicalCase: ClinicalCase, score: number) => {
    setClinicalCases((prev) =>
      prev.map((c) =>
        c.id === clinicalCase.id ? { ...c, isCompleted: true, score, attempts: c.attempts + 1 } : c
      )
    );
  };

  const handleUploadH5P = (content: H5PContent) => {
    setH5pContents((prev) => [content, ...prev]);
  };

  // El catálogo y el progreso llegan por vías distintas. Los unimos aquí para
  // que las tarjetas siempre reflejen las clases realmente visibles al alumno.
  const buildAreaCards = (source: ClassItem[]) => areaCards.map((area) => {
    const areaClasses = source.filter((item) => item.thematicArea === area.name);
    const totalContents = areaClasses.reduce((total, item) => total + Math.max(item.days?.length || 0, 1), 0);
    const completedContents = areaClasses.reduce(
      (total, item) => total + ((item.days?.length || 0)
        ? item.days.filter((day) => studentProgress?.classProgress?.[`${item.id}::${day.id}`]?.isCompleted).length
        : 0),
      0,
    );
    const progress = totalContents ? Math.round((completedContents / totalContents) * 100) : 0;
    return {
      ...area,
      totalContents,
      completedContents,
      pendingContents: Math.max(totalContents - completedContents, 0),
      progress,
      state: progress === 100 && totalContents > 0 ? "completado" as const : progress > 0 ? "en-progreso" as const : "pendiente" as const,
    };
  });
  const areaCardsWithProgress = buildAreaCards(classes);
  const videotecaClasses = classes.filter((c: any) => c.section !== "mis_clases");
  const misClases = classes.filter((c: any) => c.section === "mis_clases");
  const videotecaAreaCards = buildAreaCards(videotecaClasses);
  const misClasesAreaCards = buildAreaCards(misClases);

  // Área temática de la semana (Mis clases): la marca el director desde su cuenta.
  useEffect(() => {
    if (!token || !user) return;
    api.getAreaSemana(token).then((d) => setWeekArea(d?.area || null)).catch(() => {});
  }, [token, user?.id]);

  // Sesiones Zoom en vivo (actualización al iniciar y cada 60 s para mostrar el banner rojo en tiempo real).
  useEffect(() => {
    if (!token || !user) {
      setLiveSessions([]);
      return;
    }
    let active = true;
    const fetchLive = () => {
      liveApi
        .liveSessions(token)
        .then((r) => { if (active) setLiveSessions(r.sessions || []); })
        .catch(() => {});
    };
    fetchLive();
    const id = window.setInterval(fetchLive, 60_000);
    return () => {
      active = false;
      window.clearInterval(id);
    };
  }, [token, user?.id]);

  const liveNowSessions = useMemo(() => liveSessions.filter((s) => s.status === "en_vivo"), [liveSessions]);
  const primaryLive = liveNowSessions[0] || null;

  const handleSetWeekArea = (area: string | null) => {
    if (!token || !isAdmin) return;
    const prev = weekArea;
    setWeekArea(area);
    api.setAreaSemana(token, area).catch(() => setWeekArea(prev));
  };

  // Catálogo de la Normateca para conectar temas (respeta carrera y ocultos).
  useEffect(() => {
    if (!token || !user) return;
    api.getNormateca(token).then((d) => setNormatecaList(d?.recursos || [])).catch(() => {});
  }, [token, user?.id]);

  const relatedIndex = useMemo(() => {
    const items: RelatedItem[] = [
      ...classes.map((c: any) => ({ key: `clase:${c.id}`, kind: "clase" as const, title: c.title, area: c.thematicArea, ref: c })),
      ...normatecaList.map((r: any) => ({ key: `normateca:${r.id}`, kind: "normateca" as const, title: r.titulo, area: r.area, ref: r })),
      ...RUTAS_MINSA,
    ];
    return buildIndex(items);
  }, [classes, normatecaList]);

  const showRelated = useCallback(
    (source: { key: string; title: string; area?: string }) => {
      if (rutasDesactivadas() || !source?.title) return;
      const r = suggest(relatedIndex, source);
      setRelated(r ? { ...r, n: Date.now() } : null);
    },
    [relatedIndex]
  );

  // Al abrir una clase, sugerir dónde más se estudia ese tema.
  useEffect(() => {
    if (activeClass?.id) showRelated({ key: `clase:${activeClass.id}`, title: activeClass.title, area: activeClass.thematicArea });
  }, [activeClass?.id]);

  const openSuggestion = (s: Suggestion) => {
    setRelated(null);
    const it = s.item;
    if (it.kind === "clase") {
      handleSelectClass(it.ref);
    } else if (it.kind === "normateca") {
      handleTabChange("normateca");
      setNormatecaOpen({ id: it.ref.id, n: Date.now() });
    } else {
      handleTabChange("biblioteca");
      setBibliotecaPath(it.ref.path);
      showRelated({ key: it.key, title: it.title });
    }
  };

  return (
    <>
      {authLoading ? (
        <div className="flex h-screen w-screen items-center justify-center hub-app-bg">
          <div className="flex flex-col items-center gap-3">
            <span className="hub-logo-tile animate-pulse"><img src="/cayces-hub-logo.png" alt="CAYCES" className="h-9 w-9 object-contain" /></span>
            <p className="text-sm font-bold text-[#174063]">Cargando CAYCES HUB…</p>
          </div>
        </div>
      ) : !user ? (
        <AuthView onAuthenticated={handleAuthenticated} />
      ) : demoExpired && !isAdmin ? (
        <DemoExpiredPanel token={token || ""} fullName={user.fullName} careerName={user.careerName} onLogout={handleLogout} />
      ) : (
    <div className="flex flex-col h-screen w-screen overflow-hidden hub-app-bg text-slate-800 font-sans antialiased selection:bg-emerald-500 selection:text-white">
      {/* Main App Content Viewport */}
      <div className="flex flex-col flex-1 h-full min-w-0 overflow-hidden">
        {/* Top Sticky Header */}
        <Header
          onGoHome={() => handleTabChange("dashboard")}
          searchQuery={globalSearchTerm}
          setSearchQuery={setGlobalSearchTerm}
          streakDays={calcStreak(studentProgress)}
          onQuickSimulacro={() => handleTabChange("simulacro")}
          userName={user?.fullName}
          careerName={user?.careerName}
          careerColor={user?.careerColor}
          onOpenProfile={() => handleTabChange("perfil")}
          onOpenAdmin={adminUiEnabled ? () => handleTabChange("admin") : undefined}
          devAdminHref={
            import.meta.env.DEV && isAdmin && !adminUiEnabled && typeof window !== "undefined"
              ? `${window.location.protocol}//${window.location.hostname}:3001/?admin`
              : null
          }
          notifications={studentProgress?.notifications || []}
          onMarkNotificationRead={handleMarkNotificationRead}
          onMarkAllNotificationsRead={handleMarkAllNotificationsRead}
          onOpenNotification={handleOpenNotification}
          classes={classes}
          documents={documents}
          exams={exams}
          clinicalCases={clinicalCases}
          libraryItems={libraryItems}
          normatecaItems={normatecaList}
          onSearchResult={handleSearchResult}
          onToggleMobileMenu={() => setMobileMenuOpen(true)}
        />

        {isDemo && user?.demoExpiresAt && !demoExpired && (
          <div className="relative z-10 flex flex-wrap items-center justify-between gap-2 border-b border-amber-200 bg-gradient-to-r from-amber-50 via-white to-cyan-50 px-4 sm:px-6 lg:px-8 py-2">
            <p className="text-xs font-bold text-[#174063]">
              🎁 Estás en tu <b>demo de 48 horas</b> — accede a todo menos <b>Mis clases</b>. ¡Aprovéchala!
            </p>
            <DemoCountdown expiresAt={user.demoExpiresAt} onExpire={() => setDemoExpired(true)} />
          </div>
        )}

        {primaryLive && liveBannerDismissedId !== primaryLive.id && (
          <div
            role="region"
            aria-label="Clase en vivo por Zoom"
            className="relative z-20 flex flex-wrap items-center justify-between gap-2 border-b border-[#b5effb] bg-gradient-to-r from-[#174063]/15 via-[#e0f6fa] to-white px-4 sm:px-6 lg:px-8 py-1.5 text-[#174063] shadow-2xs"
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-red-600 px-2.5 py-0.5 text-[10px] font-black uppercase tracking-wider text-white shadow-xs">
                <span className="h-1.5 w-1.5 rounded-full bg-white animate-ping" />
                EN VIVO
              </span>
              <p className="text-xs font-extrabold text-[#174063] truncate">
                {primaryLive.title}
                <span className="hidden sm:inline font-semibold text-slate-600">
                  {" "}· {new Date(primaryLive.startsAt).toLocaleTimeString("es-PE", { hour: "2-digit", minute: "2-digit", timeZone: "America/Lima" })} –{" "}
                  {new Date(primaryLive.endsAt).toLocaleTimeString("es-PE", { hour: "2-digit", minute: "2-digit", timeZone: "America/Lima" })}
                </span>
              </p>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              {!primaryLive.linkRestricted && (primaryLive.zoomJoinUrl || primaryLive.zoomMeetingId) && (
                <button
                  type="button"
                  onClick={() =>
                    window.location.assign(`/zoom-sala?sessionId=${encodeURIComponent(primaryLive.id)}&title=${encodeURIComponent(primaryLive.title)}`)
                  }
                  className="inline-flex items-center gap-1 rounded-lg bg-gradient-to-r from-[#174063] to-[#0a8fa8] px-2.5 py-1 text-[11px] font-extrabold text-white shadow-xs hover:brightness-110 transition cursor-pointer"
                >
                  <Video className="h-3 w-3" /> Entrar al Zoom
                </button>
              )}
              <button
                type="button"
                onClick={() => handleTabChange("en-vivo")}
                className="inline-flex items-center gap-1 rounded-lg border border-[#b5effb] bg-white px-2.5 py-1 text-[11px] font-bold text-[#174063] hover:bg-cyan-50 transition cursor-pointer"
              >
                <Radio className="h-3 w-3 text-[#0a8fa8]" /> Ver sala
              </button>
              <button
                type="button"
                onClick={() => setLiveBannerDismissedId(primaryLive.id)}
                aria-label="Ocultar aviso en vivo"
                className="rounded-lg p-1 text-slate-400 hover:bg-cyan-100/70 hover:text-[#174063] cursor-pointer"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        )}

        {/* Dynamic Main Workspace Container */}
        <main className="relative flex-1 overflow-y-auto px-4 sm:px-6 lg:px-8 py-6 pb-28">
          <div className="hub-watermark" aria-hidden="true" />
          <Suspense
            fallback={
              <div className="flex min-h-[45vh] flex-col items-center justify-center gap-3 text-slate-500" role="status">
                <div className="h-9 w-9 animate-spin rounded-full border-4 border-emerald-100 border-t-emerald-600" />
                <p className="text-sm font-semibold">Cargando módulo…</p>
              </div>
            }
          >
          {currentTab === "perfil" && (
            <ProfileView
              user={user}
              groupName={studentGroup?.name || undefined}
              metrics={{ ...metrics, streakDays: calcStreak(studentProgress) }}
              areaCards={areaCardsWithProgress}
              token={token || ""}
              onLogout={handleLogout}
              studentProgress={studentProgress}
              onNavigateTab={handleTabChange}
            />
          )}

          {currentTab === "dashboard" && (
            <PanelPrincipal
              userName={user?.fullName}
              careerName={user?.careerName}
              groupName={studentGroup?.name || undefined}
              motivationalPhrase={dashboardMessages?.motivationalPhrase}
              weekArea={weekArea}
              classes={classes}
              exams={exams}
              liveSessions={liveSessions}
              studentProgress={studentProgress}
              onNavigateTab={handleTabChange}
              onSelectClass={handleSelectClass}
              onStartExam={handleStartExam}
            />
          )}

          {currentTab === "en-vivo" && token && (
            <ClasesEnVivoView
              token={token}
              userRole={isAdmin ? "admin" : (user as any)?.role}
            />
          )}

          {(currentTab === "classes" || currentTab === "live-classes") && (
            <LiveClassesView
              key={activeClass ? `class-${activeClass.id}` : "catalog"}
              classes={videotecaClasses}
              activeClass={activeClass}
              transversalTopics={transversalTopics}
              areaCards={videotecaAreaCards}
              thematicAreas={catalogAreas}
              initialThematicArea={selectedThematicArea}
              onSelectClass={handleSelectClass}
              onExitClass={handleExitClass}
              onOpenDoc={handleOpenDocInRepo}
              onAddClass={handleAddClass}
              onUpdateClass={handleUpdateClass}
              onMarkDayComplete={handleMarkClassDayComplete}
              onClassExamResult={handleClassExamResult}
              studentClassProgress={studentProgress?.classProgress || {}}
              classNotes={studentProgress?.classNotes || {}}
              onSaveClassNotes={handleSaveClassNotes}
              coverVariant="videoteca"
              sectionTitle="Videoteca"
              sectionEyebrow="Videos educativos por área temática"
              sectionSubtitle="Videos de apoyo creados para reforzar cada área temática."
            />
          )}

          {currentTab === "mis-clases" && (
            isDemo ? (
              <MisClasesLocked />
            ) : (
              <LiveClassesView
                key={activeClass ? `mis-${activeClass.id}` : "mis-catalog"}
                classes={misClases}
                weekArea={weekArea}
                canSetWeekArea={isAdmin}
                onSetWeekArea={handleSetWeekArea}
                activeClass={activeClass}
                transversalTopics={transversalTopics}
                areaCards={misClasesAreaCards}
                thematicAreas={catalogAreas}
                initialThematicArea={selectedThematicArea}
                onSelectClass={handleSelectClass}
                onExitClass={handleExitClass}
                onOpenDoc={handleOpenDocInRepo}
                onAddClass={handleAddClass}
                onUpdateClass={handleUpdateClass}
                onMarkDayComplete={handleMarkClassDayComplete}
                onClassExamResult={handleClassExamResult}
                studentClassProgress={studentProgress?.classProgress || {}}
                classNotes={studentProgress?.classNotes || {}}
                onSaveClassNotes={handleSaveClassNotes}
                sortByDateDesc
                sectionTitle="Mis clases"
                sectionEyebrow="Clases de tus docentes especialistas"
                sectionSubtitle="Las clases en vivo y grabadas de CAYCES, con sus diapositivas y examen post clase."
              />
            )
          )}


          {currentTab === "banqueo" && <BanqueoView />}

          {currentTab === "simulacro" && <SimulacroView exams={exams} simulacro={simulacro} onNavigateTab={handleTabChange} />}

          {currentTab === "biblioteca" && (
            <BibliotecaView items={libraryItems} path={bibliotecaPath} />
          )}

          {currentTab === "areas" && <AreasTematicasView />}

          {currentTab === "normateca" && (
            <NormatecaView
              key={normatecaOpen ? `n-${normatecaOpen.n}` : "normateca"}
              token={token}
              openId={normatecaOpen?.id ?? null}
              onCatalog={setNormatecaList}
              onOpenResource={(r) => showRelated({ key: `normateca:${r.id}`, title: r.titulo, area: r.area })}
            />
          )}

          {currentTab === "calendario" && (
            <CalendarioView
              classes={classes}
              exams={exams}
              liveSessions={liveSessions}
              studentExamResults={studentProgress?.examResults || []}
              onNavigateTab={handleTabChange}
              onSelectClass={handleSelectClass}
            />
          )}

          {currentTab === "admin" && (
            adminUiEnabled ? (
              <AdminPanelView
                token={token}
                onChanged={() => {
                  if (token) loadBootstrap(token);
                }}
              />
            ) : (
              <div className="max-w-md mx-auto mt-16 text-center space-y-3 rounded-2xl bg-white border border-slate-200 p-8">
                <ShieldAlert className="w-10 h-10 text-slate-400 mx-auto" />
                <h2 className="text-lg font-extrabold text-slate-900">Acceso restringido</h2>
                <p className="text-sm text-slate-500">Esta sección es solo para administradores.</p>
              </div>
            )
          )}

          {(currentTab === "player" || currentTab === "exam-player") && (
            activeExam ? (
              <InteractiveExamPlayer
                exam={activeExam}
                onFinishExam={handleExamFinished}
                onExit={() => setCurrentTab("simulacro")}
                onQuestionResults={handleQuestionResults}
              />
            ) : (
              <div className="text-center py-20 space-y-4">
                <p className="text-sm font-semibold text-slate-500">
                  No hay una evaluación activa en este momento.
                </p>
                <button
                  onClick={() => setCurrentTab("simulacro")}
                  className="px-4 py-2 rounded-xl bg-purple-600 text-white text-xs font-bold"
                >
                  Ir al Generador de Exámenes
                </button>
              </div>
            )
          )}
          </Suspense>
        </main>
        {related && (
          <RelatedToast
            key={related.n}
            topic={related.topic}
            items={related.items}
            onOpen={openSuggestion}
            onClose={() => setRelated(null)}
          />
        )}
        <TrialActivationModal
          open={trialLockOpen}
          onClose={() => setTrialLockOpen(false)}
          fullName={user?.fullName || ""}
          assignedClassTitle={classes.find((item: any) => String(item.id) === String(trial?.assignedClassKey))?.title}
          onContinueClass={trial?.assignedClassKey ? () => {
            const assigned = classes.find((item: any) => String(item.id) === String(trial.assignedClassKey));
            if (assigned) { setTrialLockOpen(false); handleSelectClass(assigned); }
          } : undefined}
        />
      </div>

      {/* Dock inferior flotante */}
      <Sidebar
        currentTab={currentTab}
        setCurrentTab={handleTabChange}
        isCollapsed={isSidebarCollapsed}
        setIsCollapsed={setIsSidebarCollapsed}
        mobileOpen={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
        isAdmin={adminUiEnabled}
        isDemo={isDemo}
        liveNowCount={liveNowSessions.length}
        classes={classes}
        exams={exams}
        normatecaItems={normatecaList}
        onOpenMaterial={handleSearchResult}
        onLogout={handleLogout}
      />

      <BrandCursorFx />
      {/* Insignia de build (solo pantallas 2XL para no tocar el dock) */}
      <div className="hidden 2xl:block fixed bottom-2 left-3 z-[35] px-2 py-0.5 rounded-lg bg-slate-900/75 text-[9px] font-bold text-emerald-300 select-none pointer-events-none">
        CAYCES HUB v4.13 · Zoom
      </div>
    </div>
      )}
    </>
  );
}
