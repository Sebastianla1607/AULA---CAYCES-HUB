import React, { useEffect, useRef, useState } from "react";
import {
  Timer,
  CheckCircle2,
  XCircle,
  AlertTriangle,
  Clock,
  Target,
  ListChecks,
  RotateCcw,
  ArrowLeft,
  Eye,
  ChevronRight,
  Trophy,
  FileQuestion,
  BookOpen,
  CalendarDays,
  Layers,
} from "lucide-react";
import { Exam, Question, SimulacroResult, SimulacroInfo } from "../types";

interface SimulacroViewProps {
  exams?: Exam[];
  simulacro?: SimulacroInfo | null;
  onNavigateTab?: (tab: string) => void;
}

type Phase = "intro" | "exam" | "results";

interface SelectedSimulacro {
  id: string;
  title: string;
  dateLabel: string;
  typeLabel: string;
  sourceLabel: string;
  questions: Question[];
  perQuestionSeconds: number;
  totalQuestions: number;
  trialLocked?: boolean;
  opensLabel?: string | null;
  closedLabel?: string | null;
  number?: number;
  windowLabel?: string | null;
}

const fmtDate = (iso?: string | null) =>
  iso ? new Date(iso).toLocaleString("es-PE", { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }) : "";

interface ExamAttempt {
  questionId: string;
  userAnswer: string | null;
  correctAnswer: string;
  isCorrect: boolean;
  timeSpentSeconds: number;
  explanation: string;
  legalBasis: string;
  thematicArea: Question["thematicArea"];
  prompt: string;
}

const STORAGE_PREFIX = "aula_simulacro_attempts_";

