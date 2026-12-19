import React, { useEffect, useState, useRef, useCallback } from "react";
import {
  Activity, ShieldCheck, Pill, BookOpen, Star, FlaskConical, Building2,
  HeartPulse, Scale, ArrowLeft, ChevronRight, Clock, Check, X, Trophy,
  RotateCcw, BarChart3, Sparkles, Play, AlertTriangle, Lock,
} from "lucide-react";
import { api } from "../lib/api";

const AREAS = [
  "Salud Pública",
  "Gestión de Servicios de Salud",
  "Cuidado Integral de la Salud",
  "Ética e Interculturalidad",
  "Investigación",
];

const areaIconMap: Record<string, any> = {
  "Salud Pública": Activity,
  "Gestión de Servicios de Salud": Building2,
  "Cuidado Integral de la Salud": HeartPulse,
  "Ética e Interculturalidad": Scale,
  "Investigación": FlaskConical,
};

const areaColorMap: Record<string, { grad: string; btn: string; chip: string; glow: string }> = {
  emerald: { grad: "from-emerald-600 via-emerald-500 to-teal-400", btn: "bg-emerald-600 hover:bg-emerald-700", chip: "text-emerald-700", glow: "bg-emerald-500/15" },
  indigo: { grad: "from-indigo-600 via-indigo-500 to-violet-400", btn: "bg-indigo-600 hover:bg-indigo-700", chip: "text-indigo-700", glow: "bg-indigo-500/15" },
  blue: { grad: "from-blue-600 via-blue-500 to-sky-400", btn: "bg-blue-600 hover:bg-blue-700", chip: "text-blue-700", glow: "bg-blue-500/15" },
  rose: { grad: "from-rose-600 via-rose-500 to-pink-400", btn: "bg-rose-600 hover:bg-rose-700", chip: "text-rose-700", glow: "bg-rose-500/15" },
  amber: { grad: "from-amber-500 via-amber-400 to-orange-400", btn: "bg-amber-500 hover:bg-amber-600", chip: "text-amber-700", glow: "bg-amber-500/15" },
};

const areaColorByArea: Record<string, string> = {
  "Salud Pública": "emerald",
  "Gestión de Servicios de Salud": "indigo",
  "Cuidado Integral de la Salud": "blue",
  "Ética e Interculturalidad": "rose",
  "Investigación": "amber",
};

const TIME_PER_QUESTION = 80;
const QUESTIONS_PER_ATTEMPT = 10;

type ViewMode = "areas" | "topics" | "start" | "play" | "results" | "history";

interface AttemptState {
  attemptId: string;
  topicName: string;
  thematicArea: string;
  totalQuestions: number;
  questions: any[];
  currentIndex: number;
  selectedAnswer: string | null;
  showFeedback: boolean;
  lastResult: any;
  correctCount: number;
  incorrectCount: number;
  timedOutCount: number;
  finished: boolean;
}

