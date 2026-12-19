import React, { useEffect, useCallback, useRef, useState } from "react";
import {
  ChevronRight,
  RotateCcw,
  Layers,
  Clock,
  Trophy,
  ArrowLeft,
  FlaskConical,
  Building2,
  HeartPulse,
  Scale,
  Activity,
  CheckCircle,
  XCircle,
  MessageSquare,
  Play,
  Loader2,
  Image,
  Lock,
} from "lucide-react";
import { FlashcardDeck, Flashcard, FlashcardTopic } from "../types";
import { api } from "../lib/api";

interface FlashcardsViewProps {
  decks: FlashcardDeck[];
  flashcardTopics: FlashcardTopic[];
  onReviewCard?: (deckId: string, card: Flashcard, known: boolean) => void;
  token: string;
}

// ─── Constantes de área temática ─────────────────────────────────────────────
const THEMATIC_AREAS = [
  "Salud Pública",
  "Gestión de Servicios de Salud",
  "Cuidado Integral de la Salud",
  "Ética e Interculturalidad",
  "Investigación",
];
const areaIconByArea: Record<string, React.ElementType> = {
  "Salud Pública": Activity,
  "Gestión de Servicios de Salud": Building2,
  "Cuidado Integral de la Salud": HeartPulse,
  "Ética e Interculturalidad": Scale,
  Investigación: FlaskConical,
};
const areaColorByArea: Record<string, string> = {
  "Salud Pública": "emerald",
  "Gestión de Servicios de Salud": "indigo",
  "Cuidado Integral de la Salud": "blue",
  "Ética e Interculturalidad": "rose",
  Investigación: "amber",
};
const areaGradients: Record<string, string> = {
  emerald: "from-emerald-600 via-emerald-500 to-teal-400",
  indigo: "from-indigo-600 via-indigo-500 to-violet-400",
  blue: "from-blue-600 via-blue-500 to-sky-400",
  rose: "from-rose-600 via-rose-500 to-pink-400",
  amber: "from-amber-500 via-amber-400 to-orange-400",
};
const areaBtnColors: Record<string, string> = {
  emerald: "bg-emerald-600 hover:bg-emerald-700",
  indigo: "bg-indigo-600 hover:bg-indigo-700",
  blue: "bg-blue-600 hover:bg-blue-700",
  rose: "bg-rose-600 hover:bg-rose-700",
  amber: "bg-amber-500 hover:bg-amber-600",
};
const areaChipColors: Record<string, string> = {
  emerald: "text-emerald-700",
  indigo: "text-indigo-700",
  blue: "text-blue-700",
  rose: "text-rose-700",
  amber: "text-amber-700",
};

// ─── Tipos internos ───────────────────────────────────────────────────────────
type Phase = "areas" | "topics" | "decks" | "study" | "results";

interface CardResult {
  card: Flashcard;
  userAnswer: string;
  isCorrect: boolean;
}