function shuffle<T>(arr: T[]): T[] {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

function loadAttempts(id: string): SimulacroResult[] {
  try {
    const raw = localStorage.getItem(`${STORAGE_PREFIX}${id}`);
    return raw ? (JSON.parse(raw) as SimulacroResult[]) : [];
  } catch {
    return [];
  }
}

function saveAttempts(id: string, attempts: SimulacroResult[]) {
  try {
    localStorage.setItem(`${STORAGE_PREFIX}${id}`, JSON.stringify(attempts));
  } catch {
    /* noop */
  }
}

const DEFAULT_SIM_ID = "simulacro-encaps-completo";

export const SimulacroView: React.FC<SimulacroViewProps> = ({ exams = [], simulacro = null, onNavigateTab }) => {
  const [phase, setPhase] = useState<Phase>("intro");
  const [sim, setSim] = useState<SelectedSimulacro | null>(null);
  const [questions, setQuestions] = useState<Question[]>([]);
  const [qIndex, setQIndex] = useState(0);
  const [selectedOption, setSelectedOption] = useState<string | null>(null);
  const [answers, setAnswers] = useState<Record<string, string | null>>({});
  const [timeSpent, setTimeSpent] = useState<Record<string, number>>({});
  const [examStart, setExamStart] = useState<number>(0);
  const [showExitConfirm, setShowExitConfirm] = useState(false);
  const [detailIndex, setDetailIndex] = useState<number | null>(null);
  const [lastResult, setLastResult] = useState<SimulacroResult | null>(null);
  const [attemptsMap, setAttemptsMap] = useState<Record<string, SimulacroResult[]>>({});

  const endRef = useRef<number>(0);
  const [tick, setTick] = useState(0);
  const lastAdvancedRef = useRef<string | null>(null);
  const qStartRef = useRef<number>(0);

  const current = questions[qIndex];
  const perQuestionSeconds = sim?.perQuestionSeconds ?? simulacro?.timePerQuestionSeconds ?? 80;

  // Reloj por pregunta: solo un intervalo que fuerza re-render; el resto se calcula
  useEffect(() => {
    if (phase !== "exam" || !current) return;
    endRef.current = Date.now() + perQuestionSeconds * 1000;
    qStartRef.current = Date.now();
    lastAdvancedRef.current = null;
    const iv = setInterval(() => setTick((t) => t + 1), 250);
    return () => clearInterval(iv);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase, qIndex, current?.id, perQuestionSeconds]);

  const [remaining, setRemaining] = useState(perQuestionSeconds);
  useEffect(() => {
    if (phase !== "exam" || !current) {
      setRemaining(perQuestionSeconds);
      return;
    }
    const left = Math.max(0, Math.ceil((endRef.current - Date.now()) / 1000));
    setRemaining(left);
    if (left <= 0 && lastAdvancedRef.current !== current.id) {
      lastAdvancedRef.current = current.id;
      finishQuestion(current.id, null);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tick, phase, qIndex, current?.id, perQuestionSeconds]);

  // Cargar historial por simulacro
  useEffect(() => {
    const ids = new Set<string>([DEFAULT_SIM_ID, ...exams.map((e) => e.id)]);
    const next: Record<string, SimulacroResult[]> = {};
    ids.forEach((id) => {
      next[id] = loadAttempts(id);
    });
    setAttemptsMap(next);
  }, [exams]);

  const buildSelectable = (): SelectedSimulacro[] => {
    const list: SelectedSimulacro[] = [];
    if (simulacro && (simulacro.questions.length > 0 || (simulacro as any).trialLocked)) {
      list.push({
        id: DEFAULT_SIM_ID,
        title: "Simulacro CAYCES HUB Completo",
        dateLabel: "Disponible hoy",
        typeLabel: "Transversal 85% + Específico 15%",
        sourceLabel: `Simulacro CAYCES HUB · ${simulacro.totalQuestions} preguntas · ${simulacro.timePerQuestionSeconds} s c/u`,
        questions: simulacro.questions,
        perQuestionSeconds: simulacro.timePerQuestionSeconds,
        totalQuestions: simulacro.totalQuestions,
        trialLocked: Boolean((simulacro as any).trialLocked),
      });
    }
    // Simulacros de TU carrera, numerados por orden de apertura (Simulacro 1, 2, 3…).
    exams.forEach((ex, idx) => {
      const e: any = ex;
      const notYetOpen = Boolean(e.notYetOpen);
      const isClosed = Boolean(e.isClosed);
      if ((!ex.questions || ex.questions.length === 0) && !e.trialLocked && !notYetOpen && !isClosed) return;
      const number = Number(e.number) || idx + 1;
      const total = ex.questions?.length || Number(e.questionsCount) || 0;
      const windowParts = [e.opensAt ? `Abre: ${fmtDate(e.opensAt)}` : null, e.closesAt ? `Cierra: ${fmtDate(e.closesAt)}` : null].filter(Boolean);
      list.push({
        number,
        opensLabel: notYetOpen && e.opensAt ? fmtDate(e.opensAt) : null,
        closedLabel: isClosed && e.closesAt ? fmtDate(e.closesAt) : null,
        windowLabel: windowParts.length ? windowParts.join(" · ") : null,
        id: ex.id,
        title: ex.title,
        dateLabel: e.opensAt ? fmtDate(e.opensAt) : (ex.dateCreated || "Fecha no registrada"),
        typeLabel: ex.segmentationType || "Simulacro",
        sourceLabel: notYetOpen ? `Programado · ${ex.timeLimitMinutes ?? 0} min` : isClosed ? "Simulacro cerrado" : `${total} preguntas · ${ex.timeLimitMinutes ?? 0} min`,
        questions: ex.questions || [],
        perQuestionSeconds: simulacro?.timePerQuestionSeconds ?? 80,
        totalQuestions: total,
        trialLocked: Boolean(e.trialLocked),
      });
    });
    return list;
  };

  const startSimulacro = (selected: SelectedSimulacro) => {
    if (selected.opensLabel || selected.closedLabel) return;
    if (selected.trialLocked) {
      window.dispatchEvent(new CustomEvent("aula:trial-lock"));
      return;
    }
    setSim(selected);
    const shuffled = shuffle(selected.questions);
    setQuestions(shuffled);
    setQIndex(0);
    setAnswers({});
    setTimeSpent({});
    setSelectedOption(null);
    setExamStart(Date.now());
    endRef.current = Date.now() + selected.perQuestionSeconds * 1000;
    lastAdvancedRef.current = null;
    setPhase("exam");
  };

  const handleSelect = (opt: string) => {
    if (selectedOption !== null || !current) return;
    setSelectedOption(opt);
    setAnswers((prev) => ({ ...prev, [current.id]: opt }));
  };

  const finishQuestion = (id: string, answer: string | null) => {
    if (lastAdvancedRef.current === id) return;
    lastAdvancedRef.current = id;
    const finalAnswer = answer ?? answers[id] ?? null;
    const spent = Math.min(perQuestionSeconds, Math.round((Date.now() - qStartRef.current) / 1000));
    setAnswers((prev) => ({ ...prev, [id]: finalAnswer }));
    setTimeSpent((prev) => ({ ...prev, [id]: spent }));
    if (qIndex + 1 >= questions.length) {
      finishSimulacro(id, finalAnswer);
    } else {
      setSelectedOption(null);
      setQIndex((i) => i + 1);
    }
  };

  const finishSimulacro = (lastId: string, lastAnswer: string | null) => {
    const qs = questions;
    const results: ExamAttempt[] = qs.map((q) => {
      const userAns = q.id === lastId ? lastAnswer : (answers[q.id] ?? null);
      const isCorrect = q.type === "drag_drop_order"
        ? false
        : userAns !== null && userAns === q.correctAnswer;
      return {
        questionId: q.id,
        userAnswer: userAns,
        correctAnswer: q.type === "drag_drop_order" ? (q.orderedSteps?.join(" → ") ?? "") : (q.correctAnswer ?? ""),
        isCorrect,
        timeSpentSeconds: timeSpent[q.id] ?? perQuestionSeconds,
        explanation: q.explanation,
        legalBasis: q.legalBasis,
        thematicArea: q.thematicArea,
        prompt: q.prompt,
      };
    });
    const correctCount = results.filter((r) => r.isCorrect).length;
    const incorrectCount = results.length - correctCount;
    const totalTimeSeconds = Math.round((Date.now() - examStart) / 1000);
    const percentage = Math.round((correctCount / results.length) * 100);

    const result: SimulacroResult = {
      examId: sim?.id ?? DEFAULT_SIM_ID,
      title: sim?.title ?? "Simulacro CAYCES HUB Completo",
      score: correctCount,
      correctCount,
      incorrectCount,
      percentage,
      totalTimeSeconds,
      completedAt: new Date().toISOString(),
      questionResults: results.map((r) => ({
        questionId: r.questionId,
        prompt: r.prompt,
        userAnswer: r.userAnswer,
        correctAnswer: r.correctAnswer,
        isCorrect: r.isCorrect,
        timeSpentSeconds: r.timeSpentSeconds,
        explanation: r.explanation,
        legalBasis: r.legalBasis,
        thematicArea: r.thematicArea,
      })),
    };

    setLastResult(result);
    const sid = sim?.id ?? DEFAULT_SIM_ID;
    const next = [result, ...(attemptsMap[sid] || [])].slice(0, 10);
    setAttemptsMap((prev) => ({ ...prev, [sid]: next }));
    saveAttempts(sid, next);
    setPhase("results");
    window.scrollTo(0, 0);
  };

  const confirmExit = () => {
    setShowExitConfirm(false);
    setSim(null);
    setPhase("intro");
    window.scrollTo(0, 0);
  };

  const goDashboard = () => {
    if (onNavigateTab) onNavigateTab("dashboard");
  };

  const goIntro = () => {
    setSim(null);
    setPhase("intro");
    window.scrollTo(0, 0);
  };

  const formatTime = (s: number) => {
    const m = Math.floor(s / 60);
    const sec = s % 60;
    return `${m.toString().padStart(2, "0")}:${sec.toString().padStart(2, "0")}`;
  };

  const selectable = buildSelectable();

  // ============ INTRO ============
  if (phase === "intro") {
    const dateStr = new Date().toLocaleDateString("es-PE", {
      weekday: "long",
      day: "2-digit",
      month: "long",
      year: "numeric",
    });

    return (
      <div className="max-w-5xl mx-auto px-4 py-8">
        <button
          onClick={goDashboard}
          className="inline-flex items-center gap-2 text-sm font-semibold text-slate-500 hover:text-emerald-600 transition-colors mb-6"
        >
          <ArrowLeft className="w-4 h-4" /> Volver al panel
        </button>

        {/* Ficha del día */}
        <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden mb-6">
          <div className="bg-gradient-to-r from-[#174063] via-[#0a8fa8] to-[#00BBA7] px-8 py-7 text-white">
            <div className="flex items-center gap-3 mb-3">
              <div className="w-12 h-12 rounded-xl bg-emerald-500/20 border border-emerald-400/30 flex items-center justify-center">
                <Trophy className="w-6 h-6 text-emerald-300" />
              </div>
              <div>
                <p className="text-[10px] uppercase tracking-widest text-emerald-300 font-bold">Centro de simulacros</p>
                <h1 className="text-2xl font-black tracking-tight">Simulacros CAYCES HUB</h1>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-300">
              <span className="inline-flex items-center gap-1.5 bg-white/10 px-3 py-1 rounded-full">
                <CalendarDays className="w-3.5 h-3.5 text-emerald-300" /> Hoy: {dateStr}
              </span>
              <span className="inline-flex items-center gap-1.5 bg-white/10 px-3 py-1 rounded-full">
                <Layers className="w-3.5 h-3.5 text-emerald-300" /> {selectable.length} simulacro(s) disponibles
              </span>
            </div>
          </div>

          <div className="px-6 py-4 bg-emerald-50/50 border-b border-emerald-100 text-sm text-emerald-800">
            <strong>Elige un simulacro</strong> y toca <strong>"Iniciar"</strong>. Cada pregunta tiene{" "}
            <strong>1 minuto y 20 segundos</strong>; al agotarse avanza automáticamente. Debes completar todas las preguntas
            para ver tus resultados.
          </div>
        </div>

        {/* Lista de simulacros */}
        {selectable.length === 0 ? (
          <div className="bg-white rounded-2xl border border-dashed border-slate-300 p-10 text-center space-y-2">
            <Trophy className="w-10 h-10 text-slate-300 mx-auto" />
            <h3 className="text-base font-extrabold text-slate-800">Aún no tienes contenido disponible.</h3>
            <p className="text-sm text-slate-500 max-w-md mx-auto">
              Cuando tu administrador publique simulacros aparecerán aquí.
            </p>
          </div>
        ) : (
        <div className="space-y-4">
          {selectable.map((s) => {
            const hist = attemptsMap[s.id] || [];
            const best = hist.length > 0 ? hist.reduce((a, b) => (b.percentage > a.percentage ? b : a)) : null;
            return (
              <div
                key={s.id}
                className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden"
              >
                <div className="flex flex-col md:flex-row md:items-center gap-4 px-6 py-5">
                  <div className="flex-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2 mb-1.5">
                      <span
                        className={`text-[11px] font-bold px-3 py-1 rounded-full ${
                          s.id === DEFAULT_SIM_ID
                            ? "bg-emerald-100 text-emerald-700"
                            : "bg-blue-100 text-blue-700"
                        }`}
                      >
                        {s.id === DEFAULT_SIM_ID ? "Simulacro oficial" : `Simulacro ${s.number ?? ""}`}
                      </span>
                      {s.id !== DEFAULT_SIM_ID && (
                        <span className={`text-[11px] font-bold px-2.5 py-1 rounded-full ${s.closedLabel ? "bg-slate-100 text-slate-500" : s.opensLabel ? "bg-amber-100 text-amber-800" : "bg-emerald-100 text-emerald-700"}`}>
                          {s.closedLabel ? "Cerrado" : s.opensLabel ? "Próximamente" : "Disponible"}
                        </span>
                      )}
                      <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">
                        {s.typeLabel}
                      </span>
                    </div>
                    <h3 className="text-lg font-bold text-slate-900 leading-snug">{s.title}</h3>
                    <div className="mt-1.5 flex flex-wrap gap-x-4 gap-y-1 text-sm text-slate-500">
                      <span className="inline-flex items-center gap-1.5">
                        <FileQuestion className="w-4 h-4 text-slate-400" /> {s.totalQuestions} preguntas
                      </span>
                      <span className="inline-flex items-center gap-1.5">
                        <Clock className="w-4 h-4 text-slate-400" /> 1:20 por pregunta · ~{Math.round(s.totalQuestions * 80 / 60)} min
                      </span>
                      <span className="inline-flex items-center gap-1.5">
                        <CalendarDays className="w-4 h-4 text-slate-400" /> {s.windowLabel || s.dateLabel}
                      </span>
                    </div>
                    <p className="mt-1 text-xs text-slate-400">{s.sourceLabel}</p>
                    {hist.length > 0 && (
                      <p className="mt-1.5 text-xs font-semibold text-slate-500">
                        {hist.length} intento(s) · Mejor:{" "}
                        <span
                          className={`font-bold ${
                            (best?.percentage ?? 0) >= 85
                              ? "text-emerald-600"
                              : (best?.percentage ?? 0) >= 60
                              ? "text-amber-600"
                              : "text-red-600"
                          }`}
                        >
                          {best?.percentage}%
                        </span>
                      </p>
                    )}
                  </div>
                  <div className="shrink-0 flex items-center gap-2.5">
                    {best && (
                      <div
                        className={`text-center px-4 py-2 rounded-xl border ${
                          (best?.percentage ?? 0) >= 85
                            ? "bg-emerald-50 border-emerald-200"
                            : (best?.percentage ?? 0) >= 60
                            ? "bg-amber-50 border-amber-200"
                            : "bg-red-50 border-red-200"
                        }`}
                      >
                        <p className="text-lg font-black tabular-nums text-slate-800">{best?.percentage}%</p>
                        <p className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">mejor</p>
                      </div>
                    )}
                    {s.closedLabel ? (
                      <span className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-slate-100 border border-slate-200 text-slate-500 font-bold text-sm">
                        <LockIcon /> Cerró {s.closedLabel}
                      </span>
                    ) : s.opensLabel ? (
                      <span className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-amber-50 border border-amber-200 text-amber-800 font-bold text-sm">
                        <LockIcon /> Abre {s.opensLabel}
                      </span>
                    ) : (
                    <button
                      onClick={() => startSimulacro(s)}
                      className={`inline-flex items-center gap-2 px-6 py-3 rounded-xl text-white font-bold shadow-md transition-all text-sm ${s.trialLocked ? "bg-slate-700 hover:bg-slate-800 shadow-slate-700/20" : "bg-emerald-600 hover:bg-emerald-700 shadow-emerald-600/20"}`}
                    >
                      {s.trialLocked ? <><LockIcon /> Activar para ingresar</> : <><PlayIcon /> Iniciar</>}
                    </button>
                    )}
                  </div>
                </div>

                {hist.length > 0 && (
                  <div className="px-6 pb-4 flex flex-wrap gap-2">
                    {hist.map((a, i) => (
                      <span
                        key={`${a.completedAt}-${i}`}
                        className={`text-[11px] font-bold px-2.5 py-1 rounded-full ${
                          a.percentage >= 85
                            ? "bg-emerald-100 text-emerald-700"
                            : a.percentage >= 60
                            ? "bg-amber-100 text-amber-700"
                            : "bg-red-100 text-red-700"
                        }`}
                      >
                        {a.percentage}% · {a.correctCount}/{a.correctCount + a.incorrectCount} ·{" "}
                        {new Date(a.completedAt).toLocaleDateString("es-PE", { day: "2-digit", month: "short" })}
                      </span>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>
        )}

        {/* Reglas */}
        <div className="mt-6 bg-white rounded-2xl border border-slate-200 shadow-sm p-6">
          <h3 className="text-sm font-bold text-slate-800 uppercase tracking-wider mb-3">Reglas del simulacro</h3>
          <ul className="grid md:grid-cols-2 gap-3 text-sm text-slate-600">
            <li className="flex items-start gap-2.5">
              <Timer className="w-4 h-4 text-emerald-600 mt-0.5 shrink-0" />
              <span>Dispone de <strong>1 minuto 20 segundos por pregunta</strong>. Al agotarse, avanza automáticamente a la siguiente.</span>
            </li>
            <li className="flex items-start gap-2.5">
              <LockIcon />
              <span>Debe completar <strong>todas las preguntas</strong> para ver resultados. Si sale antes, pierde el avance.</span>
            </li>
            <li className="flex items-start gap-2.5">
              <Target className="w-4 h-4 text-emerald-600 mt-0.5 shrink-0" />
              <span>Las preguntas no respondidas dentro del tiempo cuentan como <strong>incorrectas</strong>.</span>
            </li>
            <li className="flex items-start gap-2.5">
              <BookOpen className="w-4 h-4 text-emerald-600 mt-0.5 shrink-0" />
              <span>Al finalizar verá la lista completa con la <strong>respuesta correcta y base legal</strong> de cada pregunta.</span>
            </li>
          </ul>
        </div>
      </div>
    );
  }

  // ============ EXAM ============
  if (phase === "exam" && current) {
    const isLast = qIndex === questions.length - 1;
    const answered = answers[current.id] !== undefined;
    const danger = remaining <= 15;
    const progressPct = Math.round(((qIndex + (answered ? 1 : 0)) / questions.length) * 100);
    const areaColor = areaColorClass(current.thematicArea);

    return (
      <div className="max-w-3xl mx-auto px-4 py-6">
        {/* Barra superior */}
        <div className="flex items-center justify-between gap-3 mb-4">
          <div className="flex items-center gap-3">
            <button
              onClick={() => setShowExitConfirm(true)}
              className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-500 hover:text-red-600 transition-colors"
            >
              <ArrowLeft className="w-4 h-4" /> Salir
            </button>
            <span className="text-xs font-bold text-slate-400 uppercase tracking-wider">
              {sim?.title ? sim.title.slice(0, 40) : "Simulacro"}
            </span>
          </div>
          <div
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl font-black tabular-nums text-sm border ${
              danger
                ? "bg-red-50 text-red-700 border-red-200 animate-pulse"
                : "bg-slate-100 text-slate-700 border-slate-200"
            }`}
          >
            <Clock className="w-4 h-4" />
            {formatTime(remaining)}
          </div>
        </div>

        {/* Progreso */}
        <div className="mb-5">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500 mb-1.5">
            <span>
              Pregunta {qIndex + 1} de {questions.length}
            </span>
            <span>{Math.round(progressPct)}%</span>
          </div>
          <div className="h-2.5 rounded-full bg-slate-200 overflow-hidden">
            <div
              className="h-full rounded-full bg-gradient-to-r from-emerald-500 to-teal-400 transition-all duration-500"
              style={{ width: `${progressPct}%` }}
            />
          </div>
        </div>

        {/* Tarjeta de pregunta */}
        <div key={current.id} className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden animate-fadeSlideIn">
          <div className="px-6 py-4 flex items-center justify-between gap-3 border-b border-slate-100">
            <span className={`text-[11px] font-bold px-3 py-1 rounded-full ${areaColor}`}>
              {current.thematicArea}
            </span>
            <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">
              {current.type === "true_false" ? "Verdadero / Falso" : "Selección múltiple"}
            </span>
          </div>

          <div className="px-6 py-6">
            <p className="text-lg font-semibold text-slate-800 leading-relaxed mb-6">{current.prompt}</p>

            {current.options && current.options.length > 0 ? (
              <div className="space-y-3">
                {current.options.map((opt) => {
                  const isSelected = selectedOption === opt;
                  return (
                    <button
                      key={opt}
                      onClick={() => handleSelect(opt)}
                      disabled={selectedOption !== null}
                      className={`w-full text-left px-5 py-4 rounded-xl border-2 transition-all flex items-start gap-3 ${
                        isSelected
                          ? "border-emerald-500 bg-emerald-50 text-emerald-900 shadow-sm"
                          : selectedOption !== null
                          ? "border-slate-100 bg-slate-50 text-slate-400"
                          : "border-slate-200 bg-white text-slate-700 hover:border-emerald-300 hover:bg-emerald-50/40"
                      }`}
                    >
                      <span
                        className={`w-6 h-6 rounded-full border-2 flex items-center justify-center text-xs font-black shrink-0 mt-0.5 ${
                          isSelected ? "border-emerald-500 bg-emerald-500 text-white" : "border-slate-300 text-slate-500"
                        }`}
                      >
                        {String.fromCharCode(65 + current.options.indexOf(opt))}
                      </span>
                      <span className="text-sm leading-relaxed">{opt}</span>
                    </button>
                  );
                })}
              </div>
            ) : (
              <div className="text-sm text-slate-500 italic">Pregunta de ordenamiento (no disponible en simulacro cronometrado).</div>
            )}
          </div>

          <div className="px-6 py-4 bg-slate-50 border-t border-slate-100 flex items-center justify-between gap-3">
            <p className="text-xs text-slate-500">
              {answered
                ? "Respuesta registrada. Avanza para continuar."
                : `Te quedan ${formatTime(remaining)}. Al agotarse el tiempo avanza automáticamente.`}
            </p>
            <button
              onClick={() => finishQuestion(current.id, selectedOption)}
              disabled={!answered}
              className={`inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl text-sm font-bold transition-all ${
                answered
                  ? "bg-emerald-600 hover:bg-emerald-700 text-white shadow-md shadow-emerald-600/20"
                  : "bg-slate-200 text-slate-400 cursor-not-allowed"
              }`}
            >
              {isLast ? "Finalizar simulacro" : "Siguiente"} <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Navegador de preguntas */}
        <div className="mt-5 flex items-center justify-between">
          <div className="text-xs font-semibold text-slate-500 flex items-center gap-1.5">
            <ListChecks className="w-4 h-4" />
            {Object.keys(answers).length} de {questions.length} respondidas
          </div>
          <div className="text-xs font-semibold text-slate-500">
            {isLast ? "Última pregunta" : `Faltan ${questions.length - qIndex - 1} preguntas`}
          </div>
        </div>

        {/* Confirmación de salida */}
        {showExitConfirm && (
          <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
            <div className="bg-white rounded-2xl shadow-2xl max-w-md w-full p-6 animate-fadeSlideIn">
              <div className="flex items-center gap-3 mb-4">
                <div className="w-11 h-11 rounded-xl bg-red-100 text-red-600 flex items-center justify-center shrink-0">
                  <AlertTriangle className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-bold text-slate-900">¿Salir del simulacro?</h3>
                  <p className="text-xs text-slate-500">Has respondido {Object.keys(answers).length} de {questions.length} preguntas.</p>
                </div>
              </div>
              <p className="text-sm text-slate-600 mb-5">
                Debes completar <strong>todas las preguntas</strong> para ver tus resultados. Si sales ahora, <strong>perderás tu avance</strong>.
              </p>
              <div className="flex flex-col-reverse sm:flex-row gap-2.5">
                <button
                  onClick={confirmExit}
                  className="flex-1 px-4 py-2.5 rounded-xl bg-red-600 hover:bg-red-700 text-white text-sm font-bold transition-colors"
                >
                  Salir y perder avance
                </button>
                <button
                  onClick={() => setShowExitConfirm(false)}
                  className="flex-1 px-4 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-sm font-bold transition-colors"
                >
                  Continuar simulacro
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    );
  }

  // ============ RESULTS ============
  const result = lastResult;
  if (phase === "results" && result) {
    const passed = result.percentage >= 85;
    const inProcess = result.percentage >= 60;

    return (
      <div className="max-w-4xl mx-auto px-4 py-8">
        {/* Encabezado del resultado */}
        <div
          className={`rounded-2xl p-8 text-white shadow-lg mb-6 ${
            passed
              ? "bg-gradient-to-r from-emerald-700 to-teal-600"
              : inProcess
              ? "bg-gradient-to-r from-amber-600 to-orange-500"
              : "bg-gradient-to-r from-rose-700 to-red-600"
          }`}
        >
          <div className="flex flex-col md:flex-row items-center gap-6">
            <div className="w-24 h-24 rounded-2xl bg-white/15 border border-white/25 flex items-center justify-center shrink-0">
              <span className="text-3xl font-black tabular-nums">{result.percentage}%</span>
            </div>
            <div className="flex-1 text-center md:text-left">
              <h1 className="text-2xl font-black mb-1">
                {passed ? "¡Excelente! Simulacro aprobado" : inProcess ? "Buen intento, sigue practicando" : "Necesitas repasar"}
              </h1>
              <p className="text-white/85 text-sm">{result.title} · {result.correctCount + result.incorrectCount} preguntas</p>
              <p className="text-white/85 text-sm mt-1">
                Completaste en {formatTime(result.totalTimeSeconds)}. Revisa las respuestas para reforzar tu preparación en CAYCES HUB.
              </p>
            </div>
            <div className="flex gap-3 shrink-0">
              <button
                onClick={goIntro}
                className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-white/20 hover:bg-white/30 border border-white/30 text-white text-sm font-bold transition-colors"
              >
                <Layers className="w-4 h-4" /> Ver simulacros
              </button>
              <button
                onClick={goDashboard}
                className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-white text-slate-900 text-sm font-bold shadow-md hover:bg-slate-100 transition-colors"
              >
                <ArrowLeft className="w-4 h-4" /> Volver al panel
              </button>
            </div>
          </div>
        </div>

        {/* Resumen numérico */}
        <div className="grid grid-cols-3 gap-4 mb-6">
          <div className="bg-emerald-50 border border-emerald-200 rounded-2xl p-5 text-center">
            <CheckCircle2 className="w-6 h-6 text-emerald-600 mx-auto mb-1.5" />
            <p className="text-3xl font-black text-emerald-700 tabular-nums">{result.correctCount}</p>
            <p className="text-xs font-bold text-emerald-600 uppercase tracking-wider">Correctas</p>
          </div>
          <div className="bg-red-50 border border-red-200 rounded-2xl p-5 text-center">
            <XCircle className="w-6 h-6 text-red-600 mx-auto mb-1.5" />
            <p className="text-3xl font-black text-red-700 tabular-nums">{result.incorrectCount}</p>
            <p className="text-xs font-bold text-red-600 uppercase tracking-wider">Incorrectas</p>
          </div>
          <div className="bg-slate-50 border border-slate-200 rounded-2xl p-5 text-center">
            <Clock className="w-6 h-6 text-slate-600 mx-auto mb-1.5" />
            <p className="text-3xl font-black text-slate-800 tabular-nums">{formatTime(result.totalTimeSeconds)}</p>
            <p className="text-xs font-bold text-slate-500 uppercase tracking-wider">Tiempo total</p>
          </div>
        </div>

        {/* Lista de preguntas */}
        <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between">
            <h3 className="font-bold text-slate-800 flex items-center gap-2">
              <ListChecks className="w-5 h-5 text-emerald-600" /> Revisión de respuestas
            </h3>
            <span className="text-xs font-bold text-slate-500">Haz clic en una pregunta para ver el detalle</span>
          </div>

          <div className="divide-y divide-slate-100 max-h-[28rem] overflow-y-auto">
            {result.questionResults.map((r, i) => (
              <button
                key={r.questionId}
                onClick={() => setDetailIndex(i)}
                className="w-full flex items-center gap-3 px-5 py-3 text-left hover:bg-slate-50 transition-colors"
              >
                <span
                  className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${
                    r.isCorrect ? "bg-emerald-100 text-emerald-700" : "bg-red-100 text-red-700"
                  }`}
                >
                  {r.isCorrect ? <CheckCircle2 className="w-4 h-4" /> : <XCircle className="w-4 h-4" />}
                </span>
                <span className="text-sm font-black text-slate-400 w-8 shrink-0 tabular-nums">{i + 1}</span>
                <span className="flex-1 text-sm text-slate-700 line-clamp-1">{r.prompt}</span>
                <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider hidden md:inline">
                  {r.thematicArea}
                </span>
                <Eye className="w-4 h-4 text-slate-300 shrink-0" />
              </button>
            ))}
          </div>
        </div>

        {/* Modal de detalle */}
        {detailIndex !== null && result.questionResults[detailIndex] && (
          <DetailModal
            item={result.questionResults[detailIndex]}
            index={detailIndex}
            total={result.questionResults.length}
            onClose={() => setDetailIndex(null)}
            onPrev={() => setDetailIndex((d) => (d === null ? null : Math.max(0, d - 1)))}
            onNext={() => setDetailIndex((d) => (d === null ? null : Math.min(result.questionResults.length - 1, d + 1)))}
          />
        )}
      </div>
    );
  }

  return null;
};

function LockIcon() {
  return (
    <svg className="w-4 h-4 text-emerald-600 mt-0.5 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <rect x="3" y="11" width="18" height="11" rx="2" ry="2" />
      <path d="M7 11V7a5 5 0 0 1 10 0v4" />
    </svg>
  );
}

function PlayIcon() {
  return (
    <svg className="w-5 h-5" viewBox="0 0 24 24" fill="currentColor">
      <path d="M8 5v14l11-7z" />
    </svg>
  );
}

function areaColorClass(area: Question["thematicArea"]): string {
  switch (area) {
    case "Salud Pública":
      return "bg-emerald-50 text-emerald-700 border border-emerald-200";
    case "Gestión de Servicios de Salud":
      return "bg-blue-50 text-blue-700 border border-blue-200";
    case "Cuidado Integral de la Salud":
      return "bg-indigo-50 text-indigo-700 border border-indigo-200";
    case "Ética e Interculturalidad":
      return "bg-rose-50 text-rose-700 border border-rose-200";
    case "Investigación":
      return "bg-amber-50 text-amber-700 border border-amber-200";
    case "Farmacoterapéutica y PRM":
      return "bg-purple-50 text-purple-700 border border-purple-200";
    default:
      return "bg-slate-100 text-slate-700 border border-slate-200";
  }
}

interface DetailModalProps {
  item: {
    prompt: string;
    userAnswer: string | null;
    correctAnswer: string;
    isCorrect: boolean;
    timeSpentSeconds: number;
    explanation: string;
    legalBasis: string;
    thematicArea: Question["thematicArea"];
  };
  index: number;
  total: number;
  onClose: () => void;
  onPrev: () => void;
  onNext: () => void;
}

function DetailModal({ item, index, total, onClose, onPrev, onNext }: DetailModalProps) {
  const areaColor = areaColorClass(item.thematicArea);
  return (
    <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl shadow-2xl max-w-2xl w-full max-h-[90vh] flex flex-col animate-fadeSlideIn">
        <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <span className={`text-[11px] font-bold px-3 py-1 rounded-full ${areaColor}`}>{item.thematicArea}</span>
            <span className="text-xs font-bold text-slate-400 uppercase tracking-wider">
              Pregunta {index + 1} de {total}
            </span>
          </div>
          <button
            onClick={onClose}
            className="w-8 h-8 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-600 flex items-center justify-center font-black transition-colors"
          >
            ×
          </button>
        </div>

        <div className="px-6 py-5 flex-1 overflow-y-auto">
          <p className="text-base font-semibold text-slate-800 leading-relaxed mb-5">{item.prompt}</p>

          <div className="space-y-3">
            <div
              className={`flex items-start gap-3 p-4 rounded-xl border-2 ${
                item.isCorrect ? "border-emerald-200 bg-emerald-50" : "border-red-200 bg-red-50"
              }`}
            >
              {item.isCorrect ? (
                <CheckCircle2 className="w-5 h-5 text-emerald-600 mt-0.5 shrink-0" />
              ) : (
                <XCircle className="w-5 h-5 text-red-600 mt-0.5 shrink-0" />
              )}
              <div className="min-w-0">
                <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-0.5">Tu respuesta</p>
                <p className="text-sm font-semibold text-slate-800">
                  {item.userAnswer ?? (
                    <span className="text-red-500 italic">Sin respuesta (tiempo agotado)</span>
                  )}
                </p>
              </div>
            </div>

            <div className="flex items-start gap-3 p-4 rounded-xl border-2 border-emerald-200 bg-emerald-50">
              <CheckCircle2 className="w-5 h-5 text-emerald-600 mt-0.5 shrink-0" />
              <div className="min-w-0">
                <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-0.5">Respuesta correcta</p>
                <p className="text-sm font-semibold text-emerald-800">{item.correctAnswer}</p>
              </div>
            </div>

          </div>
        </div>

        <div className="px-6 py-4 border-t border-slate-100 flex items-center justify-between gap-3">
          <button
            onClick={onPrev}
            disabled={index === 0}
            className="px-4 py-2 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-sm font-bold disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
          >
            ← Anterior
          </button>
          <button
            onClick={onClose}
            className="px-5 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-sm font-bold transition-colors"
          >
            Cerrar
          </button>
          <button
            onClick={onNext}
            disabled={index === total - 1}
            className="px-4 py-2 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-sm font-bold disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
          >
            Siguiente →
          </button>
        </div>
      </div>
    </div>
  );
}