export const ClinicalCasesPlayer: React.FC = () => {
  const [viewMode, setViewMode] = useState<ViewMode>("areas");
  const [topics, setTopics] = useState<any[]>([]);
  const [selectedArea, setSelectedArea] = useState<string | null>(null);
  const [selectedTopicId, setSelectedTopicId] = useState<string | null>(null);
  const [topicStats, setTopicStats] = useState<any>(null);
  const [loading, setLoading] = useState(false);
  const [startError, setStartError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState<AttemptState | null>(null);
  const [result, setResult] = useState<any>(null);
  const [history, setHistory] = useState<any[]>([]);

  // Timer
  const [secondsLeft, setSecondsLeft] = useState(TIME_PER_QUESTION);
  const endRef = useRef<number>(0);
  const [tick, setTick] = useState(0);
  const questionStartTime = useRef<number>(0);
  const autoAdvanceTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const loadTopics = useCallback(async () => {
    try {
      const res = await api.getClinicalTopics();
      setTopics(res.topics || []);
    } catch { /* ignore */ }
  }, []);

  useEffect(() => { loadTopics(); }, [loadTopics]);

  const topicsForArea = selectedArea
    ? topics.filter(t => t.thematicArea === selectedArea)
    : [];

  const handleSelectArea = (area: string) => {
    setSelectedArea(area);
    setViewMode("topics");
  };

  const handleSelectTopic = async (topicId: string) => {
    const topic = topics.find((item) => item.id === topicId);
    if (topic?.trialLocked) {
      window.dispatchEvent(new CustomEvent("aula:trial-lock"));
      return;
    }
    setSelectedTopicId(topicId);
    setLoading(true);
    try {
      const res = await api.getClinicalStats(topicId);
      setTopicStats(res.stats || null);
    } catch { setTopicStats(null); }
    setLoading(false);
    setViewMode("start");
  };

  const handleStartAttempt = async () => {
    if (!selectedTopicId) return;
    setLoading(true);
    try {
      const res = await api.startClinicalAttempt(selectedTopicId);
      if ((res as any).error) { setStartError((res as any).error); setLoading(false); return; }
      setAttempt({
        attemptId: res.attemptId,
        topicName: res.topicName,
        thematicArea: res.thematicArea,
        totalQuestions: res.totalQuestions,
        questions: res.questions,
        currentIndex: 0,
        selectedAnswer: null,
        showFeedback: false,
        lastResult: null,
        correctCount: 0,
        incorrectCount: 0,
        timedOutCount: 0,
        finished: false,
      });
      setSecondsLeft(TIME_PER_QUESTION);
      questionStartTime.current = Date.now();
      endRef.current = Date.now() + TIME_PER_QUESTION * 1000;
      setTick(0);
      setViewMode("play");
    } catch { setStartError("Error al iniciar el caso clínico. Inténtalo de nuevo."); }
    setLoading(false);
  };

  // Timer tick (250ms)
  useEffect(() => {
    if (viewMode !== "play" || !attempt || attempt.showFeedback || attempt.finished) return;
    const iv = setInterval(() => setTick(t => t + 1), 250);
    return () => clearInterval(iv);
  }, [viewMode, attempt?.showFeedback, attempt?.finished, attempt?.currentIndex]);

  // Timer calc
  useEffect(() => {
    if (viewMode !== "play" || !attempt || attempt.showFeedback || attempt.finished) return;
    const remaining = Math.max(0, Math.ceil((endRef.current - Date.now()) / 1000));
    setSecondsLeft(remaining);
    if (remaining <= 0) {
      handleTimeUp();
    }
  }, [tick, viewMode, attempt?.showFeedback, attempt?.finished]);

  const handleTimeUp = useCallback(async () => {
    if (!attempt || attempt.showFeedback) return;
    const q = attempt.questions[attempt.currentIndex];
    const timeSpent = Math.round((Date.now() - questionStartTime.current) / 1000);
    try {
      const res = await api.answerClinicalQuestion({
        attemptId: attempt.attemptId,
        questionId: q.id,
        selectedAnswer: null,
        timeSpentSeconds: timeSpent,
      });
      setAttempt(prev => prev ? {
        ...prev,
        showFeedback: true,
        lastResult: res,
        incorrectCount: prev.incorrectCount + 1,
        timedOutCount: prev.timedOutCount + 1,
      } : null);
      autoAdvanceTimer.current = setTimeout(() => goNext(), 4000);
    } catch { /* ignore */ }
  }, [attempt]);

  const handleAnswer = async (answer: string) => {
    if (!attempt || attempt.showFeedback) return;
    const q = attempt.questions[attempt.currentIndex];
    const timeSpent = Math.round((Date.now() - questionStartTime.current) / 1000);
    try {
      const res = await api.answerClinicalQuestion({
        attemptId: attempt.attemptId,
        questionId: q.id,
        selectedAnswer: answer,
        timeSpentSeconds: timeSpent,
      });
      setAttempt(prev => prev ? {
        ...prev,
        showFeedback: true,
        lastResult: res,
        selectedAnswer: answer,
        correctCount: prev.correctCount + (res.isCorrect ? 1 : 0),
        incorrectCount: prev.incorrectCount + (res.isCorrect ? 0 : 1),
      } : null);
      autoAdvanceTimer.current = setTimeout(() => goNext(), 4000);
    } catch { /* ignore */ }
  };

  const goNext = useCallback(() => {
    if (!attempt) return;
    if (autoAdvanceTimer.current) { clearTimeout(autoAdvanceTimer.current); autoAdvanceTimer.current = null; }
    if (attempt.currentIndex < attempt.totalQuestions - 1) {
      setAttempt(prev => prev ? {
        ...prev,
        currentIndex: prev.currentIndex + 1,
        selectedAnswer: null,
        showFeedback: false,
        lastResult: null,
      } : null);
      setSecondsLeft(TIME_PER_QUESTION);
      questionStartTime.current = Date.now();
      endRef.current = Date.now() + TIME_PER_QUESTION * 1000;
      setTick(0);
    } else {
      finishAttempt();
    }
  }, [attempt]);

  const finishAttempt = async () => {
    if (!attempt) return;
    try {
      const res = await api.finishClinicalAttempt(attempt.attemptId);
      setResult({
        ...res,
        topicName: attempt.topicName,
        thematicArea: attempt.thematicArea,
        correctCount: attempt.correctCount,
        incorrectCount: attempt.incorrectCount + (attempt.showFeedback && attempt.lastResult && !attempt.lastResult.isCorrect ? 0 : 0),
        timedOutCount: attempt.timedOutCount,
        totalQuestions: attempt.totalQuestions,
      });
      setViewMode("results");
    } catch { /* ignore */ }
  };

  const handleBackToAreas = () => {
    setViewMode("areas");
    setSelectedArea(null);
    setSelectedTopicId(null);
    setTopicStats(null);
    setAttempt(null);
    setResult(null);
  };

  const handleBackToTopics = () => {
    setViewMode("topics");
    setSelectedTopicId(null);
    setTopicStats(null);
    setAttempt(null);
  };

  const handleViewHistory = async () => {
    try {
      const res = await api.getClinicalHistory();
      setHistory(res.history || []);
    } catch { setHistory([]); }
    setViewMode("history");
  };

  const handleRestart = () => {
    setAttempt(null);
    setResult(null);
    setViewMode("start");
  };

  const handleBackToStart = () => {
    setAttempt(null);
    setResult(null);
    setViewMode("start");
  };

  // Cleanup
  useEffect(() => {
    return () => { if (autoAdvanceTimer.current) clearTimeout(autoAdvanceTimer.current); };
  }, []);

  // ==================== ÁREAS ====================
  if (viewMode === "areas") {
    return (
      <div className="space-y-8 max-w-7xl mx-auto pb-12">
        <div className="relative overflow-hidden rounded-3xl bg-gradient-to-r from-slate-900 via-slate-850 to-rose-950 p-6 md:p-8 text-white border border-slate-800 shadow-xl">
          <div className="absolute top-0 right-0 -mt-12 -mr-12 w-80 h-80 bg-rose-500/10 rounded-full blur-3xl pointer-events-none"></div>
          <div className="relative z-10 flex flex-col md:flex-row md:items-end justify-between gap-6">
            <div className="space-y-2 max-w-2xl">
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-rose-500/20 border border-rose-500/30 text-rose-300 text-xs font-semibold">
                <AlertTriangle className="w-3.5 h-3.5" />
                Razonamiento Clínico
              </div>
              <h1 className="text-2xl sm:text-3xl font-extrabold text-white tracking-tight">Casos Clínicos</h1>
              <p className="text-slate-300 text-sm leading-relaxed">
                Practica con preguntas de razonamiento clínico organizadas por área y tema. 10 preguntas por intento, 80 segundos cada una.
              </p>
            </div>
            <button onClick={handleViewHistory} className="px-4 py-2.5 rounded-xl bg-white/10 border border-white/15 text-white text-xs font-bold hover:bg-white/20 transition-colors cursor-pointer flex items-center gap-1.5">
              <BarChart3 className="w-4 h-4" /> Mi historial
            </button>
          </div>
        </div>

        <div>
          <h2 className="text-xl font-extrabold text-slate-900 tracking-tight mb-4">Selecciona un área temática</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {AREAS.map((areaName) => {
              const colorKey = areaColorByArea[areaName] || "emerald";
              const color = areaColorMap[colorKey] || areaColorMap.emerald;
              const AreaIcon = areaIconMap[areaName] || BookOpen;
              const topicCount = topics.filter(t => t.thematicArea === areaName).length;
              return (
                <div key={areaName} onClick={() => handleSelectArea(areaName)}
                  className="group rounded-3xl bg-white border border-slate-200/90 shadow-sm hover:shadow-xl hover:-translate-y-0.5 transition-all duration-300 overflow-hidden flex flex-col cursor-pointer">
                  <div className={`relative h-24 bg-gradient-to-br ${color.grad} p-5 flex items-start justify-between`}>
                    <div className={`absolute top-0 right-0 -mt-10 -mr-10 w-32 h-32 ${color.glow} rounded-full blur-2xl pointer-events-none`}></div>
                    <div className="w-12 h-12 rounded-2xl bg-white/20 backdrop-blur-sm text-white flex items-center justify-center shadow-inner">
                      <AreaIcon className="w-6 h-6" />
                    </div>
                    <span className="text-[10px] font-bold px-2.5 py-1 rounded-full bg-white/90 backdrop-blur-sm text-slate-700">
                      {topicCount} {topicCount === 1 ? "tema" : "temas"}
                    </span>
                  </div>
                  <div className="p-5 pt-8 flex flex-col flex-1 space-y-3">
                    <h3 className="text-base font-extrabold text-slate-900 leading-snug">{areaName}</h3>
                    <button className={`w-full py-2.5 rounded-xl ${color.btn} text-white text-xs font-bold flex items-center justify-center gap-1.5 transition-colors cursor-pointer mt-auto`}>
                      Ver temas <ChevronRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    );
  }

  // ==================== TEMAS ====================
  if (viewMode === "topics" && selectedArea) {
    const colorKey = areaColorByArea[selectedArea] || "emerald";
    const color = areaColorMap[colorKey] || areaColorMap.emerald;
    return (
      <div className="space-y-8 max-w-7xl mx-auto pb-12">
        <div className="flex items-center justify-between gap-4 pb-2 border-b border-slate-200">
          <div className="flex items-center gap-3">
            <button onClick={handleBackToAreas} className="p-2 rounded-xl border border-slate-200 hover:bg-slate-100 text-slate-700 transition-colors">
              <ArrowLeft className="w-4 h-4" />
            </button>
            <div>
              <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-rose-100 text-rose-800">Casos Clínicos</span>
              <h1 className="text-xl sm:text-2xl font-extrabold text-slate-900 tracking-tight mt-0.5">{selectedArea}</h1>
            </div>
          </div>
          <span className={`text-xs font-bold px-3 py-1.5 rounded-full ${color.chip} bg-slate-50 border border-slate-200`}>
            {topicsForArea.length} {topicsForArea.length === 1 ? "tema" : "temas"}
          </span>
        </div>

        {topicsForArea.length === 0 ? (
          <div className="text-center py-16">
            <BookOpen className="w-12 h-12 text-slate-300 mx-auto mb-3" />
            <p className="text-sm font-bold text-slate-500">Todavía no hay temas disponibles en esta área.</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {topicsForArea.map((topic) => {
              const isTrialLocked = Boolean(topic.trialLocked);
              return (
              <div key={topic.id} onClick={() => handleSelectTopic(topic.id)}
                className={`group rounded-3xl bg-white border border-slate-200/90 shadow-sm transition-all duration-300 overflow-hidden flex flex-col cursor-pointer ${isTrialLocked ? "opacity-75 hover:shadow-lg" : "hover:shadow-xl hover:-translate-y-0.5"}`}>
                <div className={`relative h-24 bg-gradient-to-br ${color.grad} p-5 flex items-start justify-between`}>
                  <div className={`absolute top-0 right-0 -mt-10 -mr-10 w-32 h-32 ${color.glow} rounded-full blur-2xl pointer-events-none`}></div>
                  <div className="w-12 h-12 rounded-2xl bg-white/20 backdrop-blur-sm text-white flex items-center justify-center shadow-inner">
                    <BookOpen className="w-6 h-6" />
                  </div>
                  <span className="text-[10px] font-bold px-2.5 py-1 rounded-full bg-white/90 backdrop-blur-sm text-slate-700">
                    {isTrialLocked ? <><Lock className="w-3 h-3 inline mr-1" />Bloqueado</> : `${topic.questionCount || 0} preguntas`}
                  </span>
                </div>
                <div className="p-5 pt-8 flex flex-col flex-1 space-y-3">
                  <h3 className="text-base font-extrabold text-slate-900 leading-snug">{topic.name}</h3>
                  {topic.description && <p className="text-xs text-slate-500 leading-relaxed line-clamp-2">{topic.description}</p>}
                  <button className={`w-full py-2.5 rounded-xl ${color.btn} text-white text-xs font-bold flex items-center justify-center gap-1.5 transition-colors cursor-pointer mt-auto`}>
                    {isTrialLocked ? <><Lock className="w-3.5 h-3.5" /> Activar para ver</> : <>Seleccionar <ChevronRight className="w-3.5 h-3.5" /></>}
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

  // ==================== INICIO DEL TEMA ====================
  if (viewMode === "start" && selectedTopicId) {
    const topic = topics.find(t => t.id === selectedTopicId);
    return (
      <div className="max-w-2xl mx-auto pb-12 space-y-6">
        <div className="flex items-center gap-3 pb-2 border-b border-slate-200">
          <button onClick={handleBackToTopics} className="p-2 rounded-xl border border-slate-200 hover:bg-slate-100 text-slate-700 transition-colors">
            <ArrowLeft className="w-4 h-4" />
          </button>
          <div>
            <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-rose-100 text-rose-800">{selectedArea}</span>
            <h1 className="text-xl sm:text-2xl font-extrabold text-slate-900 tracking-tight mt-0.5">{topic?.name || "Tema"}</h1>
          </div>
        </div>

        <div className="rounded-3xl bg-white border border-slate-200/90 shadow-sm p-6 space-y-6">
          {topic?.description && <p className="text-sm text-slate-600">{topic.description}</p>}

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="rounded-xl bg-slate-50 border border-slate-100 p-3 text-center">
              <p className="text-2xl font-extrabold text-slate-900">{topicStats?.totalQuestions || topic?.questionCount || 0}</p>
              <p className="text-[10px] font-bold text-slate-400 uppercase">Total</p>
            </div>
            <div className="rounded-xl bg-emerald-50 border border-emerald-100 p-3 text-center">
              <p className="text-2xl font-extrabold text-emerald-700">{topicStats?.availableQuestions || 0}</p>
              <p className="text-[10px] font-bold text-emerald-600 uppercase">Disponibles</p>
            </div>
            <div className="rounded-xl bg-blue-50 border border-blue-100 p-3 text-center">
              <p className="text-2xl font-extrabold text-blue-700">{topicStats?.attempts || 0}</p>
              <p className="text-[10px] font-bold text-blue-600 uppercase">Intentos</p>
            </div>
            <div className="rounded-xl bg-amber-50 border border-amber-100 p-3 text-center">
              <p className="text-2xl font-extrabold text-amber-700">{topicStats?.bestScore || 0}%</p>
              <p className="text-[10px] font-bold text-amber-600 uppercase">Mejor</p>
            </div>
          </div>

          {topicStats?.availableQuestions === 0 && topicStats?.totalQuestions > 0 && (
            <div className="rounded-xl bg-amber-50 border border-amber-200 p-4 flex items-start gap-3">
              <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
              <div>
                <p className="text-sm font-bold text-amber-800">Has completado todas las preguntas de este tema.</p>
                <p className="text-xs text-amber-600 mt-1">Se reiniciará el banco de preguntas para un nuevo ciclo.</p>
              </div>
            </div>
          )}

          {startError && (
            <div className="rounded-xl bg-rose-50 border border-rose-200 px-4 py-3 text-sm font-semibold text-rose-700">
              {startError}
            </div>
          )}

          <button onClick={() => { setStartError(null); handleStartAttempt(); }} disabled={loading || (topicStats?.availableQuestions === 0 && topicStats?.totalQuestions > 0 && topicStats?.attempts > 0)}
            className="w-full py-3 rounded-xl bg-rose-600 hover:bg-rose-700 disabled:opacity-50 disabled:cursor-not-allowed text-white text-sm font-extrabold flex items-center justify-center gap-2 transition-colors cursor-pointer">
            {loading ? (
              <span className="animate-pulse">Cargando...</span>
            ) : (
              <>
                <Play className="w-5 h-5 fill-current" />
                {topicStats?.attempts > 0 ? "Iniciar nuevo intento" : "Iniciar caso clínico"}
              </>
            )}
          </button>
        </div>
      </div>
    );
  }

  // ==================== RESULTADOS ====================
  if (viewMode === "results" && result) {
    return (
      <div className="max-w-2xl mx-auto pb-12 space-y-6">
        <div className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-rose-600 to-pink-500 p-8 text-white text-center shadow-xl">
          <div className="absolute top-0 right-0 -mt-16 -mr-16 w-64 h-64 bg-white/10 rounded-full blur-2xl pointer-events-none"></div>
          <div className="relative z-10 space-y-4">
            <div className="mx-auto w-20 h-20 rounded-full bg-white/20 backdrop-blur-sm flex items-center justify-center">
              <Trophy className="w-10 h-10 text-amber-300" />
            </div>
            <div>
              <h2 className="text-2xl font-extrabold tracking-tight">Caso Clínico Completado</h2>
              <p className="text-rose-50 text-sm mt-1">{result.topicName}</p>
              <p className="text-rose-50/70 text-xs">{result.thematicArea}</p>
            </div>
            <div className="grid grid-cols-4 gap-3">
              <div className="rounded-2xl bg-white/15 backdrop-blur-sm p-3">
                <p className="text-2xl font-extrabold">{result.totalQuestions}</p>
                <p className="text-[10px] font-bold text-rose-50 uppercase tracking-wider">Preguntas</p>
              </div>
              <div className="rounded-2xl bg-white/15 backdrop-blur-sm p-3">
                <p className="text-2xl font-extrabold text-emerald-200">{result.correctAnswers}</p>
                <p className="text-[10px] font-bold text-rose-50 uppercase tracking-wider">Correctas</p>
              </div>
              <div className="rounded-2xl bg-white/15 backdrop-blur-sm p-3">
                <p className="text-2xl font-extrabold text-rose-200">{result.incorrectAnswers}</p>
                <p className="text-[10px] font-bold text-rose-50 uppercase tracking-wider">Incorrectas</p>
              </div>
              <div className="rounded-2xl bg-white/15 backdrop-blur-sm p-3">
                <p className="text-2xl font-extrabold text-amber-200">{result.score}%</p>
                <p className="text-[10px] font-bold text-rose-50 uppercase tracking-wider">Puntaje</p>
              </div>
            </div>
            <div className="flex items-center justify-center gap-2 text-xs text-rose-100">
              <Clock className="w-4 h-4" /> Tiempo: {Math.floor(result.durationSeconds / 60)}:{String(result.durationSeconds % 60).padStart(2, "0")}
              {result.timedOutCount > 0 && <span className="ml-2 text-amber-200">· {result.timedOutCount} por tiempo</span>}
            </div>
            <div className="flex items-center justify-center gap-2 pt-2 flex-wrap">
              <button onClick={handleRestart}
                className="px-5 py-2.5 rounded-xl bg-white text-rose-700 text-xs font-bold flex items-center gap-1.5 hover:bg-rose-50 cursor-pointer transition-colors">
                <RotateCcw className="w-4 h-4" /> Intentar de nuevo
              </button>
              <button onClick={handleBackToStart}
                className="px-5 py-2.5 rounded-xl bg-black/20 text-white text-xs font-bold flex items-center gap-1.5 hover:bg-black/30 cursor-pointer transition-colors">
                Volver al tema
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // ==================== HISTORIAL ====================
  if (viewMode === "history") {
    return (
      <div className="space-y-6 max-w-5xl mx-auto pb-12">
        <div className="flex items-center gap-3 pb-2 border-b border-slate-200">
          <button onClick={handleBackToAreas} className="p-2 rounded-xl border border-slate-200 hover:bg-slate-100 text-slate-700 transition-colors">
            <ArrowLeft className="w-4 h-4" />
          </button>
          <h1 className="text-xl sm:text-2xl font-extrabold text-slate-900 tracking-tight">Mi Historial de Casos Clínicos</h1>
        </div>

        {history.length === 0 ? (
          <div className="text-center py-16">
            <BarChart3 className="w-12 h-12 text-slate-300 mx-auto mb-3" />
            <p className="text-sm font-bold text-slate-500">Aún no tienes intentos registrados.</p>
          </div>
        ) : (
          <div className="space-y-2">
            {history.map((h) => (
              <div key={h.id} className="rounded-xl bg-white border border-slate-200 p-4 flex items-center justify-between gap-4">
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-extrabold text-slate-900 truncate">{h.topicName}</p>
                  <p className="text-xs text-slate-500">{h.thematicArea} · {h.careerName}</p>
                </div>
                <div className="flex items-center gap-4 text-xs shrink-0">
                  <div className="text-center">
                    <p className="font-extrabold text-emerald-700">{h.correctAnswers}</p>
                    <p className="text-[10px] text-slate-400">Correctas</p>
                  </div>
                  <div className="text-center">
                    <p className="font-extrabold text-rose-700">{h.incorrectAnswers}</p>
                    <p className="text-[10px] text-slate-400">Incorrectas</p>
                  </div>
                  <div className="text-center">
                    <p className="font-extrabold text-amber-700">{h.score}%</p>
                    <p className="text-[10px] text-slate-400">Puntaje</p>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    );
  }

  // ==================== JUGAR ====================
  if (viewMode === "play" && attempt) {
    const q = attempt.questions[attempt.currentIndex];
    if (!q) return null;
    const progressPct = Math.round(((attempt.currentIndex + 1) / attempt.totalQuestions) * 100);
    const timerColor = secondsLeft > 30 ? "text-emerald-600" : secondsLeft > 10 ? "text-amber-600" : "text-red-600";
    const timerBg = secondsLeft > 30 ? "bg-emerald-100" : secondsLeft > 10 ? "bg-amber-100" : "bg-red-100";
    const options = q.options || [];

    return (
      <div className="max-w-3xl mx-auto pb-12 space-y-6">
        {/* Top bar */}
        <div className="flex items-center justify-between gap-3 flex-wrap">
          <button onClick={handleBackToStart} className="text-xs font-bold text-slate-500 hover:text-rose-700 flex items-center gap-1.5 cursor-pointer">
            <ArrowLeft className="w-4 h-4" /> Salir
          </button>
          <div className="text-center">
            <p className="text-sm font-extrabold text-slate-900">{attempt.topicName}</p>
            <span className="text-[11px] text-slate-400">{attempt.thematicArea}</span>
          </div>
          <span className={`text-xs font-bold px-2.5 py-1 rounded-full flex items-center gap-1 ${timerBg} ${timerColor}`}>
            <Clock className="w-3 h-3" /> {secondsLeft}s
          </span>
        </div>

        {/* Progress */}
        <div className="space-y-1.5">
          <div className="h-2 rounded-full bg-slate-100 overflow-hidden">
            <div className="h-full rounded-full bg-gradient-to-r from-rose-500 to-pink-400 transition-all duration-300" style={{ width: `${progressPct}%` }} />
          </div>
          <div className="flex items-center justify-between text-[11px] font-semibold text-slate-400">
            <span>{attempt.currentIndex + 1} de {attempt.totalQuestions}</span>
            <span className="flex items-center gap-2">
              <span className="text-emerald-600">✓ {attempt.correctCount}</span>
              <span className="text-rose-600">✗ {attempt.incorrectCount}</span>
            </span>
          </div>
        </div>

        {/* Question */}
        <div className="rounded-3xl bg-white border border-slate-200 shadow-xl p-6 sm:p-8 space-y-6">
          <p className="text-lg sm:text-xl font-extrabold text-slate-900 leading-relaxed">{q.questionText}</p>

          <div className="space-y-3">
            {options.map((opt: string, i: number) => {
              const letter = String.fromCharCode(65 + i);
              const isSelected = attempt.selectedAnswer === opt || (attempt.showFeedback && attempt.lastResult?.correctAnswer === opt);
              const isCorrect = attempt.showFeedback && attempt.lastResult?.correctAnswer === opt;
              const isWrong = attempt.showFeedback && attempt.selectedAnswer === opt && !attempt.lastResult?.isCorrect;

              let optStyle = "bg-white border-slate-200 hover:border-slate-400 text-slate-700";
              if (isCorrect) optStyle = "bg-emerald-50 border-emerald-400 text-emerald-800";
              else if (isWrong) optStyle = "bg-red-50 border-red-400 text-red-800";
              else if (isSelected && !attempt.showFeedback) optStyle = "bg-rose-50 border-rose-400 text-rose-800";

              return (
                <button key={i} onClick={() => !attempt.showFeedback && handleAnswer(opt)} disabled={attempt.showFeedback}
                  className={`w-full text-left px-5 py-3.5 rounded-xl border-2 text-sm font-semibold transition-all cursor-pointer disabled:cursor-default ${optStyle}`}>
                  <span className="font-extrabold mr-2">{letter}.</span> {opt}
                  {isCorrect && <span className="ml-2 text-emerald-600">✓</span>}
                  {isWrong && <span className="ml-2 text-red-600">✗</span>}
                </button>
              );
            })}
          </div>

          {/* Feedback */}
          {attempt.showFeedback && attempt.lastResult && (
            <div className={`rounded-xl p-4 border ${attempt.lastResult.isCorrect ? "bg-emerald-50 border-emerald-200" : "bg-red-50 border-red-200"}`}>
              <p className={`text-sm font-extrabold ${attempt.lastResult.isCorrect ? "text-emerald-700" : "text-red-700"}`}>
                {attempt.lastResult.timedOut ? "⏰ Tiempo agotado" : attempt.lastResult.isCorrect ? "✓ Correcta" : "✗ Incorrecta"}
              </p>
              {!attempt.lastResult.isCorrect && (
                <p className="text-xs text-slate-600 mt-1">Respuesta correcta: <span className="font-bold">{attempt.lastResult.correctAnswer}</span></p>
              )}
              {attempt.lastResult.explanation && (
                <p className="text-xs text-slate-600 mt-2 leading-relaxed">{attempt.lastResult.explanation}</p>
              )}
              {attempt.lastResult.legalBasis && (
                <p className="text-[10px] text-slate-500 mt-1 italic">Base legal: {attempt.lastResult.legalBasis}</p>
              )}
            </div>
          )}
        </div>

        {/* Next button */}
        {attempt.showFeedback && (
          <div className="text-center">
            <button onClick={goNext}
              className="px-6 py-3 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-sm font-extrabold flex items-center gap-2 mx-auto cursor-pointer transition-colors">
              {attempt.currentIndex < attempt.totalQuestions - 1 ? (
                <>Siguiente <ChevronRight className="w-4 h-4" /></>
              ) : (
                <>Ver resultados <Trophy className="w-4 h-4" /></>
              )}
            </button>
            <p className="text-[10px] text-slate-400 mt-2">Avance automático en 4 segundos</p>
          </div>
        )}
      </div>
    );
  }

  return null;
};