// ─── Componente principal ─────────────────────────────────────────────────────
export const FlashcardsView: React.FC<FlashcardsViewProps> = ({
  decks,
  flashcardTopics,
  token,
}) => {
  const [phase, setPhase] = useState<Phase>("areas");
  const [selectedArea, setSelectedArea] = useState<string | null>(null);
  const [selectedTopicId, setSelectedTopicId] = useState<string | null>(null);
  const [selectedDeckKey, setSelectedDeckKey] = useState<string | null>(null);

  // Study state (todos al nivel de componente, sin hooks dentro de if)
  const [studyCards, setStudyCards] = useState<Flashcard[]>([]);
  const [studyDeck, setStudyDeck] = useState<FlashcardDeck | null>(null);
  const [studyLoading, setStudyLoading] = useState(false);
  const [studyError, setStudyError] = useState("");
  const [currentIndex, setCurrentIndex] = useState(0);
  const [userAnswer, setUserAnswer] = useState("");
  const [showResult, setShowResult] = useState(false);
  const [isCorrect, setIsCorrect] = useState(false);
  const [correctCount, setCorrectCount] = useState(0);
  const [incorrectCount, setIncorrectCount] = useState(0);
  const [cardResults, setCardResults] = useState<CardResult[]>([]);
  const [startTime, setStartTime] = useState<number>(0);
  const [elapsed, setElapsed] = useState(0);
  const [attemptId, setAttemptId] = useState<string | null>(null);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const [flashcardProgress, setFlashcardProgress] = useState<Record<string, any>>({});

  const loadProgress = useCallback(async () => {
    try {
      const res = await api.getBootstrap(token);
      if (res.flashcardProgress) setFlashcardProgress(res.flashcardProgress);
    } catch {}
  }, [token]);

  useEffect(() => {
    loadProgress();
  }, [loadProgress]);

  // Timer solo activo en study
  useEffect(() => {
    if (phase === "study") {
      timerRef.current = setInterval(() => {
        setElapsed(Math.floor((Date.now() - startTime) / 1000));
      }, 1000);
    } else {
      if (timerRef.current) clearInterval(timerRef.current);
    }
    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, [phase, startTime]);

  // Se invoca directamente desde el clic del alumno. Así no depende de que
  // React vuelva a disparar un efecto después del cambio de pantalla.
  const loadDeck = useCallback(async (deckKey: string) => {
    if (!deckKey) {
      setStudyLoading(false);
      setStudyError("No se pudo identificar el mazo seleccionado.");
      return;
    }
    let pending = true;
    setStudyLoading(true);
    setStudyError("");
    setStudyCards([]);
    const loadingTimeout = setTimeout(() => {
      if (!pending) return;
      pending = false;
      setStudyLoading(false);
      setStudyError("La carga tardó demasiado. Verifica tu conexión y vuelve a intentarlo.");
    }, 15_000);
    try {
      const res = await api.getFlashcardDeck(deckKey);
      if (!pending) return;
      if (res.success) {
        const loadedCards = (res.deck?.cards || []).map((c: any) => ({
                id: c.id,
                deckId: c.deck_id || c.deckId || "",
                cardOrder: c.card_order ?? c.cardOrder ?? 0,
                imageUrl: c.image_url || c.imageUrl || "",
                imageWidth: c.image_width || c.imageWidth,
                imageHeight: c.image_height || c.imageHeight,
                imageFit: c.image_fit || c.imageFit || "contain",
                imageAlt: c.image_alt || c.imageAlt || "",
                question: c.question || "",
                correctAnswer: c.correct_answer || c.correctAnswer || "",
                explanation: c.explanation || "",
                difficulty: c.difficulty || "Intermedio",
                tags: c.tags || [],
                status: c.status || "active",
                createdAt: c.created_at || c.createdAt || "",
                updatedAt: c.updated_at || c.updatedAt || "",
        }));
        if (loadedCards.length === 0) {
          setStudyError("Este mazo aún no tiene flashcards activas. Pide al administrador que agregue al menos una tarjeta.");
          return;
        }
        setStudyCards(loadedCards);
        setAttemptId(null);
        setStudyDeck(decks.find((d) => d.deckKey === deckKey || (d as any).deck_key === deckKey) || null);
        setCurrentIndex(0);
        setUserAnswer("");
        setShowResult(false);
        setIsCorrect(false);
        setCorrectCount(0);
        setIncorrectCount(0);
        setCardResults([]);
        const now = Date.now();
        setStartTime(now);
        setElapsed(0);
      } else {
        setStudyError("No se pudo iniciar el repaso. Inténtalo otra vez.");
      }
    } catch (error) {
      if (!pending) return;
      setStudyError(error instanceof Error ? error.message : "No se pudo cargar las flashcards.");
    } finally {
      if (pending) {
        pending = false;
        clearTimeout(loadingTimeout);
        setStudyLoading(false);
      }
    }
  }, [decks]);

  const fmtTime = (s: number) =>
    `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;

  // ─── Comprobar respuesta ──────────────────────────────────────────────────
  const handleAnswer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!userAnswer.trim()) return;
    const card = studyCards[currentIndex];
    const correct =
      userAnswer.trim().toLowerCase() === card.correctAnswer.trim().toLowerCase();
    setIsCorrect(correct);
    setShowResult(true);
    if (correct) setCorrectCount((p) => p + 1);
    else setIncorrectCount((p) => p + 1);
    setCardResults((prev) => [
      ...prev,
      { card, userAnswer: userAnswer.trim(), isCorrect: correct },
    ]);
    // Registrar respuesta en backend
    if (attemptId) {
      api
        .answerFlashcard({
          attemptId,
          flashcardId: card.id,
          studentAnswer: userAnswer.trim(),
          timeSpentSeconds: elapsed,
        })
        .catch(() => {});
    }
  };

  const nextCard = async () => {
    if (currentIndex < studyCards.length - 1) {
      setCurrentIndex((p) => p + 1);
      setUserAnswer("");
      setShowResult(false);
      setIsCorrect(false);
    } else {
      // Finalizar intento
      if (attemptId) {
        await api.finishFlashcardAttempt(attemptId).catch(() => {});
      }
      setPhase("results");
    }
  };

  const restartStudy = () => {
    setCurrentIndex(0);
    setUserAnswer("");
    setShowResult(false);
    setIsCorrect(false);
    setCorrectCount(0);
    setIncorrectCount(0);
    setCardResults([]);
    const now = Date.now();
    setStartTime(now);
    setElapsed(0);
    setPhase("study");
  };

  // ─── ÁREAS ───────────────────────────────────────────────────────────────
  if (phase === "areas") {
    return (
      <div className="space-y-8 max-w-7xl mx-auto pb-12">
        {/* Header */}
        <div className="relative overflow-hidden rounded-3xl bg-gradient-to-r from-slate-900 via-slate-850 to-amber-950 p-6 md:p-8 text-white border border-slate-800 shadow-xl">
          <div className="absolute top-0 right-0 -mt-12 -mr-12 w-80 h-80 bg-amber-500/10 rounded-full blur-3xl pointer-events-none" />
          <div className="absolute bottom-0 left-1/4 -mb-24 w-72 h-72 bg-emerald-500/10 rounded-full blur-3xl pointer-events-none" />
          <div className="relative z-10 space-y-2">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-amber-500/20 border border-amber-500/30 text-amber-300 text-xs font-semibold">
              <Layers className="w-3.5 h-3.5" />
              Flashcards
            </div>
            <h1 className="text-2xl sm:text-3xl font-extrabold text-white tracking-tight">
              Repaso Activo
            </h1>
            <p className="text-slate-300 text-sm leading-relaxed max-w-2xl">
              Selecciona un área temática para ver los temas disponibles y comienza a
              repasar con flashcards interactivas.
            </p>
          </div>
        </div>

        {/* Áreas */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
          {THEMATIC_AREAS.map((area) => {
            const color = areaColorByArea[area];
            const Icon = areaIconByArea[area];
            return (
              <div
                key={`area-${area}`}
                onClick={() => {
                  setSelectedArea(area);
                  setPhase("topics");
                }}
                className="group rounded-3xl bg-white border border-slate-200/90 shadow-sm hover:shadow-xl hover:-translate-y-0.5 transition-all duration-300 overflow-hidden flex flex-col cursor-pointer"
              >
                <div
                  className={`relative h-28 bg-gradient-to-br ${areaGradients[color]} p-5 flex items-start justify-between`}
                >
                  <div className="w-12 h-12 rounded-2xl bg-white/20 backdrop-blur-sm text-white flex items-center justify-center shadow-inner">
                    <Icon className="w-6 h-6" />
                  </div>
                  <span
                    className={`text-[10px] font-bold px-2.5 py-1 rounded-full bg-white/90 backdrop-blur-sm ${areaChipColors[color]}`}
                  >
                    {area}
                  </span>
                  <div className="absolute -bottom-5 right-5 w-10 h-10 rounded-2xl bg-white shadow-md flex items-center justify-center border border-slate-100">
                    <ChevronRight className={`w-5 h-5 ${areaChipColors[color]}`} />
                  </div>
                </div>
                <div className="p-5 pt-8 flex flex-col flex-1 space-y-3">
                  <h3 className="text-base font-extrabold text-slate-900 leading-snug">
                    {area}
                  </h3>
                  <p className="text-xs text-slate-500 leading-relaxed">
                    Temas de {area} disponibles para tu carrera.
                  </p>
                  <button
                    className={`w-full py-2.5 rounded-xl ${areaBtnColors[color]} text-white text-xs font-bold flex items-center justify-center gap-1.5 mt-auto`}
                  >
                    Ver temas <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    );
  }

  // ─── TEMAS ────────────────────────────────────────────────────────────────
  if (phase === "topics" && selectedArea) {
    const areaTopics = flashcardTopics.filter((t) => t.thematicArea === selectedArea);
    const color = areaColorByArea[selectedArea];

    return (
      <div className="space-y-8 max-w-7xl mx-auto pb-12">
        <div className="flex items-center gap-3 pb-2 border-b border-slate-200">
          <button
            onClick={() => { setSelectedArea(null); setPhase("areas"); }}
            className="p-2 rounded-xl border border-slate-200 hover:bg-slate-100 text-slate-700"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          <div>
            <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-amber-100 text-amber-800">
              Flashcards
            </span>
            <h1 className="text-xl sm:text-2xl font-extrabold text-slate-900 tracking-tight mt-0.5">
              {selectedArea}
            </h1>
          </div>
        </div>

        {areaTopics.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center">
            <Layers className="w-10 h-10 text-amber-300 mx-auto mb-3" />
            <h3 className="text-lg font-extrabold text-slate-900">Sin temas disponibles</h3>
            <p className="text-xs text-slate-500 mt-1">
              El administrador aún no ha creado temas para esta área.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {areaTopics.map((topic) => {
              const topicDecks = decks.filter((d) => d.topicId === topic.id);
              return (
                <div
                  key={`topic-${topic.id || topic.name}`}
                  onClick={() => { setSelectedTopicId(topic.id); setPhase("decks"); }}
                  className="group rounded-3xl bg-white border border-slate-200/90 shadow-sm hover:shadow-xl hover:-translate-y-0.5 transition-all duration-300 overflow-hidden flex flex-col cursor-pointer"
                >
                  <div
                    className={`relative h-24 bg-gradient-to-br ${areaGradients[color]} p-5 flex items-start justify-between`}
                  >
                    <div className="w-12 h-12 rounded-2xl bg-white/20 backdrop-blur-sm text-white flex items-center justify-center shadow-inner">
                      <Layers className="w-6 h-6" />
                    </div>
                    <span className="text-[10px] font-bold px-2.5 py-1 rounded-full bg-white/90 backdrop-blur-sm text-slate-700">
                      {topicDecks.length} mazo(s)
                    </span>
                  </div>
                  <div className="p-5 pt-8 flex flex-col flex-1 space-y-3">
                    <h3 className="text-base font-extrabold text-slate-900 leading-snug">
                      {topic.name}
                    </h3>
                    <p className="text-xs text-slate-500 leading-relaxed">
                      {topic.description || "Sin descripción"}
                    </p>
                    <button
                      className={`w-full py-2.5 rounded-xl ${areaBtnColors[color]} text-white text-xs font-bold flex items-center justify-center gap-1.5 mt-auto`}
                    >
                      Ver mazos <ChevronRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    );
  }

  // ─── MAZOS ───────────────────────────────────────────────────────────────
  if (phase === "decks" && selectedTopicId) {
    const topic = flashcardTopics.find((t) => t.id === selectedTopicId);
    const topicDecks = decks.filter((d) => d.topicId === selectedTopicId);
    const color = areaColorByArea[topic?.thematicArea || ""] || "amber";

    return (
      <div className="space-y-8 max-w-7xl mx-auto pb-12">
        <div className="flex items-center gap-3 pb-2 border-b border-slate-200">
          <button
            onClick={() => { setSelectedTopicId(null); setPhase("topics"); }}
            className="p-2 rounded-xl border border-slate-200 hover:bg-slate-100 text-slate-700"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          <div>
            <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-amber-100 text-amber-800">
              {topic?.thematicArea}
            </span>
            <h1 className="text-xl sm:text-2xl font-extrabold text-slate-900 tracking-tight mt-0.5">
              {topic?.name}
            </h1>
          </div>
        </div>

        {topicDecks.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center">
            <Layers className="w-10 h-10 text-amber-300 mx-auto mb-3" />
            <h3 className="text-lg font-extrabold text-slate-900">Sin mazos disponibles</h3>
            <p className="text-xs text-slate-500 mt-1">
              El administrador aún no ha creado mazos para este tema.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {topicDecks.map((deck) => {
              const isTrialLocked = Boolean((deck as any).trialLocked);
              const prog = flashcardProgress[deck.deckKey] || {};
              const studied = prog.correctCount || 0;
              const total = deck.totalCards || 0;
              const pct = total > 0 ? Math.round((studied / total) * 100) : 0;

              return (
                <div
                  key={`deck-${deck.deckKey || (deck as any).deck_key || deck.id || deck.title}`}
                  onClick={() => {
                    if (isTrialLocked) {
                      window.dispatchEvent(new CustomEvent("aula:trial-lock"));
                      return;
                    }
                    const deckKey = deck.deckKey || (deck as any).deck_key || "";
                    setSelectedDeckKey(deckKey);
                    setPhase("study");
                    void loadDeck(deckKey);
                  }}
                  className={`group rounded-3xl bg-white border border-slate-200/90 shadow-sm transition-all duration-300 overflow-hidden flex flex-col cursor-pointer ${isTrialLocked ? "opacity-75 hover:shadow-lg" : "hover:shadow-xl hover:-translate-y-0.5"}`}
                >
                  <div
                    className={`relative h-24 bg-gradient-to-br ${areaGradients[color]} p-5 flex items-start justify-between`}
                  >
                    <div className="w-12 h-12 rounded-2xl bg-white/20 backdrop-blur-sm text-white flex items-center justify-center shadow-inner">
                      <Layers className="w-6 h-6" />
                    </div>
                    <span className="text-[10px] font-bold px-2.5 py-1 rounded-full bg-white/90 backdrop-blur-sm text-slate-700">
                      {isTrialLocked ? <><Lock className="w-3 h-3 inline mr-1" />Bloqueado</> : `${total} tarjetas`}
                    </span>
                  </div>
                  <div className="p-5 pt-8 flex flex-col flex-1 space-y-3">
                    <h3 className="text-base font-extrabold text-slate-900 leading-snug">
                      {deck.title}
                    </h3>
                    <p className="text-xs text-slate-500 leading-relaxed">
                      {deck.description || "Sin descripción"}
                    </p>
                    <div className="space-y-1.5">
                      <div className="h-2 rounded-full bg-slate-100 overflow-hidden">
                        <div
                          className="h-full rounded-full bg-amber-400 transition-all duration-700"
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                      <div className="flex justify-between text-[10px] font-semibold text-slate-400">
                        <span>Progreso: {studied} / {total}</span>
                        <span>{pct}%</span>
                      </div>
                    </div>
                    <button
                      className={`w-full py-2.5 rounded-xl ${areaBtnColors[color]} text-white text-xs font-bold flex items-center justify-center gap-1.5 mt-auto`}
                    >
                      {isTrialLocked ? <><Lock className="w-3.5 h-3.5" /> Activar para ver</> : <><Play className="w-3.5 h-3.5 fill-current" /> Comenzar repaso</>}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    );
  }

  // ─── ESTUDIO ─────────────────────────────────────────────────────────────
  if (phase === "study") {
    if (studyError) {
      return (
        <div className="max-w-2xl mx-auto py-16 text-center space-y-4">
          <div className="mx-auto w-12 h-12 rounded-full bg-rose-50 border border-rose-200 text-rose-600 flex items-center justify-center"><XCircle className="w-6 h-6" /></div>
          <div><p className="text-sm font-extrabold text-slate-800">No se pudo cargar el repaso</p><p className="text-xs text-slate-500 mt-1">{studyError}</p></div>
          <div className="flex justify-center gap-2">
            <button onClick={() => { setStudyError(""); setPhase("decks"); }} className="px-4 py-2 rounded-xl bg-slate-100 text-slate-700 text-xs font-bold">Volver a mazos</button>
            <button onClick={() => { setStudyError(""); setPhase("decks"); setTimeout(() => setPhase("study"), 0); }} className="px-4 py-2 rounded-xl bg-amber-500 text-white text-xs font-bold">Reintentar</button>
          </div>
        </div>
      );
    }
    if (studyLoading || studyCards.length === 0) {
      return (
        <div className="max-w-2xl mx-auto py-16 text-center">
          <Loader2 className="w-8 h-8 animate-spin text-amber-400 mx-auto mb-3" />
          <p className="text-sm font-semibold text-amber-700">Cargando flashcards…</p>
        </div>
      );
    }

    const card = studyCards[currentIndex];
    const total = studyCards.length;
    const progress = Math.round(((currentIndex + 1) / total) * 100);

    const borderColor = !showResult
      ? "border-slate-200"
      : isCorrect
      ? "border-emerald-500"
      : "border-rose-500";
    const shadowColor = !showResult
      ? "shadow-sm"
      : isCorrect
      ? "shadow-emerald-500/20 shadow-lg"
      : "shadow-rose-500/20 shadow-lg";

    return (
      <div className="max-w-3xl mx-auto pb-12 space-y-5">
        {/* Barra superior */}
        <div className="flex items-center justify-between gap-3 flex-wrap">
          <button
            onClick={() => { setSelectedDeckKey(null); setPhase("decks"); }}
            className="text-xs font-bold text-slate-500 hover:text-amber-700 flex items-center gap-1.5"
          >
            <ArrowLeft className="w-4 h-4" /> Volver a mazos
          </button>
          <div className="text-center">
            <p className="text-sm font-extrabold text-slate-900">{studyDeck?.title || "Flashcards"}</p>
            <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-50 text-amber-700 border border-amber-200">
              Tarjeta {currentIndex + 1} de {total}
            </span>
          </div>
          <div className="flex items-center gap-2 px-3 py-2 rounded-xl bg-slate-900 text-white text-sm font-extrabold tabular-nums">
            <Clock className="w-4 h-4 text-amber-300" />
            {fmtTime(elapsed)}
          </div>
        </div>

        {/* Barra de progreso */}
        <div className="space-y-1">
          <div className="h-2 rounded-full bg-slate-100 overflow-hidden">
            <div
              className="h-full rounded-full bg-gradient-to-r from-amber-500 to-orange-400 transition-all duration-300"
              style={{ width: `${progress}%` }}
            />
          </div>
          <div className="flex justify-between text-[11px] font-semibold text-slate-400">
            <span className="flex items-center gap-1">
              <CheckCircle className="w-3 h-3" /> {correctCount} correctas
            </span>
            <span className="flex items-center gap-1">
              <XCircle className="w-3 h-3" /> {incorrectCount} incorrectas
            </span>
          </div>
        </div>

        {/* FLASHCARD */}
        <div
          key={currentIndex}
          className={`rounded-3xl border-2 transition-all duration-500 bg-white ${borderColor} ${shadowColor}`}
        >
          <div className="p-6 md:p-8 space-y-6">
            {/* Indicador de resultado en esquina */}
            {showResult && (
              <div
                className={`flex items-center gap-2 text-sm font-extrabold ${
                  isCorrect ? "text-emerald-700" : "text-rose-700"
                }`}
              >
                {isCorrect ? (
                  <CheckCircle className="w-5 h-5" />
                ) : (
                  <XCircle className="w-5 h-5" />
                )}
                {isCorrect ? "¡CORRECTO!" : "INCORRECTO"}
              </div>
            )}

            {/* Imagen */}
            {card.imageUrl && (
              <div
                className={`rounded-2xl overflow-hidden bg-slate-50 border-2 transition-all duration-500 ${
                  !showResult
                    ? "border-slate-100"
                    : isCorrect
                    ? "border-emerald-400 shadow-md shadow-emerald-500/15"
                    : "border-rose-400 shadow-md shadow-rose-500/15"
                }`}
              >
                <img
                  src={card.imageUrl}
                  alt={card.imageAlt || "Imagen de la flashcard"}
                  style={{
                    width: card.imageWidth ? `${card.imageWidth}px` : "100%",
                    maxWidth: "100%",
                    height: card.imageHeight ? `${card.imageHeight}px` : "auto",
                    objectFit: card.imageFit || "contain",
                  }}
                  className="mx-auto block"
                  onError={(e) => {
                    (e.target as HTMLImageElement).style.display = "none";
                  }}
                />
              </div>
            )}

            {/* Pregunta */}
            <div>
              <span className="text-[10px] font-bold uppercase tracking-wider text-amber-600">
                Pregunta
              </span>
              <h3 className="text-lg sm:text-xl font-extrabold text-slate-900 leading-snug mt-1">
                {card.question}
              </h3>
            </div>

            {/* Respuesta / Input */}
            <div className="pt-4 border-t border-slate-200">
              {!showResult ? (
                <form onSubmit={handleAnswer} className="space-y-3">
                  <label className="text-xs font-bold text-slate-500 block">
                    Escribe tu respuesta
                  </label>
                  <textarea
                    value={userAnswer}
                    onChange={(e) => setUserAnswer(e.target.value)}
                    placeholder="Escribe aquí tu respuesta…"
                    rows={2}
                    className="w-full px-4 py-3 rounded-xl bg-white border border-slate-200 text-base font-medium resize-none focus:outline-none focus:ring-2 focus:ring-amber-400/30 focus:border-amber-400"
                    autoFocus
                    autoComplete="off"
                  />
                  <button
                    type="submit"
                    disabled={!userAnswer.trim()}
                    className="w-full py-3 rounded-xl bg-amber-500 hover:bg-amber-600 text-white font-bold text-sm flex items-center justify-center gap-2 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    <CheckCircle className="w-4 h-4" /> Comprobar respuesta
                  </button>
                </form>
              ) : (
                <div className="space-y-4">
                  {/* Resultado visual */}
                  <div
                    className={`rounded-2xl p-4 space-y-3 border-2 ${
                      isCorrect
                        ? "bg-emerald-50 border-emerald-200"
                        : "bg-rose-50 border-rose-200"
                    }`}
                  >
                    {/* Respuestas comparadas */}
                    <div className="grid grid-cols-2 gap-3 text-xs">
                      <div className="rounded-xl bg-white p-3 border border-slate-100">
                        <p className="font-bold text-slate-400 mb-1">Tu respuesta</p>
                        <p className="font-semibold text-slate-700">{userAnswer || "(vacío)"}</p>
                      </div>
                      <div className="rounded-xl bg-white p-3 border border-slate-100">
                        <p className="font-bold text-slate-400 mb-1">Respuesta correcta</p>
                        <p className="font-semibold text-emerald-700">{card.correctAnswer}</p>
                      </div>
                    </div>

                    {/* Explicación */}
                    {card.explanation && (
                      <div className="rounded-xl bg-white p-3 border border-slate-100">
                        <p className="text-xs font-bold text-slate-400 flex items-center gap-1 mb-1">
                          <MessageSquare className="w-3 h-3" />
                          {isCorrect ? "💡 Retroalimentación" : "💡 ¿Por qué?"}
                        </p>
                        <p className="text-sm text-slate-600 leading-relaxed">
                          {card.explanation}
                        </p>
                      </div>
                    )}
                  </div>

                  {/* Botón siguiente */}
                  <button
                    onClick={nextCard}
                    className="w-full py-3 rounded-xl bg-amber-500 hover:bg-amber-600 text-white font-bold text-sm flex items-center justify-center gap-2 transition-colors"
                  >
                    {currentIndex + 1 < total ? (
                      <>
                        Siguiente flashcard <ChevronRight className="w-4 h-4" />
                      </>
                    ) : (
                      <>
                        Ver resultados <Trophy className="w-4 h-4" />
                      </>
                    )}
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    );
  }

  // ─── RESULTADOS ──────────────────────────────────────────────────────────
  if (phase === "results") {
    const total = studyCards.length;
    const pct = total > 0 ? Math.round((correctCount / total) * 100) : 0;

    const motivational =
      pct === 100
        ? "🏆 ¡Perfecto! Dominaste todas las tarjetas."
        : pct >= 80
        ? "🔥 ¡Muy bien! Sigue así."
        : pct >= 60
        ? "💪 ¡Buen trabajo! Continúa reforzando."
        : "📚 Repasa el mazo y vuelve a intentarlo.";

    return (
      <div className="max-w-2xl mx-auto pb-12 space-y-6">
        {/* Tarjeta principal de resultado */}
        <div className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-slate-900 via-slate-850 to-amber-950 p-8 text-white shadow-xl">
          <div className="absolute top-0 right-0 -mt-16 -mr-16 w-64 h-64 bg-amber-500/10 rounded-full blur-2xl pointer-events-none" />
          <div className="relative z-10 space-y-5 text-center">
            <div className="mx-auto w-20 h-20 rounded-full bg-white/10 backdrop-blur-sm flex items-center justify-center">
              <Trophy className="w-10 h-10 text-amber-300" />
            </div>
            <div>
              <p className="text-[10px] uppercase tracking-widest text-amber-300 font-bold mb-1">
                🎉 Repaso completado
              </p>
              <h2 className="text-2xl font-extrabold">{studyDeck?.title || "Flashcards"}</h2>
            </div>
            <div className="flex items-center justify-center gap-8">
              <div className="text-center">
                <p className="text-4xl font-black">{pct}%</p>
                <p className="text-[10px] font-bold text-slate-300 uppercase tracking-wider mt-1">Precisión</p>
              </div>
              <div className="w-px h-12 bg-white/15" />
              <div className="text-center">
                <p className="text-4xl font-black text-emerald-300">{correctCount}</p>
                <p className="text-[10px] font-bold text-slate-300 uppercase tracking-wider mt-1">Correctas</p>
              </div>
              <div className="w-px h-12 bg-white/15" />
              <div className="text-center">
                <p className="text-4xl font-black text-rose-300">{incorrectCount}</p>
                <p className="text-[10px] font-bold text-slate-300 uppercase tracking-wider mt-1">Incorrectas</p>
              </div>
            </div>
            <p className="text-sm text-amber-200 font-bold">{motivational}</p>
            <div className="flex items-center justify-center gap-2 text-xs text-slate-300">
              <Clock className="w-4 h-4" /> Tiempo:{" "}
              <span className="font-extrabold text-white">{fmtTime(elapsed)}</span>
            </div>
            <div className="h-2 rounded-full bg-white/20 overflow-hidden">
              <div
                className={`h-full rounded-full transition-all duration-700 ${
                  pct >= 70 ? "bg-emerald-400" : pct >= 40 ? "bg-amber-400" : "bg-rose-400"
                }`}
                style={{ width: `${pct}%` }}
              />
            </div>
            <div className="flex items-center justify-center gap-3 pt-2 flex-wrap">
              <button
                onClick={restartStudy}
                className="px-5 py-2.5 rounded-xl bg-white text-slate-900 text-xs font-bold flex items-center gap-1.5 hover:bg-slate-100 transition-colors"
              >
                <RotateCcw className="w-4 h-4" /> Repetir repaso
              </button>
              <button
                onClick={() => { setSelectedDeckKey(null); setPhase("decks"); }}
                className="px-5 py-2.5 rounded-xl bg-black/25 text-white text-xs font-bold flex items-center gap-1.5 hover:bg-black/35 transition-colors"
              >
                Volver a mazos
              </button>
            </div>
          </div>
        </div>

        {/* Detalle por tarjeta */}
        <div className="rounded-3xl bg-white border border-slate-200 shadow-sm p-6 space-y-4">
          <h3 className="text-lg font-extrabold text-slate-900">Detalle por tarjeta</h3>
          <div className="space-y-3 max-h-96 overflow-y-auto">
            {cardResults.map((r, i) => (
              <div
                key={`result-${r.card.id || i}-${i}`}
                className={`rounded-xl border p-3 space-y-1 ${
                  r.isCorrect ? "border-emerald-200 bg-emerald-50" : "border-rose-200 bg-rose-50"
                }`}
              >
                <div className="flex items-start gap-2">
                  {r.isCorrect ? (
                    <CheckCircle className="w-4 h-4 text-emerald-600 mt-0.5 shrink-0" />
                  ) : (
                    <XCircle className="w-4 h-4 text-rose-600 mt-0.5 shrink-0" />
                  )}
                  <p className="text-xs font-semibold text-slate-800 leading-snug line-clamp-2">
                    {i + 1}. {r.card.question}
                  </p>
                </div>
                {!r.isCorrect && (
                  <div className="grid grid-cols-2 gap-2 text-[10px] pl-6">
                    <div>
                      <span className="font-bold text-slate-400">Tu respuesta: </span>
                      <span className="text-rose-700">{r.userAnswer || "(vacío)"}</span>
                    </div>
                    <div>
                      <span className="font-bold text-slate-400">Correcta: </span>
                      <span className="text-emerald-700">{r.card.correctAnswer}</span>
                    </div>
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      </div>
    );
  }

  return null;
};
